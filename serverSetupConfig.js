const { db, settings } = require('../index');
const Roles = require('../config/Roles');

const ACTIVE_GUILD_KEY = 'ServerSetupAllActiveGuild';
const guildConfigKey = guildId => `ServerSetupAll_${guildId}`;
const serverLineKey = guildId => `ServerInfoLine_${guildId}`;
const serverLineCache = new Map();

const CONFIG_FIELDS = [
    { key: 'BankID', label: 'حساب استلام التحويلات', kind: 'user', target: 'settings', path: 'BankID' },
    { key: 'Probot', label: 'حساب بوت التحويلات', kind: 'user', target: 'settings', path: 'Probot' },
    { key: 'RootBot', label: 'حساب بوت RootBot للتحويلات', kind: 'user', target: 'settings', path: 'RootBot' },
    { key: 'AdamC', label: 'حساب بوت AdamC للتحويلات', kind: 'user', target: 'settings', path: 'AdamC' },
    { key: 'RoleCoOwner', label: 'رتبة المالك المساعد', kind: 'role', target: 'settings', path: 'RoleCoOwner' },
    { key: 'Admins.DiscordStaff', label: 'رتبة طاقم الإدارة', kind: 'role', target: 'settings', path: 'Admins.DiscordStaff' },
    { key: 'Admins.DiscordLeder', label: 'رتبة الإدارة العليا', kind: 'role', target: 'settings', path: 'Admins.DiscordLeder' },
    { key: 'Admins.Kdaa', label: 'رتبة القضاة', kind: 'role', target: 'settings', path: 'Admins.Kdaa' },
    { key: 'Rooms.RoomPosts', label: 'روم المنشورات المميزة', kind: 'channel', target: 'settings', path: 'Rooms.RoomPosts' },
    { key: 'Rooms.RoomAds', label: 'روم الإعلانات', kind: 'channel', target: 'settings', path: 'Rooms.RoomAds' },
    { key: 'Rooms.CeatogryPrivteRooms', label: 'كاتيجوري الرومات الخاصة', kind: 'category', target: 'settings', path: 'Rooms.CeatogryPrivteRooms' },
    { key: 'Rooms.LogRoles', label: 'روم سجلات الرتب', kind: 'channel', target: 'settings', path: 'Rooms.LogRoles' },
    { key: 'Rooms.LogPosts', label: 'روم سجلات المنشورات', kind: 'channel', target: 'settings', path: 'Rooms.LogPosts' },
    { key: 'Rooms.LogAds', label: 'روم سجلات الإعلانات', kind: 'channel', target: 'settings', path: 'Rooms.LogAds' },
    { key: 'Rooms.LogPrivteRooms', label: 'روم سجلات الرومات الخاصة', kind: 'channel', target: 'settings', path: 'Rooms.LogPrivteRooms' },
    { key: 'Rooms.LogTranscreipt', label: 'روم حفظ سجلات التذاكر', kind: 'channel', target: 'settings', path: 'Rooms.LogTranscreipt' },
    { key: 'Rooms.Warns', label: 'روم التحذيرات', kind: 'channel', target: 'settings', path: 'Rooms.Warns' },
    { key: 'Rooms.Orders', label: 'روم سجل الطلبات', kind: 'channel', target: 'settings', path: 'Rooms.Orders' },
    { key: 'Rooms.Sug', label: 'روم الاقتراحات', kind: 'channel', target: 'settings', path: 'Rooms.Sug' },
    { key: 'Rooms.Feedback', label: 'روم الآراء', kind: 'channel', target: 'settings', path: 'Rooms.Feedback' },
    { key: 'Rooms.Tax', label: 'روم الضريبة', kind: 'channel', target: 'settings', path: 'Rooms.Tax' },
    { key: 'Rooms.Adsrooms', label: 'كاتيجوري غرف الإعلانات', kind: 'category', target: 'settings', path: 'Rooms.Adsrooms' },
    { key: 'Rooms.LogAdminHelper', label: 'روم سجل مساعد الإدارة والفواتير', kind: 'channel', target: 'settings', path: 'Rooms.LogAdminHelper' },
    { key: 'Rooms.ReviewAds', label: 'روم مراجعة الإعلانات الخاصة', kind: 'channel', target: 'settings', path: 'Rooms.ReviewAds' },
    { key: 'Rooms.Scammers', label: 'روم قائمة المحتالين', kind: 'channel', target: 'settings', path: 'Rooms.Scammers' },
    { key: 'Rooms.Verdicts', label: 'روم أحكام القضايا', kind: 'channel', target: 'settings', path: 'Rooms.Verdicts' },
    { key: 'Rooms.CaseArchive', label: 'روم أرشيف القضايا', kind: 'channel', target: 'settings', path: 'Rooms.CaseArchive' },
    { key: 'Rooms.PremiumPosts', label: 'روم المنشورات المميزة في معلومات القوانين', kind: 'channel', target: 'settings', path: 'Rooms.PremiumPosts' },
    { key: 'Rooms.PremiumRankRequest', label: 'روم طلب الرتب المميزة في معلومات القوانين', kind: 'channel', target: 'settings', path: 'Rooms.PremiumRankRequest' },
    { key: 'CetagryTicket.support', label: 'كاتيجوري تذاكر الدعم الفني', kind: 'category', target: 'settings', path: 'CetagryTicket.support' },
    { key: 'CetagryTicket.Tasher', label: 'كاتيجوري تذاكر القضاة', kind: 'category', target: 'settings', path: 'CetagryTicket.Tasher' },
    { key: 'Apply.MasoulKbool', label: 'رتبة قبول التقديمات', kind: 'role', target: 'settings', path: 'Apply.MasoulKbool' },
    { key: 'Apply.staff.Room', label: 'روم تقديم الإدارة', kind: 'channel', target: 'settings', path: 'Apply.staff.Room' },
    { key: 'Apply.staff.Role', label: 'رتبة الإدارة الناتجة عن التقديم', kind: 'role', target: 'settings', path: 'Apply.staff.Role' },
    { key: 'Apply.Kdaa.Room', label: 'روم تقديم القضاة', kind: 'channel', target: 'settings', path: 'Apply.Kdaa.Room' },
    { key: 'Apply.Kdaa.Role', label: 'رتبة القاضي الناتجة عن التقديم', kind: 'role', target: 'settings', path: 'Apply.Kdaa.Role' },
    { key: 'Apply.Waset.Room', label: 'روم تقديم الوسطاء', kind: 'channel', target: 'settings', path: 'Apply.Waset.Room' },
    { key: 'Apply.Waset.Role', label: 'رتبة الوسيط الناتجة عن التقديم', kind: 'role', target: 'settings', path: 'Apply.Waset.Role' },
    { key: 'blacklist.staff', label: 'رتبة بلاك ليست الإدارة', kind: 'role', target: 'settings', path: 'blacklist.staff' },
    { key: 'blacklist.mazad', label: 'رتبة بلاك ليست المزاد', kind: 'role', target: 'settings', path: 'blacklist.mazad' },
    { key: 'blacklist.tickets', label: 'رتبة بلاك ليست التذاكر', kind: 'role', target: 'settings', path: 'blacklist.tickets' },
    { key: 'Orders.montgat.role', label: 'رتبة طلبات المنتجات', kind: 'role', target: 'settings', path: 'Orders.montgat.role' },
    { key: 'Orders.montgat.room', label: 'روم طلبات المنتجات', kind: 'channel', target: 'settings', path: 'Orders.montgat.room' },
    { key: 'Orders.tsamem.role', label: 'رتبة طلبات التصاميم', kind: 'role', target: 'settings', path: 'Orders.tsamem.role' },
    { key: 'Orders.tsamem.room', label: 'روم طلبات التصاميم', kind: 'channel', target: 'settings', path: 'Orders.tsamem.room' },
    { key: 'Orders.devss.role', label: 'رتبة طلبات البرمجيات', kind: 'role', target: 'settings', path: 'Orders.devss.role' },
    { key: 'Orders.devss.room', label: 'روم طلبات البرمجيات', kind: 'channel', target: 'settings', path: 'Orders.devss.room' },
    { key: 'RommsShop', label: 'قائمة غرف البيع', kind: 'channelList', target: 'settings', path: 'RommsShop' },
    { key: 'AutoLine', label: 'قائمة الرومات ذات الخط التلقائي', kind: 'channelList', target: 'settings', path: 'AutoLine' },
    { key: 'SupportTool.allowedCategories', label: 'كاتيجوريات التذاكر التي يعمل فيها مساعد الإدارة', kind: 'categoryList', target: 'settings', path: 'SupportTool.allowedCategories' },
    { key: 'Roles.RolesSellers', label: 'كل رتب البائعين التي تزال عند سحب الرتبة', kind: 'roleList', target: 'roles', path: 'RolesSellers' },
    { key: 'Roles.WarnsRole.Warn25', label: 'رتبة تحذير 25%', kind: 'role', target: 'roles', path: 'WarnsRole.0.Warn25' },
    { key: 'Roles.WarnsRole.warn50', label: 'رتبة تحذير 50%', kind: 'role', target: 'roles', path: 'WarnsRole.0.warn50' },
    { key: 'Roles.WarnsRole.warn100', label: 'رتبة تحذير 100%', kind: 'role', target: 'roles', path: 'WarnsRole.0.warn100' },
    { key: 'Roles.PremiumRoles.DexterS', label: 'رتبة Dexter S المميزة', kind: 'role', target: 'roles', path: 'PremiumRoles.DexterS' },
    { key: 'Roles.PremiumRoles.VipS', label: 'رتبة VIP S المميزة', kind: 'role', target: 'roles', path: 'PremiumRoles.VipS' },
    { key: 'Roles.RoleExtras.TrustedSeller', label: 'رتبة البائع الموثوق', kind: 'role', target: 'roles', path: 'RoleExtras.TrustedSeller' },
    { key: 'Roles.RoleExtras.FreePost', label: 'رتبة المنشور المجاني', kind: 'role', target: 'roles', path: 'RoleExtras.FreePost' },
];

const CONFIG_FIELD_MAP = new Map(CONFIG_FIELDS.map(field => [field.key, field]));

function parseSnowflakeToken(token, kind) {
    const value = String(token || '').trim();
    const match = value.match(/^(?:<@&(\d{15,22})>|<#(\d{15,22})>|<@!?(\d{15,22})>|(\d{15,22}))$/);
    if (!match) return null;
    const id = match[1] || match[2] || match[3] || match[4];
    if (kind.includes('role') && !match[1] && !match[4]) return null;
    if ((kind.includes('channel') || kind.includes('category')) && !match[2] && !match[4]) return null;
    if (kind.includes('user') && !match[3] && !match[4]) return null;
    return id;
}

async function fetchGuildResource(guild, id, kind) {
    if (kind.includes('role')) {
        return guild.roles.cache.get(id) || await guild.roles.fetch(id).catch(() => null);
    }
    if (kind.includes('user')) {
        return guild.members.cache.get(id) || await guild.members.fetch(id).catch(() => null);
    }
    return guild.channels.cache.get(id) || await guild.channels.fetch(id).catch(() => null);
}

async function parseAndValidateValue(guild, field, rawValue) {
    const isList = field.kind.endsWith('List');
    const tokens = isList
        ? String(rawValue).split(/[\s,;]+/).filter(Boolean)
        : [String(rawValue).trim()];
    if (!tokens.length) return { error: 'أدخل ID واحدًا على الأقل.' };

    const ids = [];
    for (const token of tokens) {
        const id = parseSnowflakeToken(token, field.kind);
        if (!id) return { error: `قيمة غير صحيحة: ${token}` };
        const resource = await fetchGuildResource(guild, id, field.kind);
        if (!resource) return { error: `المعرف ${id} غير موجود في هذا السيرفر.` };

        if (field.kind.includes('category') && resource.type !== 'GUILD_CATEGORY') {
            return { error: `المعرف ${id} ليس كاتيجوري.` };
        }
        if (field.kind.includes('channel') && !field.kind.includes('category') &&
            !['GUILD_TEXT', 'GUILD_NEWS'].includes(resource.type)) {
            return { error: `المعرف ${id} ليس رومًا نصيًا.` };
        }
        ids.push(id);
    }

    const uniqueIds = [...new Set(ids)];
    return { value: isList ? uniqueIds : uniqueIds[0] };
}

function assignPath(target, path, value) {
    const segments = path.split('.');
    let current = target;
    for (const segment of segments.slice(0, -1)) {
        if (current[segment] == null) current[segment] = {};
        current = current[segment];
    }
    const key = segments[segments.length - 1];
    if (Array.isArray(current[key]) && Array.isArray(value)) {
        current[key].splice(0, current[key].length, ...value);
    } else {
        current[key] = value;
    }
}

function applyFieldValue(field, value) {
    assignPath(field.target === 'roles' ? Roles : settings, field.path, value);
}

async function loadActiveServerConfig(client) {
    const guildId = await db.get(ACTIVE_GUILD_KEY).catch(() => null);
    if (!guildId || !client.guilds.cache.has(guildId)) return;

    const stored = await db.get(guildConfigKey(guildId)).catch(() => null);
    settings.ServerInfo.serverID = guildId;
    if (stored && typeof stored === 'object') {
        for (const [key, value] of Object.entries(stored)) {
            const field = CONFIG_FIELD_MAP.get(key);
            if (field) applyFieldValue(field, value);
        }
    }

    const savedLine = await db.get(serverLineKey(guildId)).catch(() => null);
    if (typeof savedLine === 'string' && /^https?:\/\//i.test(savedLine)) {
        settings.ServerInfo.line = savedLine;
        serverLineCache.set(guildId, savedLine);
    }
}

async function saveServerConfig(guildId, updates) {
    const key = guildConfigKey(guildId);
    const current = await db.get(key).catch(() => null);
    const merged = current && typeof current === 'object' && !Array.isArray(current)
        ? current
        : {};
    Object.assign(merged, updates);
    await db.set(key, merged);
    await db.set(ACTIVE_GUILD_KEY, guildId);

    settings.ServerInfo.serverID = guildId;
    for (const [fieldKey, value] of Object.entries(updates)) {
        const field = CONFIG_FIELD_MAP.get(fieldKey);
        if (field) applyFieldValue(field, value);
        if (fieldKey === 'RommsShop') {
            await db.set(`ShopSalesRooms_${guildId}`, value);
        }
    }
}

async function saveServerLine(guildId, imageUrl) {
    await db.set(serverLineKey(guildId), imageUrl);
    await db.set(ACTIVE_GUILD_KEY, guildId);
    settings.ServerInfo.serverID = guildId;
    settings.ServerInfo.line = imageUrl;
    serverLineCache.set(guildId, imageUrl);
}

async function getServerLine(guildId) {
    if (serverLineCache.has(guildId)) return serverLineCache.get(guildId);
    const savedLine = await db.get(serverLineKey(guildId)).catch(() => null);
    const line = typeof savedLine === 'string' && /^https?:\/\//i.test(savedLine)
        ? savedLine
        : settings.ServerInfo.line;
    serverLineCache.set(guildId, line);
    return line;
}

module.exports = {
    ACTIVE_GUILD_KEY,
    CONFIG_FIELDS,
    CONFIG_FIELD_MAP,
    parseAndValidateValue,
    loadActiveServerConfig,
    saveServerConfig,
    saveServerLine,
    getServerLine,
};
