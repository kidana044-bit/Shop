const { client, db, settings } = require('../index');

const SALES_ROOMS_KEY = guildId => `ShopSalesRooms_${guildId}`;
const SALES_CATEGORY_KEY = guildId => `ShopSalesCategory_${guildId}`;
const SALES_FALLBACK_KEY = guildId => `ShopSalesFallback_${guildId}`;
const STATUS_CHANNEL_KEY = guildId => `SellerRoomsStatusChannel_${guildId}`;
const STATUS_MESSAGE_KEY = guildId => `SellerRoomsStatusMessage_${guildId}`;
const STATUS_MARKER = 'تم تجديد الرومات';
const BULK_DELETE_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const SALES_ROOM_CACHE_TTL_MS = 15000;
const salesRoomCache = new Map();

function invalidateSalesRoomsCache(guildId) {
    salesRoomCache.delete(guildId);
}

async function getConfiguredSalesRooms(guildId, guild = client.guilds.cache.get(guildId)) {
    const cached = salesRoomCache.get(guildId);
    if (cached && cached.expiresAt > Date.now()) return [...cached.roomIds];

    try {
        const [categoryId, fallbackRooms, savedRooms] = await Promise.all([
            db.get(SALES_CATEGORY_KEY(guildId)).catch(() => null),
            db.get(SALES_FALLBACK_KEY(guildId)).catch(() => null),
            db.get(SALES_ROOMS_KEY(guildId)).catch(() => null),
        ]);

        const categoryRooms = categoryId && guild
            ? guild.channels.cache
                .filter(channel =>
                    channel.parentId === categoryId &&
                    ['GUILD_TEXT', 'GUILD_NEWS'].includes(channel.type)
                )
                .map(channel => channel.id)
            : [];
        const backupIds = Array.isArray(fallbackRooms) ? fallbackRooms : [];
        let roomIds;

        if (categoryId || backupIds.length) {
            roomIds = [...categoryRooms, ...backupIds];
        } else if (Array.isArray(savedRooms) && savedRooms.length) {
            roomIds = savedRooms;
        } else {
            roomIds = settings.RommsShop || [];
        }

        roomIds = [...new Set(roomIds.filter(id => typeof id === 'string' && id))];
        salesRoomCache.set(guildId, {
            roomIds,
            expiresAt: Date.now() + SALES_ROOM_CACHE_TTL_MS,
        });
        return [...roomIds];
    } catch (error) {
        console.error('[SellerRooms] تعذر قراءة غرف البيع:', error.message);
        const fallbackIds = [...new Set(settings.RommsShop || [])];
        salesRoomCache.set(guildId, {
            roomIds: fallbackIds,
            expiresAt: Date.now() + SALES_ROOM_CACHE_TTL_MS,
        });
        return [...fallbackIds];
    }
}

async function getSalesPostPoints(guildId, userId) {
    const records = await db.get(`SalesPostPoints_${guildId}`).catch(() => null);
    const count = Number(records?.[userId]);
    return Number.isSafeInteger(count) && count > 0 ? count : 0;
}

async function incrementSalesPostPoints(guildId, userId) {
    const key = `SalesPostPoints_${guildId}`;
    const storedRecords = await db.get(key).catch(() => null);
    const records = storedRecords && typeof storedRecords === 'object' && !Array.isArray(storedRecords)
        ? storedRecords
        : {};
    const current = Number(records[userId]);
    const safeCurrent = Number.isSafeInteger(current) && current > 0 ? current : 0;
    records[userId] = safeCurrent + 1;
    await db.set(key, records);
    return records[userId];
}

function getStatusText(guild) {
    return `${STATUS_MARKER}، يمكنكم تنزيل منشوراتكم الآن\nإدارة ${guild.name}`;
}

async function getGuildTextChannel(guild, channelId) {
    if (!channelId) return null;
    const channel = guild.channels.cache.get(channelId) ||
        await guild.channels.fetch(channelId).catch(() => null);
    return channel && ['GUILD_TEXT', 'GUILD_NEWS'].includes(channel.type) ? channel : null;
}

async function upsertStatusMessage(guild, channelId) {
    const channel = await getGuildTextChannel(guild, channelId);
    if (!channel) return null;

    const savedMessageId = await db.get(STATUS_MESSAGE_KEY(guild.id)).catch(() => null);
    let statusMessage = savedMessageId
        ? await channel.messages.fetch(savedMessageId).catch(() => null)
        : null;

    const recentMessages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
    const matchingMessages = recentMessages
        ? [...recentMessages.values()]
            .filter(message =>
                message.author.id === client.user.id &&
                message.content.startsWith(STATUS_MARKER)
            )
            .sort((a, b) => b.createdTimestamp - a.createdTimestamp)
        : [];

    if (!statusMessage) statusMessage = matchingMessages[0] || null;
    for (const duplicate of matchingMessages) {
        if (statusMessage && duplicate.id !== statusMessage.id) {
            await duplicate.delete().catch(() => {});
        }
    }

    if (statusMessage) {
        statusMessage = await statusMessage.edit({ content: getStatusText(guild) });
    } else {
        statusMessage = await channel.send({ content: getStatusText(guild) });
    }

    await db.set(STATUS_MESSAGE_KEY(guild.id), statusMessage.id);
    return statusMessage;
}

async function deleteAllChannelMessages(channel) {
    let before;
    let deleted = 0;
    let failed = 0;

    while (true) {
        const options = { limit: 100 };
        if (before) options.before = before;

        let messages;
        try {
            messages = await channel.messages.fetch(options);
        } catch (error) {
            console.error(`[SellerRooms] تعذر جلب رسائل #${channel.id}:`, error.message);
            break;
        }
        if (!messages.size) break;

        const page = [...messages.values()];
        const oldestMessageId = page[page.length - 1]?.id;
        const cutoff = Date.now() - BULK_DELETE_AGE_MS;
        const recentMessages = messages.filter(message => message.createdTimestamp >= cutoff);
        const olderMessages = messages.filter(message => message.createdTimestamp < cutoff);

        if (recentMessages.size) {
            try {
                const removed = await channel.bulkDelete(recentMessages, true);
                deleted += removed.size;
            } catch (error) {
                for (const message of recentMessages.values()) {
                    try {
                        await message.delete();
                        deleted++;
                    } catch {
                        failed++;
                    }
                }
            }
        }

        for (const message of olderMessages.values()) {
            try {
                await message.delete();
                deleted++;
            } catch {
                failed++;
            }
        }

        if (messages.size < 100 || !oldestMessageId) break;
        before = oldestMessageId;
    }

    return { deleted, failed };
}

async function runDailySellerRoomReset(guild) {
    const statusChannelId = await db.get(STATUS_CHANNEL_KEY(guild.id)).catch(() => null);
    const statusChannel = await getGuildTextChannel(guild, statusChannelId);
    if (!statusChannel) {
        console.warn(`[SellerRooms] لم يتم ضبط روم حالة صالحة للسيرفر ${guild.id}؛ لم تُحذف الرسائل.`);
        return;
    }

    const roomIds = await getConfiguredSalesRooms(guild.id);
    const targetIds = roomIds.filter(channelId => channelId !== statusChannelId);
    let totalDeleted = 0;
    let totalFailed = 0;

    for (const channelId of targetIds) {
        const channel = await getGuildTextChannel(guild, channelId);
        if (!channel) continue;

        const result = await deleteAllChannelMessages(channel);
        totalDeleted += result.deleted;
        totalFailed += result.failed;
    }

    try {
        await upsertStatusMessage(guild, statusChannelId);
    } catch (error) {
        console.error('[SellerRooms] تعذر تحديث رسالة الحالة:', error.message);
    }

    console.log(
        `[SellerRooms] انتهى التنظيف اليومي في ${guild.name}: ` +
        `${totalDeleted} رسالة حذفت، ${totalFailed} تعذر حذفها.`
    );
}

module.exports = {
    SALES_ROOMS_KEY,
    SALES_CATEGORY_KEY,
    SALES_FALLBACK_KEY,
    STATUS_CHANNEL_KEY,
    STATUS_MESSAGE_KEY,
    getConfiguredSalesRooms,
    invalidateSalesRoomsCache,
    getSalesPostPoints,
    incrementSalesPostPoints,
    upsertStatusMessage,
    runDailySellerRoomReset,
};
