const fs = require('fs');
const path = require('path');
const { MessageEmbed } = require('discord.js');
const ms = require('ms');
const { client, settings } = require('../../index');
const { handleWheelMessage } = require('./wheelOfLuck');
const { getOrCreateClaim, markClaimDmSent } = require('../../function/giveawayClaims');
const { ensureApplicationEmoji, emojiMarkup } = require('../../function/emojiManager');

const PREFIXES = new Set(['$', '#']);
const GIVEAWAY_BURST_NAME = 'giveaway_burst';
const GIVEAWAY_CLOCK_NAME = 'giveaway_clock';
const GIVEAWAY_BURST_FILE = path.join(__dirname, '../../assets/giveaway_burst.png');
const GIVEAWAY_CLOCK_FILE = path.join(__dirname, '../../assets/giveaway_clock.png');
const GIVEAWAY_REACTION = '🎉';
const GIVEAWAYS_FILE = path.join(process.cwd(), 'database', 'Giveaways.json');
const MAX_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_WINNERS = 20;
const TIMER_SLICE_MS = 6 * 60 * 60 * 1000;

function readGiveaways() {
    try {
        const records = JSON.parse(fs.readFileSync(GIVEAWAYS_FILE, 'utf8'));
        return Array.isArray(records) ? records : [];
    } catch (error) {
        if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) {
            console.error('[giveaway] Could not read saved giveaways:', error.message);
        }
        return [];
    }
}

const activeGiveaways = new Map(
    readGiveaways()
        .filter(record => record && record.messageId && record.endAt)
        .map(record => [record.messageId, record])
);
const timers = new Map();
const endingGiveaways = new Set();

function saveGiveaways() {
    fs.mkdirSync(path.dirname(GIVEAWAYS_FILE), { recursive: true });
    const temporaryFile = `${GIVEAWAYS_FILE}.tmp`;
    fs.writeFileSync(
        temporaryFile,
        JSON.stringify([...activeGiveaways.values()], null, 2),
        'utf8'
    );
    fs.renameSync(temporaryFile, GIVEAWAYS_FILE);
}

async function getOrCreateEmoji(botClient, name, assetPath) {
    return ensureApplicationEmoji(botClient, name, fs.readFileSync(assetPath));
}

async function ensureGiveawayEmojis(guild) {
    const burst = await getOrCreateEmoji(guild.client, GIVEAWAY_BURST_NAME, GIVEAWAY_BURST_FILE);
    const clock = await getOrCreateEmoji(guild.client, GIVEAWAY_CLOCK_NAME, GIVEAWAY_CLOCK_FILE);
    return { burst, clock };
}

function makeGiveawayEmbed(giveaway, guild, emojis, ended = false) {
    const burst = emojiMarkup(emojis.burst) || GIVEAWAY_REACTION;
    const clock = emojiMarkup(emojis.clock) || '⏰';
    const description = [
        `**الجائزة:** ${giveaway.prize} ${burst}`,
        `**ينتهي في:** ${clock} <t:${Math.floor(giveaway.endAt / 1000)}:R>`,
        `**المضيف:** <@${giveaway.hostId}> ${burst}`,
        `**عدد الفائزين:** ${giveaway.winnerCount} ${burst}`,
        '',
        ended
            ? '**انتهى الجيفاوي.**'
            : `تفاعل بـ ${burst} للمشاركة!`,
    ].join('\n');

    return new MessageEmbed()
        .setColor('#08b9ef')
        .setTitle(`${burst} GIVEAWAY ${burst}`)
        .setDescription(description)
        .setFooter(guild.name, guild.iconURL({ dynamic: true }) || undefined)
        .setTimestamp(new Date(giveaway.endAt));
}

function scheduleGiveaway(giveaway) {
    const oldTimer = timers.get(giveaway.messageId);
    if (oldTimer) clearTimeout(oldTimer);

    const remaining = giveaway.endAt - Date.now();
    const delay = remaining <= 0 ? 1000 : Math.min(remaining, TIMER_SLICE_MS);
    const timer = setTimeout(() => {
        if (Date.now() < giveaway.endAt) {
            scheduleGiveaway(giveaway);
            return;
        }
        finishGiveaway(giveaway.messageId).catch(error => {
            console.error('[giveaway] Could not finish giveaway:', error);
        });
    }, delay);

    timers.set(giveaway.messageId, timer);
}

function chooseWinners(userIds, winnerCount) {
    const shuffled = [...new Set(userIds)];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
    }
    return shuffled.slice(0, winnerCount);
}

async function fetchEligibleUserIds(reaction) {
    const userIds = new Set();
    let after;

    while (true) {
        const page = await reaction.users.fetch({
            limit: 100,
            ...(after ? { after } : {}),
        });

        for (const user of page.values()) {
            if (!user.bot) userIds.add(user.id);
        }

        if (page.size < 100) break;
        const lastUser = page.last();
        if (!lastUser || lastUser.id === after) break;
        after = lastUser.id;
    }

    return [...userIds];
}

async function finishGiveaway(messageId) {
    const giveaway = activeGiveaways.get(messageId);
    if (!giveaway || endingGiveaways.has(messageId)) return;

    endingGiveaways.add(messageId);
    try {
        const channel = await client.channels.fetch(giveaway.channelId);
        const message = await channel.messages.fetch(giveaway.messageId);
        const reaction = message.reactions.cache.find(
            item => giveaway.emojiId
                ? item.emoji.id === giveaway.emojiId
                : item.emoji.name === (giveaway.emojiName || GIVEAWAY_REACTION)
        );

        if (!giveaway.winnerIds) {
            const participants = reaction ? await fetchEligibleUserIds(reaction) : [];
            giveaway.winnerIds = chooseWinners(participants, giveaway.winnerCount);
            saveGiveaways();
        }

        const emojis = await ensureGiveawayEmojis(message.guild);
        if (giveaway.winnerIds.length) {
            for (const userId of giveaway.winnerIds) {
                getOrCreateClaim(giveaway, userId);
            }
            saveGiveaways();
        }
        await message.edit({
            embeds: [makeGiveawayEmbed(giveaway, message.guild, emojis, true)],
            allowedMentions: { parse: [] },
        });

        if (giveaway.winnerIds.length) {
            const mentions = giveaway.winnerIds.map(id => `<@${id}>`).join('، ');
            await channel.send({
                content: `مبروك ${mentions}! فزتم بجائزة **${giveaway.prize}** ${emojis.burst}\nسيصلكم رمز استلام الجائزة في الخاص؛ إذا تعذر استقبال الرسائل، افتحوا تكتًا مع الإدارة.`,
                allowedMentions: { users: giveaway.winnerIds },
            });
            for (const userId of giveaway.winnerIds) {
                const code = giveaway.claimCodes?.[userId];
                if (!code) continue;
                const user = await client.users.fetch(userId).catch(() => null);
                if (!user) {
                    await channel.send({
                        content: `<@${userId}> تعذر إرسال رمز جائزتك في الخاص. افتح تكتًا مع الإدارة واذكر تعذر استقبال الرسائل الخاصة.`,
                        allowedMentions: { users: [userId] },
                    }).catch(() => {});
                    continue;
                }
                try {
                    await user.send({
                        embeds: [
                            new MessageEmbed()
                                .setColor('#08B9EF')
                                .setTitle('مبروك، فزت بجائزة! 🎉')
                                .setDescription(
                                    `وصلتك جائزة **${giveaway.prize}**.\n\n` +
                                    'افتح تكتًا لأحد أعضاء الإدارة وأرسل لهم الكود التالي حتى يتم تسليم جائزتك:\n' +
                                    `\`${code}\``
                                )
                                .setFooter(`الجيفاوي: ${giveaway.messageId}`)
                                .setTimestamp(),
                        ],
                        allowedMentions: { parse: [] },
                    });
                    markClaimDmSent(code);
                } catch (error) {
                    console.warn(`[giveaway] تعذر إرسال رمز الجائزة إلى ${userId}:`, error.message);
                    await channel.send({
                        content: `<@${userId}> تعذر إرسال رمز جائزتك في الخاص. افتح تكتًا مع الإدارة واذكر تعذر استقبال الرسائل الخاصة.`,
                        allowedMentions: { users: [userId] },
                    }).catch(() => {});
                }
            }
        } else {
            await channel.send('انتهى الجيفاوي ولم يشارك أحد.');
        }

        activeGiveaways.delete(messageId);
        timers.delete(messageId);
        saveGiveaways();
    } catch (error) {
        console.error(`[giveaway] Finish failed for ${messageId}:`, error.message);
        if (error.code === 10003 || error.code === 10008) {
            activeGiveaways.delete(messageId);
            timers.delete(messageId);
            saveGiveaways();
            return;
        }
        giveaway.endAt = Math.max(giveaway.endAt, Date.now() + 60 * 1000);
        saveGiveaways();
        scheduleGiveaway(giveaway);
    } finally {
        endingGiveaways.delete(messageId);
    }
}

async function restoreGiveaways() {
    for (const giveaway of activeGiveaways.values()) {
        try {
            const channel = await client.channels.fetch(giveaway.channelId);
            await channel.messages.fetch(giveaway.messageId);
            if (giveaway.endAt <= Date.now()) {
                await finishGiveaway(giveaway.messageId);
            } else {
                scheduleGiveaway(giveaway);
            }
        } catch (error) {
            console.error(`[giveaway] Could not restore ${giveaway.messageId}:`, error.message);
            if (error.code === 10003 || error.code === 10008) {
                activeGiveaways.delete(giveaway.messageId);
                saveGiveaways();
            } else {
                scheduleGiveaway(giveaway);
            }
        }
    }
}

client.once('ready', restoreGiveaways);

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild || !message.member) return;
    if (await handleWheelMessage(message)) return;

    const match = message.content.match(/^([#$])gstart(?:\s+|$)/i);
    if (!match || !PREFIXES.has(match[1])) return;

    const args = message.content.slice(match[0].length).trim().split(/\s+/);
    const duration = ms(args[0] || '');
    const winnerCount = Number(args[1]);
    const prize = args.slice(2).join(' ').trim();

    if (
        !duration ||
        duration < 10 * 1000 ||
        duration > MAX_DURATION_MS ||
        !Number.isInteger(winnerCount) ||
        winnerCount < 1 ||
        winnerCount > MAX_WINNERS ||
        !prize ||
        prize.length > 200
    ) {
        return message.reply(
            `الاستخدام: \`${match[1]}gstart 6d 1 5,000,000 كريدت\`\n` +
            'المدة من 10 ثوانٍ إلى 30 يومًا، وعدد الفائزين من 1 إلى 20.'
        );
    }

    const isOwner = Array.isArray(settings.Owners) && settings.Owners.includes(message.author.id);
    if (!isOwner && !message.member.permissions.has('MANAGE_GUILD')) {
        return message.reply('هذا الأمر متاح للإدارة فقط.');
    }

    let emojis;
    try {
        emojis = await ensureGiveawayEmojis(message.guild);
    } catch (error) {
        console.error('[giveaway] Emoji setup failed:', error.message);
        return message.reply(
            'ما قدرت أجهز إيموجيات الجيفاوي في تطبيق البوت. تحقق من ظهور سبب الخطأ في سجل البوت.'
        );
    }

    const giveaway = {
        guildId: message.guild.id,
        channelId: message.channel.id,
        hostId: message.author.id,
        prize,
        winnerCount,
        endAt: Date.now() + duration,
        emojiId: null,
        emojiName: GIVEAWAY_REACTION,
    };

    try {
        const giveawayMessage = await message.channel.send({
            embeds: [makeGiveawayEmbed(giveaway, message.guild, emojis)],
            allowedMentions: { users: [message.author.id] },
        });
        giveaway.messageId = giveawayMessage.id;
        await giveawayMessage.react(GIVEAWAY_REACTION);
        activeGiveaways.set(giveaway.messageId, giveaway);
        saveGiveaways();
        scheduleGiveaway(giveaway);
    } catch (error) {
        console.error('[giveaway] Could not start giveaway:', error.message);
        return message.reply(
            'تعذر بدء الجيفاوي. تأكد أن للبوت صلاحية إرسال الرسائل والإيمبدات وإضافة التفاعلات.'
        );
    }
});
