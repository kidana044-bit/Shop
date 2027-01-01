const {
    MessageActionRow,
    MessageEmbed,
    MessageButton,
    MessageSelectMenu,
    Modal,
    TextInputComponent,
    Permissions
} = require('discord.js');

const { client, db, settings } = require('../../index');
const Config = require('../../config/prices');
const { getPrivateRoomCategory } = require('../../function/guildTicketConfig');
const fs = require('fs');
const path = require('path');

const ROOMS_DB_PATH = path.join(__dirname, '../../data/privateRooms.json');
const MAX_ACTIVE_ROOMS = 20;
const INACTIVITY_LIMIT_MS = 36 * 60 * 60 * 1000;
const INACTIVITY_CHECK_INTERVAL = 10 * 60 * 1000;

async function ensurePrivateRoomWebhook(channel) {
    try {
        const webhooks = await channel.fetchWebhooks();
        const existing = webhooks.find(webhook => webhook.owner?.id === client.user.id);
        if (existing) return existing;

        return await channel.createWebhook('ناشر غرف البيع', {
            avatar: client.user.displayAvatarURL({ dynamic: true, format: 'png' }),
        });
    } catch (error) {
        console.error('[PrivateRooms] تعذر إنشاء Webhook للروم:', error.message);
        return null;
    }
}

function loadRoomsData() {
    try {
        if (!fs.existsSync(path.dirname(ROOMS_DB_PATH))) {
            fs.mkdirSync(path.dirname(ROOMS_DB_PATH), { recursive: true });
        }
        if (!fs.existsSync(ROOMS_DB_PATH)) {
            fs.writeFileSync(ROOMS_DB_PATH, JSON.stringify({ rooms: [], queue: [] }, null, 2));
        }
        return JSON.parse(fs.readFileSync(ROOMS_DB_PATH, 'utf8'));
    } catch {
        return { rooms: [], queue: [] };
    }
}

function saveRoomsData(data) {
    try {
        if (!fs.existsSync(path.dirname(ROOMS_DB_PATH))) {
            fs.mkdirSync(path.dirname(ROOMS_DB_PATH), { recursive: true });
        }
        fs.writeFileSync(ROOMS_DB_PATH, JSON.stringify(data, null, 2));
    } catch (err) {
        console.error('[PrivateRooms] خطأ في حفظ البيانات:', err);
    }
}

function getActiveRooms() {
    return loadRoomsData().rooms.filter(r => r.active);
}

function getRoomByOwner(ownerId) {
    return loadRoomsData().rooms.find(r => r.ownerId === ownerId && r.active);
}

function getRoomByChannel(channelId) {
    return loadRoomsData().rooms.find(r => r.channelId === channelId && r.active);
}

function addRoom(roomData) {
    const data = loadRoomsData();
    data.rooms.push({ ...roomData, active: true, lastActivity: Date.now() });
    saveRoomsData(data);
}

function removeRoom(channelId) {
    const data = loadRoomsData();
    const room = data.rooms.find(r => r.channelId === channelId);
    if (room) room.active = false;
    saveRoomsData(data);
    return room;
}

function updateLastActivity(channelId) {
    const data = loadRoomsData();
    const room = data.rooms.find(r => r.channelId === channelId && r.active);
    if (room) {
        room.lastActivity = Date.now();
        saveRoomsData(data);
    }
}

function extendRoom(channelId, additionalMs) {
    const data = loadRoomsData();
    const room = data.rooms.find(r => r.channelId === channelId && r.active);
    if (room) {
        room.expireTimestamp = Math.floor((room.expireTimestamp * 1000 + additionalMs) / 1000);
        saveRoomsData(data);
        return room;
    }
    return null;
}

function addToQueue(queueEntry) {
    const data = loadRoomsData();
    data.queue.push({ ...queueEntry, queuedAt: Date.now() });
    saveRoomsData(data);
}

function removeFromQueue(userId) {
    const data = loadRoomsData();
    data.queue = data.queue.filter(q => q.userId !== userId);
    saveRoomsData(data);
}

function getQueue() {
    return loadRoomsData().queue;
}

function parseDuration(durationStr) {
    const match = durationStr.match(/^(\d+)(d|h|m)$/);
    if (!match) return null;
    const value = parseInt(match[1]);
    const unit = match[2];
    if (unit === 'd') return value * 24 * 60 * 60 * 1000;
    if (unit === 'h') return value * 60 * 60 * 1000;
    if (unit === 'm') return value * 60 * 1000;
    return null;
}

function calcPrice(durationMs, isForOther = false) {
    const days = durationMs / (24 * 60 * 60 * 1000);
    const pricePerDay = isForOther ? (Config.PrivteRoom.Day1 * 1.10) : Config.PrivteRoom.Day1;
    return Math.ceil(days * pricePerDay);
}

function calcRenewalPrice(durationMs, isForOther = false) {
    const days = durationMs / (24 * 60 * 60 * 1000);
    const pricePerDay = isForOther ? 110000 : 100000;
    return Math.ceil(days * pricePerDay);
}

function formatDuration(ms) {
    const days = Math.floor(ms / (24 * 60 * 60 * 1000));
    const hours = Math.floor((ms % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    if (days > 0 && hours > 0) return `${days} يوم و ${hours} ساعة`;
    if (days > 0) return `${days} يوم`;
    return `${hours} ساعة`;
}

async function deleteRoomAndNotify(guild, room, reason = 'انتهاء المدة') {
    try {
        const channel = guild.channels.cache.get(room.channelId);
        if (channel) await channel.delete();
        removeRoom(room.channelId);

        const owner = await guild.members.fetch(room.ownerId).catch(() => null);
        if (owner) {
            const dm = new MessageEmbed()
                .setTitle('تم حذف رومك الخاصة')
                .setColor('#FF4444')
                .setDescription(
                    `**السبب:** ${reason}\n` +
                    `**اسم الروم:** ${room.roomName}\n` +
                    `**تاريخ الحذف:** <t:${Math.floor(Date.now() / 1000)}:F>`
                )
                .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
                .setTimestamp();
            await owner.send({ embeds: [dm] }).catch(() => {});
        }

        await processQueue(guild);
    } catch {}
}

async function processQueue(guild) {
    const queue = getQueue();
    if (queue.length === 0) return;
    const activeRooms = getActiveRooms();
    if (activeRooms.length >= MAX_ACTIVE_ROOMS) return;

    const next = queue[0];
    removeFromQueue(next.userId);

    const member = await guild.members.fetch(next.userId).catch(() => null);
    if (!member) return processQueue(guild);

    const durationMs = parseDuration(next.durationCode) || (7 * 24 * 60 * 60 * 1000);
    const expireTimestamp = Math.floor((Date.now() + durationMs) / 1000);
    const ownerId = next.userId;
    const roomName = next.roomName || member.user.username;

    const Channel = await guild.channels.create(`♢〢・${roomName}`, {
        type: 'GUILD_TEXT',
        parent: (await getPrivateRoomCategory(guild))?.id,
        permissionOverwrites: buildPermissionOverwrites(guild, ownerId),
        rateLimitPerUser: 3600
    }).catch(() => null);

    if (!Channel) return;

    addRoom({
        ownerId,
        channelId: Channel.id,
        roomName,
        expireTimestamp,
        durationCode: next.durationCode
    });

    await ensurePrivateRoomWebhook(Channel);

    const embed = buildRoomEmbed(member.user, expireTimestamp, settings);
    const buttons = buildRoomButtons(expireTimestamp, ownerId);
    await Channel.send({ content: buildRoomContent(), embeds: [embed], components: [buttons] });

    await member.send({
        embeds: [new MessageEmbed()
            .setTitle('تم تفعيل رومك الخاصة من قائمة الانتظار')
            .setColor(settings.لون_الامبيد || '#5865F2')
            .setDescription(`**الروم جاهز:** ${Channel}\n**تاريخ الانتهاء:** <t:${expireTimestamp}:F>`)
            .setTimestamp()]
    }).catch(() => {});
}

function buildPermissionOverwrites(guild, ownerId) {
    return [
        {
            id: guild.roles.everyone.id,
            allow: ['VIEW_CHANNEL'],
            deny: ['SEND_MESSAGES', 'MENTION_EVERYONE']
        },
        {
            id: ownerId,
            allow: ['VIEW_CHANNEL', 'SEND_MESSAGES', 'ATTACH_FILES', 'MENTION_EVERYONE', 'MANAGE_MESSAGES'],
        }
    ];
}

function buildRoomContent() {
    return (
        `** نشر أي مخالفة لقوانين البيع يؤدي إلى تحذير **\n` +
        `> ** السحب لمدة 3 أيام بدون إذن = حذف الروم **\n` +
        `> ** تلقي تحذيرين = حذف الروم **`
    );
}

function buildRoomEmbed(user, expireTimestamp, settings) {
    return new MessageEmbed()
        .setTitle('Dexter S Private Rooms • الرومات الخاصة')
        .setColor(settings.لون_الامبيد || '#5865F2')
        .addFields(
            { name: 'صاحب الروم', value: `${user}`, inline: true },
            { name: 'صنع بواسطة', value: `<@${user.id}>`, inline: true },
            { name: '\u200B', value: '\u200B', inline: false },
            { name: 'صنع في', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true },
            { name: 'ينتهي في', value: `<t:${expireTimestamp}:R>`, inline: true },
            { name: 'مدة الروم', value: `<t:${expireTimestamp}:D>`, inline: true }
        )
        .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
        .setTimestamp();
}

function buildRoomButtons(expireTimestamp, ownerId) {
    return new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId('PrivteRoomDelete')
            .setLabel('حذف الروم')
            .setStyle('DANGER'),
        new MessageButton()
            .setCustomId(`RenameRoom_${ownerId}`)
            .setLabel('تغيير الاسم')
            .setStyle('SECONDARY'),
        new MessageButton()
            .setCustomId(`TimeLeftRoom_${expireTimestamp}_${ownerId}`)
            .setLabel('استعلام عن الوقت')
            .setStyle('PRIMARY')
    );
}

setInterval(async () => {
    const data = loadRoomsData();
    const now = Date.now();

    for (const room of data.rooms.filter(r => r.active)) {
        const guild = client.guilds.cache.first();
        if (!guild) continue;

        if (room.expireTimestamp * 1000 <= now) {
            await deleteRoomAndNotify(guild, room, 'انتهاء مدة الروم');
            continue;
        }

        if (room.lastActivity && (now - room.lastActivity) >= INACTIVITY_LIMIT_MS) {
            await deleteRoomAndNotify(guild, room, 'عدم النشاط لمدة 36 ساعة متواصلة');
        }
    }
}, INACTIVITY_CHECK_INTERVAL);

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild) return;

    if (message.channel.parentId === settings.Rooms.CeatogryPrivteRooms) {
        updateLastActivity(message.channel.id);
        if (settings.ServerInfo && settings.ServerInfo.line) {
            await message.channel.send({ files: [settings.ServerInfo.line] }).catch(() => {});
        }
    }

    if (!message.content.startsWith('$room')) return;
    if (!message.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) &&
        !message.member.roles.cache.has(settings.Admins.DiscordLeder)) return;

    const args = message.content.split(' ');
    const target = message.mentions.members.first();
    const durationStr = args[2];

    if (!target || !durationStr) {
        return message.reply('**الاستخدام الصحيح:** `$room @user 1d/7d/20h`');
    }

    const durationMs = parseDuration(durationStr);
    if (!durationMs || durationMs < 24 * 60 * 60 * 1000) {
        return message.reply('**المدة الأدنى هي يوم واحد.** استخدم صيغة مثل `1d` أو `7d`.');
    }

    const existingRoom = getRoomByOwner(target.user.id);
    if (existingRoom) {
        return message.reply(`**هذا المستخدم لديه روم خاصة بالفعل:** <#${existingRoom.channelId}>`);
    }

    const activeRooms = getActiveRooms();
    const expireTimestamp = Math.floor((Date.now() + durationMs) / 1000);
    const ownerId = target.user.id;
    const roomName = target.user.username;

    if (activeRooms.length >= MAX_ACTIVE_ROOMS) {
        return message.reply(`**الحد الأقصى للرومات الفعالة (${MAX_ACTIVE_ROOMS}) تم الوصول إليه.**`);
    }

    const Channel = await message.guild.channels.create(`♢〢・${roomName}`, {
        type: 'GUILD_TEXT',
        parent: (await getPrivateRoomCategory(message.guild))?.id,
        permissionOverwrites: buildPermissionOverwrites(message.guild, ownerId),
        rateLimitPerUser: 3600
    });

    addRoom({ ownerId, channelId: Channel.id, roomName, expireTimestamp, durationCode: durationStr });

    const embed = buildRoomEmbed(target.user, expireTimestamp, settings);
    const buttons = buildRoomButtons(expireTimestamp, ownerId);
    await Channel.send({ content: buildRoomContent(), embeds: [embed], components: [buttons] });
    await message.reply(`**تم إنشاء الروم الخاص لـ ${target} بنجاح ✅\nالروم:** ${Channel}`);
});

client.on('interactionCreate', async interaction => {
    if (interaction.isSelectMenu() && interaction.customId === 'select_Buy') {
        if (interaction.values[0] === 'Buy_Privte_Room') {
            const existingRoom = getRoomByOwner(interaction.user.id);

            const row = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId('BuyForSelf')
                    .setLabel('روم خاصة بي')
                    .setStyle('PRIMARY'),
                new MessageButton()
                    .setCustomId('BuyForOther')
                    .setLabel('روم لشخص آخر')
                    .setStyle('SECONDARY')
            );

            const embed = new MessageEmbed()
                .setTitle('Dexter S Private Rooms • الرومات الخاصة')
                .setColor(settings.لون_الامبيد || '#5865F2')
                .setDescription('اختر نوع عملية الشراء:')
                .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
                .setTimestamp();

            await interaction.update({ embeds: [embed], components: [row] });
            return;
        }
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;

    if (interaction.customId === 'StartBuyRoom') {
        const row = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId('BuyForSelf')
                .setLabel('روم خاصة بي')
                .setStyle('PRIMARY'),
            new MessageButton()
                .setCustomId('BuyForOther')
                .setLabel('روم لشخص آخر')
                .setStyle('SECONDARY')
        );

        const embed = new MessageEmbed()
            .setTitle('Dexter S Private Rooms • الرومات الخاصة')
            .setColor(settings.لون_الامبيد || '#5865F2')
            .setDescription('اختر نوع عملية الشراء:')
            .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
            .setTimestamp();

        await interaction.update({ embeds: [embed], components: [row] });
        return;
    }

    if (interaction.customId === 'BuyForSelf') {
        const existingRoom = getRoomByOwner(interaction.user.id);

        if (existingRoom) {
            const embed = new MessageEmbed()
                .setTitle('لديك روم خاصة بالفعل')
                .setColor('#FFA500')
                .setDescription(
                    `لديك روم خاصة فعالة: <#${existingRoom.channelId}>\n` +
                    `تنتهي في: <t:${existingRoom.expireTimestamp}:R>`
                )
                .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
                .setTimestamp();

            const row = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId(`TimeLeftRoom_${existingRoom.expireTimestamp}_${interaction.user.id}`)
                    .setLabel('استعلام عن الوقت')
                    .setStyle('PRIMARY'),
                new MessageButton()
                    .setCustomId('RenewMyRoom')
                    .setLabel('تجديد الروم')
                    .setStyle('SUCCESS')
            );

            await interaction.update({ embeds: [embed], components: [row] });
            return;
        }

        const activeRooms = getActiveRooms();
        const priceEmbed = new MessageEmbed()
            .setTitle('أسعار الرومات الخاصة')
            .setColor(settings.لون_الامبيد || '#5865F2')
            .addFields(
                { name: 'يوم واحد', value: `${Config.PrivteRoom.Day1.toLocaleString()} كريدت`, inline: true },
                { name: 'أسبوع (7 أيام)', value: `${Config.PrivteRoom.Day7.toLocaleString()} كريدت`, inline: true },
                { name: 'شهر (30 يوم)', value: `${Config.PrivteRoom.Day30.toLocaleString()} كريدت`, inline: true }
            )
            .setDescription('سعر اليوم الواحد هو المرجع لحساب أي مدة مخصصة.')
            .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
            .setTimestamp();

        if (activeRooms.length >= MAX_ACTIVE_ROOMS) {
            const queue = getQueue();
            const alreadyQueued = queue.find(q => q.userId === interaction.user.id);

            if (alreadyQueued) {
                await interaction.update({
                    embeds: [priceEmbed.setDescription('أنت بالفعل في قائمة الانتظار. ستُخطر عند توفر روم.')],
                    components: []
                });
                return;
            }

            const row = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId('JoinQueue')
                    .setLabel('حجز مكان في قائمة الانتظار')
                    .setStyle('SUCCESS')
            );

            await interaction.update({
                embeds: [priceEmbed.setDescription(
                    `الحد الأقصى (${MAX_ACTIVE_ROOMS} روم فعالة) تم الوصول إليه.\n` +
                    `يمكنك حجز مكانك وسيتم تفعيل رومك تلقائياً عند توفر مكان.`
                )],
                components: [row]
            });
            return;
        }

        const modal = new Modal()
            .setCustomId('SelfRoomDurationModal')
            .setTitle('تحديد مدة الروم الخاصة');

        const durationInput = new TextInputComponent()
            .setCustomId('RoomDuration')
            .setLabel('مدة الروم (مثال: 1d أو 7d أو 30d)')
            .setPlaceholder('الحد الأدنى يوم واحد — 1d')
            .setRequired(true)
            .setStyle('SHORT');

        modal.addComponents(new MessageActionRow().addComponents(durationInput));
        await interaction.showModal(modal);
        return;
    }

    if (interaction.customId === 'BuyForOther') {
        const modal = new Modal()
            .setCustomId('BuyForOtherModal')
            .setTitle('شراء روم لشخص آخر');

        const idInput = new TextInputComponent()
            .setCustomId('TargetUserId')
            .setLabel('الآيدي الخاص بالشخص')
            .setPlaceholder('أدخل الآيدي الرقمي هنا')
            .setRequired(true)
            .setStyle('SHORT');

        modal.addComponents(new MessageActionRow().addComponents(idInput));
        await interaction.showModal(modal);
        return;
    }

    if (interaction.customId === 'RenewMyRoom') {
        const modal = new Modal()
            .setCustomId('RenewMyRoomModal')
            .setTitle('تجديد رومك الخاصة');

        const durationInput = new TextInputComponent()
            .setCustomId('RenewDuration')
            .setLabel('مدة التجديد (مثال: 1d أو 7d)')
            .setPlaceholder('الحد الأدنى يوم واحد — 1d')
            .setRequired(true)
            .setStyle('SHORT');

        modal.addComponents(new MessageActionRow().addComponents(durationInput));
        await interaction.showModal(modal);
        return;
    }

    if (interaction.customId === 'JoinQueue') {
        const modal = new Modal()
            .setCustomId('JoinQueueModal')
            .setTitle('حجز مكان في قائمة الانتظار');

        const durationInput = new TextInputComponent()
            .setCustomId('QueueDuration')
            .setLabel('مدة الروم المطلوبة (مثال: 7d)')
            .setPlaceholder('الحد الأدنى يوم واحد')
            .setRequired(true)
            .setStyle('SHORT');

        const nameInput = new TextInputComponent()
            .setCustomId('QueueRoomName')
            .setLabel('اسم الروم')
            .setPlaceholder('أدخل اسم رومك المطلوب')
            .setRequired(true)
            .setStyle('SHORT');

        modal.addComponents(
            new MessageActionRow().addComponents(durationInput),
            new MessageActionRow().addComponents(nameInput)
        );

        await interaction.showModal(modal);
        return;
    }

    if (interaction.customId.startsWith('CopyTransfer_')) {
        const encoded = interaction.customId.slice('CopyTransfer_'.length);
        const transferCode = Buffer.from(encoded, 'base64').toString('utf8');
        await interaction.reply({ content: transferCode, ephemeral: true });
        return;
    }

    if (interaction.customId === 'CancelButton') {
        await interaction.update({ content: 'تم إلغاء العملية.', embeds: [], components: [] });
        return;
    }

    if (interaction.customId.startsWith('PrivteRoomCreate_')) {
        const parts = interaction.customId.split('_');
        const durationCode = parts[1];
        const targetId = parts[2] || null;

        const modal = new Modal()
            .setCustomId(`PostModalPrivteRoom_${durationCode}_${targetId || 'self'}`)
            .setTitle('اتمام عملية شراء الروم الخاصة');

        const nameInput = new TextInputComponent()
            .setCustomId('NameRoom')
            .setLabel('ما اسم الروم الذي تريده؟')
            .setPlaceholder('اكتب اسم الروم هنا')
            .setRequired(true)
            .setStyle('SHORT');

        modal.addComponents(new MessageActionRow().addComponents(nameInput));
        await interaction.showModal(modal);
        return;
    }

    if (interaction.customId === 'PrivteRoomDelete') {
        if (!interaction.member.roles.cache.has(settings.Admins.DiscordLeder) &&
            !interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR)) return;

        await interaction.reply({ content: 'سيتم حذف الروم الخاصة بعد قليل.', ephemeral: true });

        setTimeout(async () => {
            const room = getRoomByChannel(interaction.channel.id);
            if (room) {
                await deleteRoomAndNotify(interaction.guild, room, 'حذف يدوي من الإدارة');
            } else {
                await interaction.channel.delete().catch(() => {});
            }
        }, 3000);
        return;
    }

    if (interaction.customId.startsWith('RenameRoom_')) {
        const ownerId = interaction.customId.split('_')[1];
        if (interaction.user.id !== ownerId &&
            !interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR)) {
            return interaction.reply({ content: 'هذا الزر مخصص لصاحب الروم فقط.', ephemeral: true });
        }

        const modal = new Modal()
            .setCustomId('SubmitRenameRoom')
            .setTitle('تغيير اسم الروم');

        const nameInput = new TextInputComponent()
            .setCustomId('NewRoomName')
            .setLabel('الاسم الجديد للروم:')
            .setPlaceholder('اكتب الاسم الجديد هنا')
            .setRequired(true)
            .setStyle('SHORT');

        modal.addComponents(new MessageActionRow().addComponents(nameInput));
        await interaction.showModal(modal);
        return;
    }

    if (interaction.customId.startsWith('TimeLeftRoom_')) {
        const parts = interaction.customId.split('_');
        const expireTimestamp = parts[1];
        const ownerId = parts[2];

        if (interaction.user.id !== ownerId &&
            !interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR)) {
            return interaction.reply({ content: 'هذا الزر مخصص لصاحب الروم فقط.', ephemeral: true });
        }

        await interaction.reply({
            content: `**الوقت المتبقي:** <t:${expireTimestamp}:R>\n**تاريخ الانتهاء:** <t:${expireTimestamp}:F>`,
            ephemeral: true
        });
        return;
    }

    if (interaction.customId.startsWith('RenewForOther_')) {
        const targetId = interaction.customId.split('_')[1];
        const modal = new Modal()
            .setCustomId(`RenewForOtherModal_${targetId}`)
            .setTitle('تجديد روم لشخص آخر');

        const durationInput = new TextInputComponent()
            .setCustomId('RenewDurationOther')
            .setLabel('مدة التجديد (مثال: 7d)')
            .setPlaceholder('الحد الأدنى يوم واحد')
            .setRequired(true)
            .setStyle('SHORT');

        modal.addComponents(new MessageActionRow().addComponents(durationInput));
        await interaction.showModal(modal);
        return;
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isModalSubmit()) return;

    if (interaction.customId === 'SelfRoomDurationModal') {
        const durationStr = interaction.fields.getTextInputValue('RoomDuration').trim();
        const durationMs = parseDuration(durationStr);

        if (!durationMs || durationMs < 24 * 60 * 60 * 1000) {
            return interaction.reply({ content: 'المدة الأدنى هي يوم واحد. مثال: `1d` أو `7d`.', ephemeral: true });
        }

        const price = calcPrice(durationMs);
        const tax = Math.ceil(price * (20 / 19) + 1);
        const transferCode = `#credit ${settings.BankID} ${tax}`;
        const durationText = formatDuration(durationMs);

        const embed = new MessageEmbed()
            .setTitle(`شراء روم خاصة — ${durationText}`)
            .setColor(settings.لون_الامبيد || '#5865F2')
            .addFields(
                { name: 'المدة', value: durationText, inline: true },
                { name: 'السعر', value: `${price.toLocaleString()} كريدت`, inline: true },
                { name: 'السعر بعد الضريبة', value: `${tax.toLocaleString()} كريدت`, inline: true }
            )
            .setDescription(`انسخ كود التحويل بالأسفل وأتمم التحويل خلال دقيقتين:\n\`\`\`${transferCode}\`\`\``)
            .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
            .setTimestamp();

        const row = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`CopyTransfer_${Buffer.from(transferCode).toString('base64')}`)
                .setLabel('نسخ كود التحويل')
                .setStyle('SUCCESS'),
            new MessageButton()
                .setCustomId('CancelButton')
                .setLabel('إلغاء العملية')
                .setStyle('DANGER')
        );

        await interaction.reply({ embeds: [embed], components: [row], ephemeral: false });

        const filter = m => {
    if (m.author.id !== settings.Probot) return false;
    if (!m.content.includes(':moneybag:') && !m.content.includes('تحويل')) return false;
    if (!m.content.includes(settings.BankID)) return false;
    if (!m.content.includes(interaction.user.username) && !m.content.includes(interaction.user.id)) return false;
    
    const tolerance = 1000;
    const numbers = m.content.match(/\d{3,}/g);
    if (!numbers) return false;
    
    return numbers.some(numStr => {
        const num = parseInt(numStr.replace(/,/g, ''));
        const diff = Math.abs(num - price);
        return diff <= tolerance;
    });
};

try {
    await interaction.channel.awaitMessages({ filter, max: 1, time: 120000, errors: ['time'] });
            const continueRow = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId(`PrivteRoomCreate_${durationStr}_self`)
                    .setLabel('اضغط هنا لإتمام العملية')
                    .setStyle('PRIMARY')
            );

            await interaction.editReply({
                embeds: [embed.setDescription('**تمت عملية الشراء بنجاح ✅**\nاضغط على الزر بالأسفل وحدد اسم رومك.')],
                components: [continueRow]
            });

        } catch {
            await interaction.editReply({
                embeds: [embed.setDescription('انتهى الوقت أو كود التحويل غير صحيح. تم إلغاء العملية.')],
                components: []
            });
        }
        return;
    }

    if (interaction.customId === 'BuyForOtherModal') {
        const targetId = interaction.fields.getTextInputValue('TargetUserId').trim().replace(/\D/g, '');

        const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
        if (!targetMember) {
            return interaction.reply({ content: 'لم يتم العثور على هذا الشخص في السيرفر. تأكد من الآيدي.', ephemeral: true });
        }

        const existingRoom = getRoomByOwner(targetId);

        if (existingRoom) {
            const row = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId(`TimeLeftRoom_${existingRoom.expireTimestamp}_${targetId}`)
                    .setLabel('استعلام عن الوقت')
                    .setStyle('PRIMARY'),
                new MessageButton()
                    .setCustomId(`RenewForOther_${targetId}`)
                    .setLabel('تجديد الروم')
                    .setStyle('SUCCESS')
            );

            const embed = new MessageEmbed()
                .setTitle(`روم ${targetMember.user.username} الخاصة`)
                .setColor('#FFA500')
                .setDescription(
                    `لدى ${targetMember.user} روم خاصة فعالة: <#${existingRoom.channelId}>\n` +
                    `تنتهي في: <t:${existingRoom.expireTimestamp}:R>`
                )
                .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
                .setTimestamp();

            await interaction.reply({ embeds: [embed], components: [row], ephemeral: false });
            return;
        }

        const activeRooms = getActiveRooms();
        const priceEmbed = new MessageEmbed()
            .setTitle(`شراء روم لـ ${targetMember.user.username}`)
            .setColor(settings.لون_الامبيد || '#5865F2')
            .setDescription(
                `ملاحظة: أسعار شراء روم لشخص آخر أعلى بنسبة 10%.\n\n` +
                `سعر اليوم: ${Math.ceil(Config.PrivteRoom.Day1 * 1.10).toLocaleString()} كريدت`
            )
            .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
            .setTimestamp();

        if (activeRooms.length >= MAX_ACTIVE_ROOMS) {
            await interaction.reply({
                embeds: [priceEmbed.setDescription('لا تتوفر رومات حالياً. لا يمكن حجز مكان لشخص آخر.')],
                components: []
            });
            return;
        }

        const modal = new Modal()
            .setCustomId(`BuyForOtherDetailsModal_${targetId}`)
            .setTitle(`تفاصيل الروم لـ ${targetMember.user.username}`);

        const durationInput = new TextInputComponent()
            .setCustomId('OtherRoomDuration')
            .setLabel('مدة الروم (مثال: 7d)')
            .setPlaceholder('الحد الأدنى يوم واحد')
            .setRequired(true)
            .setStyle('SHORT');

        const nameInput = new TextInputComponent()
            .setCustomId('OtherRoomName')
            .setLabel('اسم الروم')
            .setPlaceholder('أدخل الاسم المطلوب للروم')
            .setRequired(true)
            .setStyle('SHORT');

        modal.addComponents(
            new MessageActionRow().addComponents(durationInput),
            new MessageActionRow().addComponents(nameInput)
        );

        await interaction.showModal(modal);
        return;
    }

    if (interaction.customId.startsWith('BuyForOtherDetailsModal_')) {
        const targetId = interaction.customId.split('_')[1];
        const durationStr = interaction.fields.getTextInputValue('OtherRoomDuration').trim();
        const roomName = interaction.fields.getTextInputValue('OtherRoomName').trim();
        const durationMs = parseDuration(durationStr);

        if (!durationMs || durationMs < 24 * 60 * 60 * 1000) {
            return interaction.reply({ content: 'المدة الأدنى هي يوم واحد.', ephemeral: true });
        }

        const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
        if (!targetMember) {
            return interaction.reply({ content: 'لم يتم العثور على الشخص.', ephemeral: true });
        }

        const price = calcPrice(durationMs, true);
        const tax = Math.ceil(price * (20 / 19) + 1);
        const transferCode = `#credit ${settings.BankID} ${tax}`;
        const durationText = formatDuration(durationMs);

        const embed = new MessageEmbed()
            .setTitle(`شراء روم لـ ${targetMember.user.username} — ${durationText}`)
            .setColor(settings.لون_الامبيد || '#5865F2')
            .addFields(
                { name: 'المستفيد', value: `${targetMember.user}`, inline: true },
                { name: 'المدة', value: durationText, inline: true },
                { name: 'اسم الروم', value: roomName, inline: true },
                { name: 'السعر', value: `${price.toLocaleString()} كريدت`, inline: true },
                { name: 'السعر بعد الضريبة', value: `${tax.toLocaleString()} كريدت`, inline: true }
            )
            .setDescription(`\`\`\`${transferCode}\`\`\``)
            .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
            .setTimestamp();

        const row = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`CopyTransfer_${Buffer.from(transferCode).toString('base64')}`)
                .setLabel('نسخ كود التحويل')
                .setStyle('SUCCESS'),
            new MessageButton()
                .setCustomId('CancelButton')
                .setLabel('إلغاء')
                .setStyle('DANGER')
        );

        await interaction.reply({ embeds: [embed], components: [row], ephemeral: false });

        const filter = m =>
            m.author.id === settings.Probot &&
            (m.content.includes(':moneybag:') || m.content.includes('تحويل')) &&
            m.content.includes(settings.BankID) &&
            (m.content.includes(interaction.user.username) || m.content.includes(interaction.user.id)) &&
            m.content.includes(String(price));

        try {
            await interaction.channel.awaitMessages({ filter, max: 1, time: 120000, errors: ['time'] });

            const expireTimestamp = Math.floor((Date.now() + durationMs) / 1000);

            const Channel = await interaction.guild.channels.create(`♢〢・${roomName}`, {
                type: 'GUILD_TEXT',
                parent: (await getPrivateRoomCategory(interaction.guild))?.id,
                permissionOverwrites: buildPermissionOverwrites(interaction.guild, targetId),
                rateLimitPerUser: 3600
            });

            addRoom({
                ownerId: targetId,
                channelId: Channel.id,
                roomName,
                expireTimestamp,
                durationCode: durationStr
            });

            const roomEmbed = buildRoomEmbed(targetMember.user, expireTimestamp, settings);
            const buttons = buildRoomButtons(expireTimestamp, targetId);
            await Channel.send({ content: buildRoomContent(), embeds: [roomEmbed], components: [buttons] });

            const invoice = new MessageEmbed()
                .setTitle('فاتورة — روم خاصة')
                .setColor('#00CC44')
                .addFields(
                    { name: 'المشتري', value: `${interaction.user}`, inline: true },
                    { name: 'المستفيد', value: `${targetMember.user}`, inline: true },
                    { name: 'الروم', value: `${Channel}`, inline: true },
                    { name: 'المدة', value: durationText, inline: true },
                    { name: 'المبلغ المدفوع', value: `${price.toLocaleString()} كريدت`, inline: true },
                    { name: 'تاريخ الانتهاء', value: `<t:${expireTimestamp}:F>`, inline: true }
                )
                .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
                .setTimestamp();

            await interaction.user.send({ embeds: [invoice] }).catch(() => {});
            await targetMember.send({ embeds: [invoice] }).catch(() => {});

            await interaction.editReply({
                embeds: [embed.setDescription(`**تمت عملية الشراء بنجاح ✅**\nالروم جاهز: ${Channel}`)],
                components: []
            });

        } catch {
            await interaction.editReply({
                embeds: [embed.setDescription('انتهى الوقت أو كود التحويل غير صحيح. تم إلغاء العملية.')],
                components: []
            });
        }
        return;
    }

    if (interaction.customId === 'RenewMyRoomModal') {
        const durationStr = interaction.fields.getTextInputValue('RenewDuration').trim();
        const durationMs = parseDuration(durationStr);

        if (!durationMs || durationMs < 24 * 60 * 60 * 1000) {
            return interaction.reply({ content: 'المدة الأدنى هي يوم واحد.', ephemeral: true });
        }

        const existingRoom = getRoomByOwner(interaction.user.id);
        if (!existingRoom) {
            return interaction.reply({ content: 'لا تمتلك روماً خاصة فعالة حالياً.', ephemeral: true });
        }

        const price = calcRenewalPrice(durationMs, false);
        const tax = Math.ceil(price * (20 / 19) + 1);
        const transferCode = `#credit ${settings.BankID} ${tax}`;
        const durationText = formatDuration(durationMs);

        const embed = new MessageEmbed()
            .setTitle(`تجديد الروم الخاصة — ${durationText}`)
            .setColor(settings.لون_الامبيد || '#5865F2')
            .addFields(
                { name: 'المدة المضافة', value: durationText, inline: true },
                { name: 'السعر', value: `${price.toLocaleString()} كريدت`, inline: true },
                { name: 'السعر بعد الضريبة', value: `${tax.toLocaleString()} كريدت`, inline: true }
            )
            .setDescription(`\`\`\`${transferCode}\`\`\``)
            .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
            .setTimestamp();

        const row = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`CopyTransfer_${Buffer.from(transferCode).toString('base64')}`)
                .setLabel('نسخ كود التحويل')
                .setStyle('SUCCESS'),
            new MessageButton()
                .setCustomId('CancelButton')
                .setLabel('إلغاء')
                .setStyle('DANGER')
        );

        await interaction.reply({ embeds: [embed], components: [row], ephemeral: false });

        const filter = m =>
            m.author.id === settings.Probot &&
            (m.content.includes(':moneybag:') || m.content.includes('تحويل')) &&
            m.content.includes(settings.BankID) &&
            (m.content.includes(interaction.user.username) || m.content.includes(interaction.user.id)) &&
            m.content.includes(String(price));

        try {
            await interaction.channel.awaitMessages({ filter, max: 1, time: 120000, errors: ['time'] });

            const updatedRoom = extendRoom(existingRoom.channelId, durationMs);
            const newExpire = updatedRoom.expireTimestamp;

            const roomChannel = interaction.guild.channels.cache.get(existingRoom.channelId);
            if (roomChannel) {
                const buttons = buildRoomButtons(newExpire, interaction.user.id);
                const roomEmbed = buildRoomEmbed(interaction.user, newExpire, settings);
                await roomChannel.send({ embeds: [roomEmbed], components: [buttons] });
            }

            await interaction.editReply({
                embeds: [embed.setDescription(
                    `**تم تجديد رومك بنجاح ✅**\n` +
                    `تاريخ الانتهاء الجديد: <t:${newExpire}:F>`
                )],
                components: []
            });

        } catch {
            await interaction.editReply({
                embeds: [embed.setDescription('انتهى الوقت أو كود التحويل غير صحيح. تم إلغاء العملية.')],
                components: []
            });
        }
        return;
    }

    if (interaction.customId.startsWith('RenewForOtherModal_')) {
        const targetId = interaction.customId.split('_')[1];
        const durationStr = interaction.fields.getTextInputValue('RenewDurationOther').trim();
        const durationMs = parseDuration(durationStr);

        if (!durationMs || durationMs < 24 * 60 * 60 * 1000) {
            return interaction.reply({ content: 'المدة الأدنى هي يوم واحد.', ephemeral: true });
        }

        const existingRoom = getRoomByOwner(targetId);
        if (!existingRoom) {
            return interaction.reply({ content: 'هذا الشخص لا يمتلك روماً خاصة فعالة.', ephemeral: true });
        }

        const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
        const price = calcRenewalPrice(durationMs, true);
        const tax = Math.ceil(price * (20 / 19) + 1);
        const transferCode = `#credit ${settings.BankID} ${tax}`;
        const durationText = formatDuration(durationMs);

        const embed = new MessageEmbed()
            .setTitle(`تجديد روم ${targetMember ? targetMember.user.username : targetId} — ${durationText}`)
            .setColor(settings.لون_الامبيد || '#5865F2')
            .addFields(
                { name: 'المستفيد', value: targetMember ? `${targetMember.user}` : targetId, inline: true },
                { name: 'المدة المضافة', value: durationText, inline: true },
                { name: 'السعر', value: `${price.toLocaleString()} كريدت`, inline: true },
                { name: 'السعر بعد الضريبة', value: `${tax.toLocaleString()} كريدت`, inline: true }
            )
            .setDescription(`\`\`\`${transferCode}\`\`\``)
            .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
            .setTimestamp();

        const row = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`CopyTransfer_${Buffer.from(transferCode).toString('base64')}`)
                .setLabel('نسخ كود التحويل')
                .setStyle('SUCCESS'),
            new MessageButton()
                .setCustomId('CancelButton')
                .setLabel('إلغاء')
                .setStyle('DANGER')
        );

        await interaction.reply({ embeds: [embed], components: [row], ephemeral: false });

        const filter = m =>
            m.author.id === settings.Probot &&
            (m.content.includes(':moneybag:') || m.content.includes('تحويل')) &&
            m.content.includes(settings.BankID) &&
            (m.content.includes(interaction.user.username) || m.content.includes(interaction.user.id)) &&
            m.content.includes(String(price));

        try {
            await interaction.channel.awaitMessages({ filter, max: 1, time: 120000, errors: ['time'] });

            const updatedRoom = extendRoom(existingRoom.channelId, durationMs);
            const newExpire = updatedRoom.expireTimestamp;

            const roomChannel = interaction.guild.channels.cache.get(existingRoom.channelId);
            if (roomChannel && targetMember) {
                const buttons = buildRoomButtons(newExpire, targetId);
                const roomEmbed = buildRoomEmbed(targetMember.user, newExpire, settings);
                await roomChannel.send({ embeds: [roomEmbed], components: [buttons] });
            }

            const invoice = new MessageEmbed()
                .setTitle('فاتورة تجديد — روم خاصة')
                .setColor('#00CC44')
                .addFields(
                    { name: 'المشتري', value: `${interaction.user}`, inline: true },
                    { name: 'المستفيد', value: targetMember ? `${targetMember.user}` : targetId, inline: true },
                    { name: 'المدة المضافة', value: durationText, inline: true },
                    { name: 'المبلغ المدفوع', value: `${price.toLocaleString()} كريدت`, inline: true },
                    { name: 'تاريخ الانتهاء الجديد', value: `<t:${newExpire}:F>`, inline: true }
                )
                .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
                .setTimestamp();

            await interaction.user.send({ embeds: [invoice] }).catch(() => {});
            if (targetMember) await targetMember.send({ embeds: [invoice] }).catch(() => {});

            await interaction.editReply({
                embeds: [embed.setDescription(`**تم تجديد الروم بنجاح ✅**\nتاريخ الانتهاء الجديد: <t:${newExpire}:F>`)],
                components: []
            });

        } catch {
            await interaction.editReply({
                embeds: [embed.setDescription('انتهى الوقت أو كود التحويل غير صحيح. تم إلغاء العملية.')],
                components: []
            });
        }
        return;
    }

    if (interaction.customId.startsWith('PostModalPrivteRoom_')) {
        const parts = interaction.customId.split('_');
        const durationCode = parts[1];
        const targetIndicator = parts[2] || 'self';
        const isSelf = targetIndicator === 'self';
        const ownerId = isSelf ? interaction.user.id : targetIndicator;

        const durationMs = parseDuration(durationCode) || (7 * 24 * 60 * 60 * 1000);
        const expireTimestamp = Math.floor((Date.now() + durationMs) / 1000);
        const roomName = interaction.fields.getTextInputValue('NameRoom').trim();

        const existingRoom = getRoomByOwner(ownerId);
        if (existingRoom) {
            return interaction.update({
                embeds: [new MessageEmbed()
                    .setColor('#FF4444')
                    .setDescription(`هذا المستخدم لديه روم خاصة بالفعل: <#${existingRoom.channelId}>`)
                    .setTimestamp()],
                components: []
            });
        }

        const Channel = await interaction.guild.channels.create(`♢〢・${roomName}`, {
            type: 'GUILD_TEXT',
            parent: (await getPrivateRoomCategory(interaction.guild))?.id,
            permissionOverwrites: buildPermissionOverwrites(interaction.guild, ownerId),
            rateLimitPerUser: 3600
        });

        addRoom({ ownerId, channelId: Channel.id, roomName, expireTimestamp, durationCode });
        await ensurePrivateRoomWebhook(Channel);

        const ownerUser = isSelf
            ? interaction.user
            : await interaction.guild.members.fetch(ownerId).then(m => m.user).catch(() => interaction.user);

        const roomEmbed = buildRoomEmbed(ownerUser, expireTimestamp, settings);
        const buttons = buildRoomButtons(expireTimestamp, ownerId);
        await Channel.send({ content: buildRoomContent(), embeds: [roomEmbed], components: [buttons] });

        const confirmEmbed = new MessageEmbed()
            .setTitle('تم إنشاء الروم الخاصة بنجاح ✅')
            .setColor('#00CC44')
            .setDescription(`الروم جاهز: ${Channel}\nتاريخ الانتهاء: <t:${expireTimestamp}:F>`)
            .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
            .setTimestamp();

        await interaction.update({ embeds: [confirmEmbed], components: [] });

        const invoice = new MessageEmbed()
            .setTitle('فاتورة — روم خاصة جديدة')
            .setColor('#00CC44')
            .addFields(
                { name: 'الروم', value: `${Channel}`, inline: true },
                { name: 'المدة', value: formatDuration(durationMs), inline: true },
                { name: 'تاريخ الانتهاء', value: `<t:${expireTimestamp}:F>`, inline: true }
            )
            .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
            .setTimestamp();

        if (!isSelf) {
            const targetMember = await interaction.guild.members.fetch(ownerId).catch(() => null);
            if (targetMember) await targetMember.send({ embeds: [invoice] }).catch(() => {});
        }
        await interaction.user.send({ embeds: [invoice] }).catch(() => {});
        return;
    }

    if (interaction.customId === 'JoinQueueModal') {
        const durationStr = interaction.fields.getTextInputValue('QueueDuration').trim();
        const roomName = interaction.fields.getTextInputValue('QueueRoomName').trim();
        const durationMs = parseDuration(durationStr);

        if (!durationMs || durationMs < 24 * 60 * 60 * 1000) {
            return interaction.reply({ content: 'المدة الأدنى هي يوم واحد.', ephemeral: true });
        }

        const queue = getQueue();
        if (queue.find(q => q.userId === interaction.user.id)) {
            return interaction.reply({ content: 'أنت بالفعل في قائمة الانتظار.', ephemeral: true });
        }

        addToQueue({ userId: interaction.user.id, durationCode: durationStr, roomName });

        const queuePosition = getQueue().findIndex(q => q.userId === interaction.user.id) + 1;

        await interaction.reply({
            embeds: [new MessageEmbed()
                .setTitle('تم تسجيلك في قائمة الانتظار')
                .setColor('#FFA500')
                .setDescription(
                    `ترتيبك في القائمة: **#${queuePosition}**\n` +
                    `ستُخطر بالخاص عند توفر مكان لرومك.`
                )
                .setFooter({ text: 'Dexter S Private Rooms • الرومات الخاصة' })
                .setTimestamp()],
            ephemeral: true
        });
        return;
    }

    if (interaction.customId === 'SubmitRenameRoom') {
        const newName = interaction.fields.getTextInputValue('NewRoomName').trim();
        try {
            await interaction.channel.setName(`♢〢・${newName}`);
            const data = loadRoomsData();
            const room = data.rooms.find(r => r.channelId === interaction.channel.id && r.active);
            if (room) {
                room.roomName = newName;
                saveRoomsData(data);
            }
            await interaction.reply({ content: `تم تغيير اسم الروم إلى: \`${newName}\` ✅`, ephemeral: true });
        } catch {
            await interaction.reply({ content: 'حدث خطأ أثناء تغيير الاسم. ربما استهلكت الحد الأقصى لتغيير الاسم، حاول لاحقاً.', ephemeral: true });
        }
        return;
    }
});