const { db, settings } = require('../index');

const GUILD_CONFIG_PREFIX = 'ServerSetupAll_';
const warnedMissingRoomCategoryGuilds = new Set();

const TICKET_CONFIG = {
    support: {
        label: 'الدعم الفني',
        categoryKey: 'CetagryTicket.support',
        roleKey: 'Admins.DiscordStaff',
        categoryPath: ['CetagryTicket', 'support'],
        rolePath: ['Admins', 'DiscordStaff'],
    },
    judge: {
        label: 'القضاة',
        categoryKey: 'CetagryTicket.Tasher',
        roleKey: 'Admins.Kdaa',
        categoryPath: ['CetagryTicket', 'Tasher'],
        rolePath: ['Admins', 'Kdaa'],
    },
};

function readPath(object, parts) {
    return parts.reduce((value, key) => value?.[key], object);
}

async function getGuildOverrides(guildId) {
    return db.get(`${GUILD_CONFIG_PREFIX}${guildId}`).catch(() => null);
}

async function resolveCategory(guild, id) {
    if (!guild || !/^\d{15,22}$/.test(String(id || ''))) return null;
    const channel = guild.channels.cache.get(String(id)) ||
        await guild.channels.fetch(String(id)).catch(() => null);
    return channel?.type === 'GUILD_CATEGORY' ? channel : null;
}

async function resolveRole(guild, id) {
    if (!guild || !/^\d{15,22}$/.test(String(id || ''))) return null;
    const role = guild.roles.cache.get(String(id)) ||
        await guild.roles.fetch(String(id)).catch(() => null);
    return role && role.id !== guild.id ? role : null;
}

async function getTicketSetup(guild, kind) {
    const definition = TICKET_CONFIG[kind];
    if (!definition || !guild) return { category: null, staffRole: null };

    const overrides = await getGuildOverrides(guild.id);
    const categoryId = overrides?.[definition.categoryKey] ??
        readPath(settings, definition.categoryPath);
    const roleId = overrides?.[definition.roleKey] ??
        readPath(settings, definition.rolePath);

    const [category, staffRole] = await Promise.all([
        resolveCategory(guild, categoryId),
        resolveRole(guild, roleId),
    ]);

    return { category, staffRole };
}

async function getPrivateRoomCategory(guild) {
    if (!guild) return null;
    const overrides = await getGuildOverrides(guild.id);
    const categoryId = overrides?.['Rooms.CeatogryPrivteRooms'] ??
        settings.Rooms?.CeatogryPrivteRooms;
    const category = await resolveCategory(guild, categoryId);
    if (!category && categoryId && !warnedMissingRoomCategoryGuilds.has(guild.id)) {
        warnedMissingRoomCategoryGuilds.add(guild.id);
        console.warn(`[PrivateRooms] Configured category is missing or invalid in guild ${guild.id}; creating rooms without a parent category until /ticket-setup private-room is used.`);
    }
    return category;
}

function ticketSetupHint(kind) {
    const definition = TICKET_CONFIG[kind];
    return `إعداد تذكرة ${definition?.label || 'السيرفر'} غير مكتمل أو يحتوي معرفًا قديمًا. استخدم /ticket-setup ثم اختر التصنيف والرتبة من القوائم.`;
}

module.exports = {
    getTicketSetup,
    getPrivateRoomCategory,
    ticketSetupHint,
};
