const crypto = require('crypto');
const { MessageEmbed } = require('discord.js');
const { client, db, settings } = require('../../index');
const Roles = require('../../config/Roles');
const isGuildOwner = require('../../function/isGuildOwner');

const INVITE_ROOM_KEY = guildId => `WheelInviteRoom_${guildId}`;
const WHEEL_DATA_KEY = guildId => `WheelOfLuck_${guildId}`;
const MIN_ACCOUNT_AGE_MS = 60 * 24 * 60 * 60 * 1000;
const inviteSnapshots = new Map();
const pendingInviteAttributions = new Map();
const guildJoinQueues = new Map();
const activeSpins = new Set();

const NORMAL_PRIZES = [
    { label: '1 مليون كريدت', claim: true },
    { label: '2 مليون كريدت', claim: true },
    { label: 'منشور مميز', claim: true },
    { label: 'إعلان منشن لسيرفرك', claim: true },
    { label: 'روم خاص لمدة 7 أيام', claim: true },
    { label: 'رتبة بيع عشوائية', claim: true },
    { label: '5 مليون كريدت', claim: true },
    { label: '10 مليون كريدت', claim: true },
    { label: 'حظ أوفر', claim: false },
    { label: 'رول مميز', claim: true },
];

const VIP_PRIZES = [
    { label: '3 مليون كريدت', claim: true },
    { label: '6 مليون كريدت', claim: true },
    { label: 'منشور مميز', claim: true },
    { label: 'إعلان خاص لسيرفرك', claim: true },
    { label: 'روم خاص لمدة 7 أيام', claim: true },
    { label: 'رتبة بيع عشوائية', claim: true },
    { label: '10 مليون كريدت', claim: true },
    { label: 'حظ أوفر', claim: false },
    { label: 'رول مميز', claim: true },
    { label: 'إعلان روم خاص', claim: true },
];

function emptyWheelData() {
    return {
        users: {},
        processedMembers: {},
        rewardHistory: [],
        baselineCaptured: false,
    };
}

async function getWheelData(guildId) {
    const stored = await db.get(WHEEL_DATA_KEY(guildId)).catch(() => null);
    const data = stored && typeof stored === 'object' && !Array.isArray(stored)
        ? stored
        : emptyWheelData();
    if (!data.users || typeof data.users !== 'object' || Array.isArray(data.users)) data.users = {};
    if (!data.processedMembers || typeof data.processedMembers !== 'object' || Array.isArray(data.processedMembers)) {
        data.processedMembers = {};
    }
    if (!Array.isArray(data.rewardHistory)) data.rewardHistory = [];
    if (typeof data.baselineCaptured !== 'boolean') data.baselineCaptured = false;
    return data;
}

function snapshotFromInvites(invites) {
    const snapshot = new Map();
    for (const invite of invites.values()) {
        snapshot.set(invite.code, {
            uses: Number(invite.uses) || 0,
            inviterId: invite.inviter?.id || null,
        });
    }
    return snapshot;
}

async function primeInviteSnapshot(guild) {
    try {
        const invites = await guild.invites.fetch();
        inviteSnapshots.set(guild.id, snapshotFromInvites(invites));
        return true;
    } catch (error) {
        console.warn(`[Wheel] Could not read invites for guild ${guild.id}:`, error.message);
        return false;
    }
}

async function identifyInviter(guild) {
    const pending = pendingInviteAttributions.get(guild.id);
    if (pending?.length) {
        const inviterId = pending.shift();
        if (!pending.length) pendingInviteAttributions.delete(guild.id);
        return { inviterId, reason: null };
    }

    const previous = inviteSnapshots.get(guild.id);
    if (!previous) {
        await primeInviteSnapshot(guild);
        return { inviterId: null, reason: 'snapshot_missing' };
    }

    try {
        const currentInvites = await guild.invites.fetch();
        const changed = [];

        for (const invite of currentInvites.values()) {
            const uses = Number(invite.uses) || 0;
            const oldInvite = previous.get(invite.code);
            const oldUses = oldInvite?.uses || 0;
            if (uses > oldUses) {
                changed.push({
                    inviterId: invite.inviter?.id || oldInvite?.inviterId || null,
                    increase: uses - oldUses,
                });
            }
        }

        inviteSnapshots.set(guild.id, snapshotFromInvites(currentInvites));
        if (changed.length !== 1 || !changed[0].inviterId) {
            return { inviterId: null, reason: changed.length > 1 ? 'ambiguous' : 'not_found' };
        }
        const attributionQueue = Array.from(
            { length: Math.min(changed[0].increase, 25) },
            () => changed[0].inviterId
        );
        const inviterId = attributionQueue.shift();
        if (attributionQueue.length) pendingInviteAttributions.set(guild.id, attributionQueue);
        return { inviterId, reason: null };
    } catch (error) {
        console.warn(`[Wheel] Could not identify inviter in guild ${guild.id}:`, error.message);
        return { inviterId: null, reason: 'permission_or_fetch_error' };
    }
}

async function getInviteLogChannel(guild) {
    const channelId = await db.get(INVITE_ROOM_KEY(guild.id)).catch(() => null);
    if (!channelId) return null;
    return guild.channels.cache.get(channelId) ||
        await guild.channels.fetch(channelId).catch(() => null);
}

async function sendInviteLog(guild, content) {
    const channel = await getInviteLogChannel(guild);
    if (!channel?.send) return;
    await channel.send({
        content,
        allowedMentions: { parse: [] },
    }).catch(error => {
        console.warn(`[Wheel] Could not send invite log in guild ${guild.id}:`, error.message);
    });
}

async function seedCurrentMembers(guild, data) {
    if (data.baselineCaptured) return;
    const members = await guild.members.fetch();
    const timestamp = Date.now();
    for (const member of members.values()) {
        data.processedMembers[member.id] = {
            at: timestamp,
            reason: 'present_when_wheel_was_configured',
        };
    }
    data.baselineCaptured = true;
}

function getInviteRoomCommandChannel(message, argument) {
    const mentioned = message.mentions.channels.first();
    if (mentioned) return mentioned;
    const channelId = String(argument || '').replace(/[<#>]/g, '');
    return /^\d{15,22}$/.test(channelId)
        ? message.guild.channels.cache.get(channelId) || null
        : null;
}

function isVipMember(member) {
    const vipRoleIds = [
        Roles.PremiumRoles?.DexterS,
        Roles.PremiumRoles?.VipS,
    ].filter(roleId => /^\d{15,22}$/.test(String(roleId || '')));
    return vipRoleIds.some(roleId => member.roles.cache.has(roleId));
}

function prizeList(prizes) {
    return prizes.map(prize => `⭐ ${prize.label}`).join('\n');
}

async function handleInviteRoomCommand(message) {
    const args = message.content.trim().split(/\s+/);
    if (args.length !== 2) {
        return message.reply('الاستخدام: `$invite-room #روم` — يحدده مالك السيرفر مرة واحدة.');
    }
    if (!await isGuildOwner(message.guild, message.author.id)) {
        return message.reply('إعداد روم الدعوات متاح لمالك السيرفر فقط.');
    }

    const channel = getInviteRoomCommandChannel(message, args[1]);
    if (!channel || !['GUILD_TEXT', 'GUILD_NEWS'].includes(channel.type)) {
        return message.reply('منشن رومًا نصيًا من هذا السيرفر، مثل: `$invite-room #الانفايتات`.');
    }

    const botPermissions = channel.permissionsFor(client.user);
    if (!botPermissions?.has(['VIEW_CHANNEL', 'SEND_MESSAGES'])) {
        return message.reply('البوت يحتاج صلاحية View Channel وSend Messages في الروم المحدد.');
    }

    try {
        const invites = await message.guild.invites.fetch();
        const wheelData = await getWheelData(message.guild.id);
        await seedCurrentMembers(message.guild, wheelData);
        inviteSnapshots.set(message.guild.id, snapshotFromInvites(invites));
        await db.set(WHEEL_DATA_KEY(message.guild.id), wheelData);
        await db.set(INVITE_ROOM_KEY(message.guild.id), channel.id);
        return message.reply(
            `تم تحديد روم الدعوات: ${channel}.\n` +
            'كل عضو جديد مستوفٍ للشروط يمنح داعيه نقطة واحدة: عمر الحساب 60 يومًا على الأقل، ورابط الدعوة يعود للداعي.'
        );
    } catch (error) {
        console.error('[Wheel] Could not configure invite room:', error);
        return message.reply(
            'تعذر تفعيل تتبع الدعوات. يحتاج البوت صلاحية **Manage Server** وميزة **Server Members Intent** مفعّلة في Developer Portal.'
        );
    }
}

async function handleShowPrizes(message) {
    const embed = new MessageEmbed()
        .setColor('#5865F2')
        .setTitle('🎡 جوائز عجلة الحظ')
        .setDescription(
            'استخدم `$spin` لصرف نقطة واحدة ولف العجلة. ' +
            'تُسجّل الجوائز التي تحتاج تسليمًا لتتابعها الإدارة.'
        )
        .addField('جوائز العجلة العادية', prizeList(NORMAL_PRIZES))
        .addField('جوائز عجلة VIP', prizeList(VIP_PRIZES))
        .addField(
            'كيف تحصل على نقطة؟',
            'نقطة واحدة لكل عضو جديد يُدعى برابط الداعي، إذا كان عمر حسابه 60 يومًا على الأقل ولم يسبق احتسابه. ' +
            'تُفتح عجلة VIP لحاملي الرتب المحددة في `Roles.PremiumRoles.DexterS` أو `Roles.PremiumRoles.VipS`.'
        )
        .setFooter({ text: 'الجوائز الفعلية تُسلّم عن طريق إدارة السيرفر.' });
    return message.reply({ embeds: [embed] });
}

async function handleSpin(message) {
    const lockKey = `${message.guild.id}:${message.author.id}`;
    if (activeSpins.has(lockKey)) {
        return message.reply('لفتك السابقة ما زالت قيد التنفيذ.');
    }
    activeSpins.add(lockKey);

    try {
        const wheelData = await getWheelData(message.guild.id);
        const userData = wheelData.users[message.author.id] || { points: 0, validInvites: 0 };
        userData.points = Math.max(0, Number(userData.points) || 0);
        userData.validInvites = Math.max(0, Number(userData.validInvites) || 0);

        if (userData.points < 1) {
            return message.reply(
                `ما عندك نقاط كافية للّف. نقاطك: **${userData.points}**.\n` +
                'تحصل على نقطة عن كل عضو جديد مستوفٍ للشروط عبر رابط دعوتك.'
            );
        }

        const vip = isVipMember(message.member);
        const prizes = vip ? VIP_PRIZES : NORMAL_PRIZES;
        const prize = prizes[crypto.randomInt(prizes.length)];
        const spinner = await message.reply(`🎡 ${vip ? 'عجلة VIP' : 'عجلة الحظ'} تدور...`);

        userData.points -= 1;
        wheelData.users[message.author.id] = userData;
        const reward = {
            userId: message.author.id,
            prize: prize.label,
            wheel: vip ? 'vip' : 'normal',
            status: prize.claim ? 'awaiting_admin' : 'completed',
            at: Date.now(),
        };
        wheelData.rewardHistory.push(reward);
        if (wheelData.rewardHistory.length > 1000) {
            wheelData.rewardHistory.splice(0, wheelData.rewardHistory.length - 1000);
        }
        await db.set(WHEEL_DATA_KEY(message.guild.id), wheelData);

        const embed = new MessageEmbed()
            .setColor(vip ? '#7B61FF' : '#08B9EF')
            .setTitle(vip ? '🎡 نتيجة عجلة VIP' : '🎡 نتيجة عجلة الحظ')
            .setDescription(
                `${message.author} حصل على: **${prize.label}**\n` +
                `نقاطك المتبقية: **${userData.points}**` +
                (prize.claim ? '\n\nتم تسجيل الجائزة؛ تواصل مع الإدارة لاستلامها.' : '')
            );
        await new Promise(resolve => setTimeout(resolve, 1200));
        await spinner.edit({ content: '', embeds: [embed] });
        await sendInviteLog(
            message.guild,
            `🎡 ${message.author} لف ${vip ? 'عجلة VIP' : 'العجلة العادية'} وفاز بـ **${prize.label}**.`
        );
    } catch (error) {
        console.error('[Wheel] Spin failed:', error);
        return message.reply('تعذر إكمال اللفة أو حفظ نتيجتها. حاول مرة أخرى أو أخبر إدارة السيرفر.');
    } finally {
        activeSpins.delete(lockKey);
    }
}

async function processMemberJoin(member) {
    if (!member.guild || !member.user) return;
    const inviteRoomId = await db.get(INVITE_ROOM_KEY(member.guild.id)).catch(() => null);
    if (!inviteRoomId) return;
    const inviterResult = await identifyInviter(member.guild);
    if (member.user.bot) return;

    const wheelData = await getWheelData(member.guild.id);
    if (wheelData.processedMembers[member.id]) {
        await sendInviteLog(
            member.guild,
            `دخل ${member} مجددًا، ولم تُحسب الدعوة لأنه سبق تسجيل دخوله.`
        );
        return;
    }

    const accountCreatedAt = member.user.createdTimestamp ||
        member.user.createdAt?.getTime?.() ||
        0;
    const accountAge = Date.now() - accountCreatedAt;
    if (accountAge < MIN_ACCOUNT_AGE_MS) {
        wheelData.processedMembers[member.id] = { at: Date.now(), reason: 'account_under_60_days' };
        await db.set(WHEEL_DATA_KEY(member.guild.id), wheelData);
        await sendInviteLog(
            member.guild,
            `دخل ${member}، ولم تُحسب الدعوة لأن عمر حسابه أقل من 60 يومًا.`
        );
        return;
    }

    const inviterId = inviterResult.inviterId;
    if (!inviterId || inviterId === member.id) {
        wheelData.processedMembers[member.id] = { at: Date.now(), reason: inviterResult.reason || 'unknown_inviter' };
        await db.set(WHEEL_DATA_KEY(member.guild.id), wheelData);
        await sendInviteLog(member.guild, `دخل ${member} وما قدرت أحدد مين دعاه، فلم تُحتسب نقطة.`);
        return;
    }

    wheelData.processedMembers[member.id] = {
        at: Date.now(),
        inviterId,
        reason: 'valid_invite',
    };
    const inviterData = wheelData.users[inviterId] || { points: 0, validInvites: 0 };
    inviterData.points = (Number(inviterData.points) || 0) + 1;
    inviterData.validInvites = (Number(inviterData.validInvites) || 0) + 1;
    wheelData.users[inviterId] = inviterData;
    await db.set(WHEEL_DATA_KEY(member.guild.id), wheelData);
    await sendInviteLog(
        member.guild,
        `دخل ${member} بدعوة <@${inviterId}> ✅ وحصل على نقطة في عجلة الحظ. نقاطه الآن: **${inviterData.points}**.`
    );
}

function queueMemberJoin(member) {
    const guildId = member.guild.id;
    const previous = guildJoinQueues.get(guildId) || Promise.resolve();
    const current = previous
        .then(() => processMemberJoin(member))
        .catch(error => console.error(`[Wheel] Join tracking failed in guild ${guildId}:`, error));
    guildJoinQueues.set(guildId, current);
    current.finally(() => {
        if (guildJoinQueues.get(guildId) === current) guildJoinQueues.delete(guildId);
    });
    return current;
}

client.once('ready', async () => {
    for (const guild of client.guilds.cache.values()) {
        await primeInviteSnapshot(guild);
    }
});

client.on('guildCreate', guild => {
    primeInviteSnapshot(guild).catch(error => {
        console.warn(`[Wheel] Could not initialize invite tracking for guild ${guild.id}:`, error.message);
    });
});

client.on('inviteCreate', invite => {
    if (!invite.guild) return;
    const snapshot = inviteSnapshots.get(invite.guild.id) || new Map();
    snapshot.set(invite.code, {
        uses: Number(invite.uses) || 0,
        inviterId: invite.inviter?.id || null,
    });
    inviteSnapshots.set(invite.guild.id, snapshot);
});

client.on('inviteDelete', invite => {
    if (invite.guild) inviteSnapshots.get(invite.guild.id)?.delete(invite.code);
});

client.on('guildMemberAdd', member => {
    queueMemberJoin(member);
});

async function handleWheelMessage(message) {
    if (message.author.bot || !message.guild || !message.member) return;
    const content = message.content.trim();
    const inviteRoomCommand = `${settings.prefix}invite-room`;

    if (content === `${settings.prefix}show-prize`) {
        await handleShowPrizes(message);
        return true;
    }
    if (content === `${settings.prefix}spin`) {
        await handleSpin(message);
        return true;
    }
    if (content === inviteRoomCommand || content.startsWith(`${inviteRoomCommand} `)) {
        await handleInviteRoomCommand(message);
        return true;
    }
    return false;
}

module.exports = {
    NORMAL_PRIZES,
    VIP_PRIZES,
    handleWheelMessage,
    identifyInviter,
    processMemberJoin,
};
