async function isGuildOwner(guild, userId) {
    if (!guild || !userId) return false;

    const ownerId = guild.ownerId || guild.ownerID;
    if (ownerId) return ownerId === userId;

    if (typeof guild.fetchOwner === 'function') {
        const owner = await guild.fetchOwner().catch(() => null);
        return owner?.id === userId || owner?.user?.id === userId;
    }

    return false;
}

module.exports = isGuildOwner;
