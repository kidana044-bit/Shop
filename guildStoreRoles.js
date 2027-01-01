const { db, settings } = require('../index');
const Roles = require('../config/Roles');

const STORE_ROLES_KEY = guildId => `ShopRolePrices_${guildId}`;
const STORE_ROLE_TIERS = Roles.Roles.map(role => ({
    price: Number(role.price),
}));

async function getStoreRoles(guildId) {
    const savedRoles = await db.get(STORE_ROLES_KEY(guildId)).catch(() => null);
    if (Array.isArray(savedRoles)) {
        return savedRoles
            .filter(role => role && /^\d{15,22}$/.test(String(role.roleID)) && Number.isFinite(Number(role.price)))
            .map(role => ({ roleID: String(role.roleID), price: Number(role.price) }));
    }

    // Preserve the existing IDs for the server this bot was originally configured for.
    if (guildId === settings.ServerInfo.serverID) {
        return Roles.Roles.map(role => ({ roleID: String(role.roleID), price: Number(role.price) }));
    }
    return [];
}

function parseRoleId(value) {
    const input = String(value || '').trim();
    const mentionMatch = input.match(/^<@&(\d{15,22})>$/);
    if (mentionMatch) return mentionMatch[1];
    if (/^\d{15,22}$/.test(input)) return input;
    return null;
}

module.exports = {
    STORE_ROLES_KEY,
    STORE_ROLE_TIERS,
    getStoreRoles,
    parseRoleId,
};
