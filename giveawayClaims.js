const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const CLAIMS_FILE = path.join(__dirname, '../database/GiveawayClaims.json');

function readClaims() {
    if (!fs.existsSync(CLAIMS_FILE)) return {};
    const claims = JSON.parse(fs.readFileSync(CLAIMS_FILE, 'utf8'));
    return claims && typeof claims === 'object' && !Array.isArray(claims) ? claims : {};
}

function writeClaims(claims) {
    fs.mkdirSync(path.dirname(CLAIMS_FILE), { recursive: true });
    const temporaryFile = `${CLAIMS_FILE}.tmp`;
    fs.writeFileSync(temporaryFile, JSON.stringify(claims, null, 2), 'utf8');
    fs.renameSync(temporaryFile, CLAIMS_FILE);
}

function generateCode(claims) {
    let code;
    do {
        code = crypto.randomBytes(4).toString('hex').toUpperCase();
    } while (claims[code]);
    return code;
}

function getOrCreateClaim(giveaway, userId) {
    const claims = readClaims();
    const storedCode = giveaway.claimCodes && giveaway.claimCodes[userId];
    let claim = storedCode ? claims[storedCode] : null;

    if (!claim) {
        claim = Object.values(claims).find(record =>
            record &&
            record.giveawayMessageId === giveaway.messageId &&
            record.userId === userId
        );
    }

    if (!claim) {
        const code = generateCode(claims);
        claim = {
            code,
            guildId: giveaway.guildId,
            userId,
            prize: giveaway.prize,
            giveawayMessageId: giveaway.messageId,
            status: 'issued',
            createdAt: Date.now(),
        };
        claims[code] = claim;
        writeClaims(claims);
    }

    if (!giveaway.claimCodes || typeof giveaway.claimCodes !== 'object') {
        giveaway.claimCodes = {};
    }
    giveaway.claimCodes[userId] = claim.code;
    return claim;
}

function getClaim(code) {
    if (!code) return null;
    return readClaims()[String(code).trim().toUpperCase()] || null;
}

function markClaimDmSent(code) {
    const claims = readClaims();
    const normalizedCode = String(code || '').trim().toUpperCase();
    const claim = claims[normalizedCode];
    if (!claim) return false;
    claim.dmSentAt = Date.now();
    writeClaims(claims);
    return true;
}

function redeemClaim(code, { guildId, userId, orderId, adminId }) {
    const claims = readClaims();
    const normalizedCode = String(code || '').trim().toUpperCase();
    const claim = claims[normalizedCode];

    if (!claim) return { ok: false, reason: 'not_found' };
    if (claim.status !== 'issued') return { ok: false, reason: 'already_used' };
    if (claim.guildId !== guildId || claim.userId !== userId) {
        return { ok: false, reason: 'wrong_user_or_server' };
    }
    if (!/(روم|إعلان|اعلان)/i.test(claim.prize || '')) {
        return { ok: false, reason: 'not_an_ad_reward' };
    }

    claim.status = 'redeemed';
    claim.redeemedAt = Date.now();
    claim.redeemedBy = adminId;
    claim.freeAdOrderId = orderId;
    writeClaims(claims);
    return { ok: true, claim };
}

module.exports = {
    getOrCreateClaim,
    getClaim,
    markClaimDmSent,
    redeemClaim,
};
