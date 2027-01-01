const { MessageActionRow, MessageSelectMenu, Modal, MessageEmbed, MessageButton, Permissions, TextInputComponent } = require('discord.js');
const { client, db, dbTickets, settings } = require('../../index');
const fs = require('fs');
const path = require('path');

const ADS_DATA_FILE = path.join(__dirname, '../../data/adsData.json');
function ensureDataFile() {
    const dir = path.dirname(ADS_DATA_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(ADS_DATA_FILE)) fs.writeFileSync(ADS_DATA_FILE, JSON.stringify({ ads: [], rooms: [], sessions: {} }, null, 2));
}

function loadAdsData() {
    ensureDataFile();
    return JSON.parse(fs.readFileSync(ADS_DATA_FILE, 'utf8'));
}

function saveAdsData(data) {
    ensureDataFile();
    fs.writeFileSync(ADS_DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function saveAdRecord(record) {
    const data = loadAdsData();
    data.ads.push(record);
    saveAdsData(data);
}

function saveRoomRecord(record) {
    const data = loadAdsData();
    data.rooms.push(record);
    saveAdsData(data);
}

function removeRoomRecord(channelId) {
    const data = loadAdsData();
    data.rooms = data.rooms.filter(r => r.channelId !== channelId);
    saveAdsData(data);
}

function saveSessionToFile(userId, sessionData) {
    const data = loadAdsData();
    if (!data.sessions) data.sessions = {};
    data.sessions[userId] = sessionData;
    saveAdsData(data);
}
function removeSessionFromFile(userId) {
    const data = loadAdsData();
    if (!data.sessions) data.sessions = {};
    delete data.sessions[userId];
    saveAdsData(data);
}

function markAdWritten(userId) {
    const data = loadAdsData();
    if (!data.adWritten) data.adWritten = {};
    data.adWritten[userId] = true;
    saveAdsData(data);
}

function clearAdWritten(userId) {
    const data = loadAdsData();
    if (!data.adWritten) data.adWritten = {};
    delete data.adWritten[userId];
    saveAdsData(data);
}

function hasWrittenAd(userId) {
    const data = loadAdsData();
    return !!(data.adWritten && data.adWritten[userId]);
}

function cleanAdContent(text) {
    if (!text) return '';
    return text
        .replace(/<@!?[0-9]+>/g, '')
        .replace(/<@&[0-9]+>/g, '')
        .replace(/<a?:[a-zA-Z0-9_]+:[0-9]+>/g, '')
        .trim();
}

function parseGiveawayAmount(str) {
    if (!str) return 0;
    str = str.trim().toLowerCase();
    if (str.endsWith('m')) return parseFloat(str) * 1000000;
    if (str.endsWith('k')) return parseFloat(str) * 1000;
    return parseFloat(str) || 0;
}

const ROOM_TYPES = {
    private: { label: 'روم خاص', price: 1544400, emoji: '', value: 'private', position: 'inside_category' },
    first_cat: { label: 'أول الكاتيقوري', price: 5791500, emoji: '', value: 'first_cat', position: 'first_in_category' },
    outside_cat: { label: 'خارج الكاتيقوري', price: 11586300, emoji: '<:internet_1361018549199442112:1507520660895830056>', value: 'outside_cat', position: 'outside_category' }
};

const DURATION_OPTIONS = [    { label: 'يوم واحد', value: '1', days: 1, price: 289575 },
    { label: 'يومان', value: '2', days: 2, price: 579150 },
    { label: 'ثلاثة أيام', value: '3', days: 3, price: 868725 },
    { label: 'خمسة أيام', value: '5', days: 5, price: 1447875 },
    { label: 'أسبوع كامل', value: '7', days: 7, price: 2027025 },
    { label: 'أسبوعان', value: '14', days: 14, price: 4054050 },
    { label: 'شهر كامل', value: '30', days: 30, price: 8687250 }
];

const MENTION_TYPES = {
    everyone: { label: 'منشن ايفري (@everyone)', value: 'everyone', price: 482625, emoji: '<:emoji_21:1503404165596975257>' },
    here: { label: 'منشن هير (@here)', value: 'here', price: 289575, emoji: '<:emoji_57:1503404346929582162>' },
    none: { label: 'بدون منشن', value: 'none', price: 0, emoji: '' }
};

const EXTRA_MENTION_TYPES = {
    everyone: { label: 'منشن ايفري (@everyone)', value: 'everyone', pricePerMention: 482625, emoji: '<:emoji_21:1503404165596975257>' },
    here: { label: 'منشن هير (@here)', value: 'here', pricePerMention: 289575, emoji: '<:emoji_57:1503404346929582162>' }
};

const GREET_PRICE_PER_DAY = 2640000;
const MAX_GREET_DAYS = 14;
const MAX_EXTRA_MENTIONS = 7;
const MAX_WINNERS = 15;

const pendingAds = new Map();
const pendingRadSessions = new Map();

function getOrCreateSession(userId) {
    if (!pendingAds.has(userId)) pendingAds.set(userId, {});
    return pendingAds.get(userId);
}

function updateSession(userId, data) {
    const sess = getOrCreateSession(userId);
    Object.assign(sess, data);
    pendingAds.set(userId, sess);
    saveSessionToFile(userId, pendingAds.get(userId));
}

function getSession(userId) {
    if (pendingAds.has(userId)) return pendingAds.get(userId);
    const data = loadAdsData();
    if (data.sessions && data.sessions[userId]) {
        pendingAds.set(userId, data.sessions[userId]);
        return data.sessions[userId];
    }
    return {};
}
function calcTotal(session) {
    let total = 0;
    const roomTypeObj = ROOM_TYPES[session.roomType];
    if (roomTypeObj) total += roomTypeObj.price;
    const durationObj = DURATION_OPTIONS.find(d => d.value === session.duration);
    if (durationObj) total += durationObj.price;
    const mentionObj = MENTION_TYPES[session.mentionType];
    if (mentionObj) total += mentionObj.price;
    if (session.hasGiveaway && session.giveawayAmount) {
        total += parseGiveawayAmount(session.giveawayAmount);
    }
    if (session.greetDays && session.greetDays > 0) {
        total += session.greetDays * GREET_PRICE_PER_DAY;
    }
    if (session.extraMentionCount && session.extraMentionCount > 0 && session.extraMentionType) {
        const extType = EXTRA_MENTION_TYPES[session.extraMentionType];
        if (extType) total += session.extraMentionCount * extType.pricePerMention;
    }
    return total;
}

function calcTax(price) {
    return Math.floor(price * (20 / 19) + 1);
}

function buildSummaryEmbed(session, guild) {
    const roomTypeObj = ROOM_TYPES[session.roomType];
    const durationObj = DURATION_OPTIONS.find(d => d.value === session.duration);
    const mentionObj = MENTION_TYPES[session.mentionType];
    const total = calcTotal(session);
    const tax = calcTax(total);

    let desc = `━━━━━━━━━━━━━━━━━━━━━━\n`;
    desc += ` **تفاصيل الحزمة المميّزة**\n`;
    desc += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
    desc += ` **نوع الروم:** ${roomTypeObj ? roomTypeObj.label : '—'}\n`;
    desc += `   ┗  ${roomTypeObj ? roomTypeObj.price.toLocaleString() : 0} كريدت\n\n`;
    desc += ` **مدة الإعلان:** ${durationObj ? durationObj.label : '—'}\n`;
    desc += `   ┗  ${durationObj ? durationObj.price.toLocaleString() : 0} كريدت\n\n`;
    desc += ` **المنشن الأساسي:** ${mentionObj ? mentionObj.label : '—'}\n`;
    desc += `   ┗  ${mentionObj && mentionObj.price > 0 ? `${mentionObj.price.toLocaleString()} كريدت` : 'مجاني'}\n\n`;

    if (session.extraMentionCount && session.extraMentionCount > 0 && session.extraMentionType) {
        const extType = EXTRA_MENTION_TYPES[session.extraMentionType];
        const extTotal = session.extraMentionCount * (extType ? extType.pricePerMention : 0);
        desc += ` **منشنات إضافية:** ${extType ? extType.label : ''} × ${session.extraMentionCount} منشن\n`;
        desc += `   ┗  ${extTotal.toLocaleString()} كريدت (كل يومين)\n\n`;
    }

    if (session.hasGiveaway && session.giveawayAmount) {        const gAmount = parseGiveawayAmount(session.giveawayAmount);
        desc += ` **قيفاواي:** جائزة بقيمة ${session.giveawayAmount} — ${session.giveawayWinners || 1} فائز/فائزين\n`;
        desc += `   ┗  ${gAmount.toLocaleString()} كريدت *(غير مشمول بالخصم)*\n\n`;
    }

    if (session.greetDays && session.greetDays > 0) {
        const greetTotal = session.greetDays * GREET_PRICE_PER_DAY;
        desc += ` **خاصية Greet:** ${session.greetDays} يوم\n`;
        desc += `   ┗  ${greetTotal.toLocaleString()} كريدت\n\n`;
    }

    desc += ` **موعد النشر:** ${session.scheduledTime ? session.scheduledTime : 'فوري بعد الموافقة'}\n\n`;
    desc += `━━━━━━━━━━━━━━━━━━━━━━\n`;
    desc += ` **المجموع الكلي:** ${total.toLocaleString()} كريدت\n`;
    desc += ` **المبلغ المستحق (شامل الضريبة):** **${tax.toLocaleString()} كريدت**\n`;
    desc += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
    desc += ` **لإتمام عملية الشراء، انسخ الأمر التالي وأرسله:**\n\`\`\`#credit ${settings.BankID} ${tax}\`\`\``;

    return new MessageEmbed()
        .setTitle(' ملخّص طلبك — خدمة VIP')
        .setColor(settings.لون_الامبيد)
        .setDescription(desc)
        .setFooter(guild.name, guild.iconURL({ dynamic: true }))
        .setTimestamp();
}

function buildAdminPendingEmbed(user, roomName, writeSess, adContent) {
    const roomTypeObj = ROOM_TYPES[writeSess.roomType];
    const durationObj = DURATION_OPTIONS.find(d => d.value === writeSess.duration);
    const mentionObj = MENTION_TYPES[writeSess.mentionType];
    const extType = writeSess.extraMentionType ? EXTRA_MENTION_TYPES[writeSess.extraMentionType] : null;
    const total = calcTotal(writeSess);
    const tax = calcTax(total);

    let desc = `━━━━━━━━━━━━━━━━━━━━━━\n`;
    desc += ` **صاحب الإعلان:** ${user} (ID: \`${user.id}\`)\n`;
    desc += ` **اسم الروم المطلوب:** \`${roomName}\`\n`;
    desc += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
    desc += ` **تفاصيل الحزمة:**\n`;
    desc += ` نوع الروم: **${roomTypeObj ? roomTypeObj.label : '—'}**\n`;
    desc += ` المدة: **${durationObj ? durationObj.label : '—'}**\n`;
    desc += ` المنشن الأساسي: **${mentionObj ? mentionObj.label : '—'}**\n`;

    if (writeSess.extraMentionCount && writeSess.extraMentionCount > 0 && extType) {
        desc += ` منشنات إضافية: **${writeSess.extraMentionCount} × ${extType.label}** (كل يومين)\n`;
    }

    if (writeSess.hasGiveaway && writeSess.giveawayAmount) {
        desc += ` قيفاواي: **جائزة ${writeSess.giveawayAmount}** — **${writeSess.giveawayWinners || 1} فائز**\n`;
    }
    if (writeSess.greetDays && writeSess.greetDays > 0) {
        desc += ` Greet: **${writeSess.greetDays} يوم**\n`;
    }

    desc += ` موعد النشر: **${writeSess.scheduledTime || 'فوري'}**\n\n`;
    desc += `━━━━━━━━━━━━━━━━━━━━━━\n`;
    desc += ` **المبلغ المدفوع:** ${tax.toLocaleString()} كريدت\n`;
    desc += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
    desc += ` **محتوى الإعلان:**\n${adContent}`;

    return new MessageEmbed()
        .setTitle(' طلب إعلان روم خاص — بانتظار المراجعة')
        .setColor('YELLOW')
        .setDescription(desc)
        .setTimestamp();
}

function getDurationMs(durationValue) {
    const durationObj = DURATION_OPTIONS.find(d => d.value === durationValue);
    if (!durationObj || !durationObj.days) {
        return 3 * 24 * 60 * 60 * 1000;
    }
    return durationObj.days * 24 * 60 * 60 * 1000;
}

async function publishGiftAd(interaction, targetId, sess, adContent, roomName) {
    const durationMs = getDurationMs(sess.duration);

    const channelOptions = {
        type: 'GUILD_TEXT',
        permissionOverwrites: [
            { id: interaction.guild.roles.everyone.id, deny: ['SEND_MESSAGES', 'MANAGE_CHANNELS'] }
        ]
    };

    if (sess.roomType === 'outside_cat') {
    } else {
        channelOptions.parent = settings.Rooms.Adsrooms;
    }

    if (sess.roomType === 'first_cat') {
        channelOptions.position = 0;
    }

    const ChannelAds = await interaction.guild.channels.create(roomName, channelOptions);

    const mentionStr = sess.mentionType === 'everyone' ? '@everyone' : sess.mentionType === 'here' ? '@here' : '';
    await ChannelAds.send({ content: `${adContent}${mentionStr ? '\n' + mentionStr : ''}` });
    const endTimestamp = Math.floor((Date.now() + durationMs) / 1000);

    if (sess.hasGiveaway && sess.giveawayAmount) {
        const gwEmbed = new MessageEmbed()
            .setTitle(' قيفاواي مميّز ')
            .setDescription(
                `**الجائزة:** ${sess.giveawayAmount}\n` +
                `**عدد الفائزين:** ${sess.giveawayWinners || 3}\n` +
                `**ينتهي في:** <t:${endTimestamp}:R>\n` +
                `**مقدّم من:** <@${targetId}>\n\n` +
                `اضغط على التفاعل 🎉 للمشاركة!`
            )
            .setColor(settings.لون_الامبيد || '#0099ff');

        const gwMsg = await ChannelAds.send({ embeds: [gwEmbed] });
        await gwMsg.react('🎉');
    }

    setTimeout(() => {
        ChannelAds.send({ content: '**هذا الإعلان مدفوع وتقع المسؤولية الكاملة على صاحبه**' });
        if (settings.ServerInfo && settings.ServerInfo.line) ChannelAds.send({ files: [settings.ServerInfo.line] });
    }, 2000);

    if (sess.greetDays && sess.greetDays > 0) {
        const greetMs = sess.greetDays * 24 * 60 * 60 * 1000;
        const greetEnd = Date.now() + greetMs;
        const greetHandler = async (member) => {
            if (Date.now() > greetEnd) { client.off('guildMemberAdd', greetHandler); return; }
            const greetCh = interaction.guild.channels.cache.get(ChannelAds.id);
            if (!greetCh) { client.off('guildMemberAdd', greetHandler); return; }
            const msg = await greetCh.send({ content: `${member} لا تنسَ تتحقق من هنا! 👀` }).catch(() => null);
            if (msg) setTimeout(() => msg.delete().catch(() => {}), 3000);
        };
        client.on('guildMemberAdd', greetHandler);
        setTimeout(() => client.off('guildMemberAdd', greetHandler), greetMs);
    }

    if (sess.extraMentionCount && sess.extraMentionCount > 0 && sess.extraMentionType) {
        const extraMentionStr = sess.extraMentionType === 'everyone' ? '@everyone' : '@here';
        const intervalMs = 2 * 24 * 60 * 60 * 1000;
        let mentionsSent = 0;
        const totalMentions = sess.extraMentionCount;
        const mentionInterval = setInterval(async () => {
            if (mentionsSent >= totalMentions) { clearInterval(mentionInterval); return; }
            const ch = interaction.guild.channels.cache.get(ChannelAds.id);
            if (!ch) { clearInterval(mentionInterval); return; }
            const msg = await ch.send({ content: extraMentionStr }).catch(() => null);
            if (msg) setTimeout(() => msg.delete().catch(() => {}), 5000);
            mentionsSent++;
        }, intervalMs);    }

    setTimeout(async () => {
        const checkChannel = interaction.guild.channels.cache.get(ChannelAds.id);
        if (checkChannel) {
            await checkChannel.delete().catch(() => {});
            removeRoomRecord(ChannelAds.id);
        }
    }, durationMs);

    saveRoomRecord({
        channelId: ChannelAds.id,
        userId: targetId,
        roomName,
        roomType: sess.roomType || 'gift',
        duration: sess.duration,
        createdAt: Date.now(),
        expiresAt: Date.now() + durationMs
    });

    const Log = interaction.guild.channels.cache.get(settings.Rooms.ReviewAds);
    if (Log) {
        const rowLog = new MessageActionRow().addComponents(
            new MessageButton().setCustomId(`del_rad_${ChannelAds.id}`).setLabel(' حذف الروم').setStyle('DANGER'),
            new MessageButton().setCustomId(`info_rad_${targetId}`).setLabel(' استعلام').setStyle('SECONDARY')
        );

        const durationObj = DURATION_OPTIONS.find(d => d.value === sess.duration);
        const logEmbed = new MessageEmbed()
            .setTitle(' إعلان روم خاص — هديّة')
            .setDescription(
                ` **صاحب الإعلان:** <@${targetId}> (ID: \`${targetId}\`)\n` +
                ` **اسم الروم:** \`${roomName}\`\n` +
                ` **الروم:** ${ChannelAds}\n` +
                ` **النوع:** ${ROOM_TYPES[sess.roomType] ? ROOM_TYPES[sess.roomType].label : 'روم خاص'} — هديّة من الإدارة\n` +
                ` **المدة:** ${durationObj ? durationObj.label : '3 أيام'}\n` +
                ` **المنشن:** ${MENTION_TYPES[sess.mentionType] ? MENTION_TYPES[sess.mentionType].label : '—'}\n` +
                ` **قيفاواي:** ${sess.hasGiveaway ? `نعم — ${sess.giveawayAmount} — ${sess.giveawayWinners} فائز` : 'لا'}\n` +
                ` **Greet:** ${sess.greetDays ? `${sess.greetDays} يوم` : 'لا'}\n` +
                ` **وقت النشر:** <t:${Math.floor(Date.now() / 1000)}:F>`
            )
            .setColor(settings.لون_الامبيد || '#0099ff');

        await Log.send({ embeds: [logEmbed], components: [rowLog] });
    }

    return ChannelAds;
}

client.on('interactionCreate', async interaction => {
    if (interaction.isSelectMenu()) {

        if (interaction.customId === 'select_Buy') {
            const selectedValue = interaction.values[0];

            if (selectedValue === 'Buy_Ads_Room') {
                updateSession(interaction.user.id, {});
                clearAdWritten(interaction.user.id);

                const roomSelectRow = new MessageActionRow().addComponents(
                    new MessageSelectMenu()
                        .setCustomId('ads_room_select_type')
                        .setPlaceholder('اختر نوع الروم')
                        .addOptions([
                            { label: 'روم خاص', description: `السعر: ${ROOM_TYPES.private.price.toLocaleString()} كريدت`, value: 'private', emoji: '' },
                            { label: 'أول الكاتيقوري', description: `السعر: ${ROOM_TYPES.first_cat.price.toLocaleString()} كريدت`, value: 'first_cat', emoji: '' },
                            { label: 'خارج الكاتيقوري', description: `السعر: ${ROOM_TYPES.outside_cat.price.toLocaleString()} كريدت`, value: 'outside_cat', emoji: '<:internet_1361018549199442112:1507520660895830056>' }
                        ])
                );

                const backRow = new MessageActionRow().addComponents(
                    new MessageButton().setCustomId('ads_back_main').setLabel('إلغاء العملية').setStyle('DANGER')
                );

                const embed = new MessageEmbed()
                    .setTitle(' خدمة إعلان الروم الخاص — VIP')
                    .setColor(settings.لون_الامبيد)
                    .setDescription(
                        `مرحباً بك في نظام الإعلانات المميّزة! \n\n` +
                        `━━━━━━━━━━━━━━━━━━━━━━\n` +
                        `**اختر نوع الروم الذي تودّ الإعلان عنه:**\n\n` +
                        ` **روم خاص** — داخل الكاتيقوري\n` +
                        `   ┗  ${ROOM_TYPES.private.price.toLocaleString()} كريدت\n\n` +
                        ` **أول الكاتيقوري** — مرئي للجميع فور الدخول\n` +
                        `   ┗  ${ROOM_TYPES.first_cat.price.toLocaleString()} كريدت\n\n` +
                        ` **خارج الكاتيقوري** — ظهور استثنائي مميّز\n` +
                        `   ┗  ${ROOM_TYPES.outside_cat.price.toLocaleString()} كريدت\n\n` +
                        `━━━━━━━━━━━━━━━━━━━━━━\n` +
                        ` **السعر الإجمالي = نوع الروم + المدة + المنشن + إضافات اختيارية**`
                    );

                await interaction.update({ embeds: [embed], components: [roomSelectRow, backRow] });
            }
        }

        if (interaction.customId === 'ads_room_select_type') {
            const selectedRoomType = interaction.values[0];
            updateSession(interaction.user.id, { roomType: selectedRoomType });
            const durationSelectRow = new MessageActionRow().addComponents(
                new MessageSelectMenu()
                    .setCustomId('ads_room_select_duration')
                    .setPlaceholder('اختر مدة الإعلان')
                    .addOptions(
                        DURATION_OPTIONS.map(d => ({
                            label: d.label,
                            description: ` ${d.price.toLocaleString()} كريدت`,
                            value: d.value
                        }))
                    )
            );

            const backRow = new MessageActionRow().addComponents(
                new MessageButton().setCustomId('ads_back_main').setLabel('إلغاء العملية').setStyle('DANGER')
            );

            const selectedRoom = ROOM_TYPES[selectedRoomType];

            const embed = new MessageEmbed()
                .setTitle(' اختر مدة الإعلان')
                .setColor(settings.لون_الامبيد)
                .setDescription(
                    `  **نوع الروم المختار:** ${selectedRoom ? selectedRoom.label : ''}\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `**حدّد المدة التي تريد إعلانك فيها:**\n\n` +
                    `كلّما طالت المدة، زادت فرصة وصول إعلانك إلى أكبر شريحة ممكنة.\n\n` +
                    ` **سعر اليوم الواحد:** ${(289575).toLocaleString()} كريدت`
                );

            await interaction.update({ embeds: [embed], components: [durationSelectRow, backRow] });
        }

        if (interaction.customId === 'ads_room_select_duration') {
            const selectedDuration = interaction.values[0];
            updateSession(interaction.user.id, { duration: selectedDuration });

            const durationObj = DURATION_OPTIONS.find(d => d.value === selectedDuration);
            const currentSess = getSession(interaction.user.id);
            const selectedRoom = ROOM_TYPES[currentSess.roomType];

            const mentionSelectRow = new MessageActionRow().addComponents(
                new MessageSelectMenu()
                    .setCustomId('ads_room_select_mention')
                    .setPlaceholder('اختر نوع المنشن الأساسي')
                    .addOptions([
                        { label: 'منشن ايفري (@everyone)', description: `${MENTION_TYPES.everyone.price.toLocaleString()} كريدت — أعلى وصول`, value: 'everyone', emoji: '<:emoji_21:1503404165596975257>' },
                        { label: 'منشن هير (@here)', description: `${MENTION_TYPES.here.price.toLocaleString()} كريدت — الأعضاء المتواجدون`, value: 'here', emoji: '<:emoji_57:1503404346929582162>' },
                        { label: 'بدون منشن', description: 'مجاني — نشر هادئ', value: 'none', emoji: '' }
                    ])            );

            const backRow = new MessageActionRow().addComponents(
                new MessageButton().setCustomId('ads_back_main').setLabel('إلغاء العملية').setStyle('DANGER')
            );

            const embed = new MessageEmbed()
                .setTitle(' اختر نوع المنشن الأساسي')
                .setColor(settings.لون_الامبيد)
                .setDescription(
                    ` **نوع الروم:** ${selectedRoom ? selectedRoom.label : ''}\n` +
                    ` **المدة:** ${durationObj ? durationObj.label : ''}\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `**اختر المنشن الذي سيُرسَل مع إعلانك:**\n\n` +
                    ` **@everyone** — يصل لجميع أعضاء السيرفر\n` +
                    `   ┗  ${MENTION_TYPES.everyone.price.toLocaleString()} كريدت\n\n` +
                    ` **@here** — يصل للأعضاء المتواجدين حالياً\n` +
                    `   ┗  ${MENTION_TYPES.here.price.toLocaleString()} كريدت\n\n` +
                    ` **بدون منشن** — نشر هادئ بدون تنبيه\n` +
                    `   ┗  مجاني`
                );

            await interaction.update({ embeds: [embed], components: [mentionSelectRow, backRow] });
        }

        if (interaction.customId === 'ads_room_select_mention') {
            const selectedMentionType = interaction.values[0];
            updateSession(interaction.user.id, { mentionType: selectedMentionType });

            const mentionSess = getSession(interaction.user.id);
            const selectedRoom = ROOM_TYPES[mentionSess.roomType];
            const durationObj = DURATION_OPTIONS.find(d => d.value === mentionSess.duration);
            const mentionObj = MENTION_TYPES[selectedMentionType];

            const giveawayRow = new MessageActionRow().addComponents(
                new MessageSelectMenu()
                    .setCustomId('ads_room_select_giveaway')
                    .setPlaceholder('هل تريد إضافة قيفاواي للإعلان؟')
                    .addOptions([
                        { label: 'نعم، أريد قيفاواي مميّزاً', description: 'يُضاف مبلغ الجائزة للسعر الإجمالي', value: 'yes', emoji: '<:emoji_41:1503404110056132841>' },
                        { label: 'لا، شكراً', description: 'المتابعة بدون قيفاواي', value: 'no', emoji: '' }
                    ])
            );

            const backRow = new MessageActionRow().addComponents(
                new MessageButton().setCustomId('ads_back_main').setLabel('إلغاء العملية').setStyle('DANGER')
            );

            const embed = new MessageEmbed()
                .setTitle(' إضافة قيفاواي')                .setColor(settings.لون_الامبيد)
                .setDescription(
                    ` **نوع الروم:** ${selectedRoom ? selectedRoom.label : ''}\n` +
                    ` **المدة:** ${durationObj ? durationObj.label : ''}\n` +
                    ` **المنشن:** ${mentionObj ? mentionObj.label : ''}\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `**هل تودّ إضافة قيفاواي لإعلانك؟**\n\n` +
                    ` القيفاواي يزيد من جاذبية إعلانك ويُشجّع الأعضاء على التفاعل!\n\n` +
                    ` **قيمة الجائزة تُضاف للسعر الإجمالي**\n` +
                    ` **يدعم: k (ألف) و m (مليون)**\n` +
                    ` **ملاحظة:** الجائزة غير مشمولة بأي خصم`
                );

            await interaction.update({ embeds: [embed], components: [giveawayRow, backRow] });
        }

        if (interaction.customId === 'ads_room_select_giveaway') {
            const choice = interaction.values[0];

            if (choice === 'yes') {
                updateSession(interaction.user.id, { hasGiveaway: true });

                const giveawayInputEmbed = new MessageEmbed()
                    .setTitle('تفاصيل القيفاواي')
                    .setColor(settings.لون_الامبيد)
                    .setDescription(
                        `**اكتب مبلغ الجائزة وعدد الفائزين ثم اضغط الزر للمتابعة.**\n\n` +
                        `يدعم: k (ألف) و m (مليون)\n` +
                        `مثال: 200k أو 1m أو 500\n\n` +
                        `**الحد الأقصى للفائزين:** ${MAX_WINNERS}`
                    );

                const giveawayButtonRow = new MessageActionRow().addComponents(
                    new MessageButton()
                        .setCustomId('ads_giveaway_input_open')
                        .setLabel('ادخل تفاصيل القيفاواي')
                        .setStyle('PRIMARY'),
                    new MessageButton()
                        .setCustomId('ads_back_main')
                        .setLabel('إلغاء العملية')
                        .setStyle('DANGER')
                );

                await interaction.update({ embeds: [giveawayInputEmbed], components: [giveawayButtonRow] });
            } else {
                updateSession(interaction.user.id, { hasGiveaway: false });
                await showExtraOptionsStep(interaction);
            }
        }
        if (interaction.customId === 'ads_extra_options_select') {
            const choices = interaction.values;

            const wantsGreet = choices.includes('greet');
            const wantsExtraMention = choices.includes('extra_mention');
            const wantsSchedule = choices.includes('schedule');
            const wantsSkip = choices.includes('skip');

            if (wantsSkip) {
                updateSession(interaction.user.id, {
                    wantsGreet: false,
                    wantsExtraMention: false,
                    wantsSchedule: false,
                    extraOptionsQueue: [],
                    extraOptionIndex: 0
                });
                await showScheduleStep(interaction);
                return;
            }

            const extraQueue = [];
            if (wantsGreet) extraQueue.push('greet');
            if (wantsExtraMention) extraQueue.push('extra_mention');

            updateSession(interaction.user.id, {
                wantsGreet,
                wantsExtraMention,
                wantsSchedule,
                extraOptionsQueue: extraQueue,
                extraOptionIndex: 0
            });

            await processNextExtraOption(interaction);
        }

        if (interaction.customId === 'ads_greet_days_select') {
            const greetDays = parseInt(interaction.values[0]);
            updateSession(interaction.user.id, { greetDays });
            await processNextExtraOption(interaction, true);
        }

        if (interaction.customId === 'ads_extra_mention_type_select') {
            const selectedExtraMentionType = interaction.values[0];
            updateSession(interaction.user.id, { extraMentionType: selectedExtraMentionType });

            const extraMentionSess = getSession(interaction.user.id);
            const durObj = DURATION_OPTIONS.find(d => d.value === extraMentionSess.duration);
            const maxMentions = Math.min(MAX_EXTRA_MENTIONS, durObj ? Math.floor(durObj.days / 2) : MAX_EXTRA_MENTIONS);
            const extType = EXTRA_MENTION_TYPES[selectedExtraMentionType];
            const countOptions = [];
            for (let i = 1; i <= maxMentions; i++) {
                countOptions.push({
                    label: `${i} منشن`,
                    description: ` ${(i * (extType ? extType.pricePerMention : 0)).toLocaleString()} كريدت — كل يومين`,
                    value: String(i)
                });
            }

            const countRow = new MessageActionRow().addComponents(
                new MessageSelectMenu()
                    .setCustomId('ads_extra_mention_count_select')
                    .setPlaceholder('كم منشن إضافي؟')
                    .addOptions(countOptions)
            );

            const backRow = new MessageActionRow().addComponents(
                new MessageButton().setCustomId('ads_back_main').setLabel('إلغاء العملية').setStyle('DANGER')
            );

            const embed = new MessageEmbed()
                .setTitle(' عدد المنشنات الإضافية')
                .setColor(settings.لون_الامبيد)
                .setDescription(
                    ` **المدة:** ${durObj ? durObj.label : ''}\n` +
                    ` **نوع المنشن الإضافي:** ${extType ? extType.label : ''}\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `**حدّد عدد المنشنات الإضافية:**\n\n` +
                    `يُرسَل كل منشن تلقائياً كل يومين طوال فترة الإعلان.\n\n` +
                    ` **الحد الأقصى:** ${maxMentions} منشن\n` +
                    ` **سعر المنشن الواحد:** ${extType ? extType.pricePerMention.toLocaleString() : 0} كريدت`
                );

            await interaction.update({ embeds: [embed], components: [countRow, backRow] });
        }

        if (interaction.customId === 'ads_extra_mention_count_select') {
            const extraMentionCount = parseInt(interaction.values[0]);
            updateSession(interaction.user.id, { extraMentionCount });
            await processNextExtraOption(interaction, true);
        }

        if (interaction.customId === 'ads_schedule_select') {
            const scheduleChoice = interaction.values[0];

            if (scheduleChoice === 'now') {
                updateSession(interaction.user.id, { scheduledTime: null, wantsSchedule: false });
                await showPaymentStep(interaction);
            } else {
                const modal = new Modal()                    .setCustomId('ads_schedule_modal')
                    .setTitle('جدولة موعد النشر');

                const timeInput = new TextInputComponent()
                    .setCustomId('schedule_time')
                    .setLabel('موعد النشر (مثال: 2d أو 5h أو 1w)')
                    .setPlaceholder('مثال: 1d أو 6h أو 1w — أقصى مدة 20 يوم')
                    .setRequired(true)
                    .setStyle('SHORT');

                modal.addComponents(new MessageActionRow().addComponents(timeInput));
                await interaction.showModal(modal);
            }
        }

        if (interaction.customId === 'rad_admin_room_type') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            radSess.roomType = interaction.values[0];
            pendingRadSessions.set(adminId, radSess);

            const durationRow = new MessageActionRow().addComponents(
                new MessageSelectMenu()
                    .setCustomId('rad_admin_duration')
                    .setPlaceholder('اختر مدة الإعلان')
                    .addOptions(DURATION_OPTIONS.map(d => ({
                        label: d.label,
                        description: `${d.days} يوم`,
                        value: d.value
                    })))
            );

            const cancelRow = new MessageActionRow().addComponents(
                new MessageButton().setCustomId('rad_admin_cancel').setLabel('إلغاء').setStyle('DANGER')
            );

            await interaction.update({
                embeds: [new MessageEmbed().setTitle(' اختر مدة الإعلان').setColor(settings.لون_الامبيد)
                    .setDescription(`**نوع الروم:** ${ROOM_TYPES[radSess.roomType]?.label}\n\nاختر المدة:`)],
                components: [durationRow, cancelRow]
            });
        }

        if (interaction.customId === 'rad_admin_duration') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });
            radSess.duration = interaction.values[0];
            pendingRadSessions.set(adminId, radSess);

            const mentionRow = new MessageActionRow().addComponents(
                new MessageSelectMenu()
                    .setCustomId('rad_admin_mention')
                    .setPlaceholder('اختر نوع المنشن')
                    .addOptions([
                        { label: 'منشن ايفري (@everyone)', value: 'everyone' },
                        { label: 'منشن هير (@here)', value: 'here' },
                        { label: 'بدون منشن', value: 'none' }
                    ])
            );

            const cancelRow = new MessageActionRow().addComponents(
                new MessageButton().setCustomId('rad_admin_cancel').setLabel('إلغاء').setStyle('DANGER')
            );

            const durationObj = DURATION_OPTIONS.find(d => d.value === radSess.duration);
            await interaction.update({
                embeds: [new MessageEmbed().setTitle(' اختر نوع المنشن').setColor(settings.لون_الامبيد)
                    .setDescription(
                        `**نوع الروم:** ${ROOM_TYPES[radSess.roomType]?.label}\n` +
                        `**المدة:** ${durationObj?.label}\n\nاختر المنشن:`
                    )],
                components: [mentionRow, cancelRow]
            });
        }

        if (interaction.customId === 'rad_admin_mention') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            radSess.mentionType = interaction.values[0];
            pendingRadSessions.set(adminId, radSess);

            const giveawayRow = new MessageActionRow().addComponents(
                new MessageSelectMenu()
                    .setCustomId('rad_admin_giveaway')
                    .setPlaceholder('هل تريد إضافة قيفاواي؟')
                    .addOptions([
                        { label: 'نعم، مع قيفاواي', value: 'yes' },
                        { label: 'لا، بدون قيفاواي', value: 'no' }
                    ])
            );

            const cancelRow = new MessageActionRow().addComponents(
                new MessageButton().setCustomId('rad_admin_cancel').setLabel('إلغاء').setStyle('DANGER')
            );
            await interaction.update({
                embeds: [new MessageEmbed().setTitle(' إضافة قيفاواي؟').setColor(settings.لون_الامبيد)
                    .setDescription('هل تريد إضافة قيفاواي لهذا الإعلان الهدية؟')],
                components: [giveawayRow, cancelRow]
            });
        }

        if (interaction.customId === 'rad_admin_giveaway') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            if (interaction.values[0] === 'yes') {
                radSess.hasGiveaway = true;
                pendingRadSessions.set(adminId, radSess);

                const modal = new Modal().setCustomId('rad_admin_giveaway_modal').setTitle('تفاصيل القيفاواي');
                modal.addComponents(
                    new MessageActionRow().addComponents(
                        new TextInputComponent().setCustomId('gw_amount').setLabel('مبلغ الجائزة (مثال: 200k أو 1m)').setPlaceholder('500m').setRequired(true).setStyle('SHORT')
                    ),
                    new MessageActionRow().addComponents(
                        new TextInputComponent().setCustomId('gw_winners').setLabel('عدد الفائزين (أقصى 15)').setPlaceholder('3').setRequired(true).setStyle('SHORT')
                    )
                );
                await interaction.showModal(modal);
            } else {
                radSess.hasGiveaway = false;
                pendingRadSessions.set(adminId, radSess);
                await showRadAdminExtraOptions(interaction, adminId);
            }
        }

        if (interaction.customId === 'rad_admin_extra_options') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            const choices = interaction.values;

            if (choices.includes('skip')) {
                radSess.greetDays = 0;
                radSess.extraMentionCount = 0;
                pendingRadSessions.set(adminId, radSess);
                await showRadAdminFinalStep(interaction, adminId);
                return;
            }

            const queue = [];            if (choices.includes('greet')) queue.push('greet');
            if (choices.includes('extra_mention')) queue.push('extra_mention');

            radSess.radExtraQueue = queue;
            radSess.radExtraIndex = 0;
            pendingRadSessions.set(adminId, radSess);

            await processNextRadExtraOption(interaction, adminId);
        }

        if (interaction.customId === 'rad_admin_greet_days') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            radSess.greetDays = parseInt(interaction.values[0]);
            radSess.radExtraIndex = (radSess.radExtraIndex || 0) + 1;
            pendingRadSessions.set(adminId, radSess);

            await processNextRadExtraOption(interaction, adminId, true);
        }

        if (interaction.customId === 'rad_admin_extra_mention_type') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            radSess.extraMentionType = interaction.values[0];
            pendingRadSessions.set(adminId, radSess);

            const durObj = DURATION_OPTIONS.find(d => d.value === radSess.duration);
            const maxMentions = Math.min(MAX_EXTRA_MENTIONS, durObj ? Math.floor(durObj.days / 2) : MAX_EXTRA_MENTIONS);
            const extType = EXTRA_MENTION_TYPES[radSess.extraMentionType];

            const countOptions = [];
            for (let i = 1; i <= maxMentions; i++) {
                countOptions.push({ label: `${i} منشن`, description: `كل يومين`, value: String(i) });
            }

            const countRow = new MessageActionRow().addComponents(
                new MessageSelectMenu().setCustomId('rad_admin_extra_mention_count').setPlaceholder('كم منشن إضافي؟').addOptions(countOptions)
            );
            const cancelRow = new MessageActionRow().addComponents(
                new MessageButton().setCustomId('rad_admin_cancel').setLabel('إلغاء').setStyle('DANGER')
            );

            await interaction.update({
                embeds: [new MessageEmbed().setTitle(' عدد المنشنات الإضافية').setColor(settings.لون_الامبيد)
                    .setDescription(`**نوع المنشن:** ${extType?.label}\n**الحد الأقصى:** ${maxMentions} منشن`)],
                components: [countRow, cancelRow]            });
        }

        if (interaction.customId === 'rad_admin_extra_mention_count') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            radSess.extraMentionCount = parseInt(interaction.values[0]);
            radSess.radExtraIndex = (radSess.radExtraIndex || 0) + 1;
            pendingRadSessions.set(adminId, radSess);

            await processNextRadExtraOption(interaction, adminId, true);
        }
    }

    if (interaction.isModalSubmit()) {

        if (interaction.customId === 'ads_giveaway_modal') {
            const amount = interaction.fields.getTextInputValue('giveaway_amount');
            let winners = parseInt(interaction.fields.getTextInputValue('giveaway_winners'));
            if (isNaN(winners) || winners < 1) winners = 1;
            if (winners > MAX_WINNERS) winners = MAX_WINNERS;

            updateSession(interaction.user.id, { giveawayAmount: amount, giveawayWinners: winners });

            const giveawaySavedEmbed = new MessageEmbed()
                .setTitle('تم تسجيل تفاصيل القيفاواي')
                .setColor('GREEN')
                .setDescription(
                    `**الجائزة:** ${amount}\n` +
                    `**عدد الفائزين:** ${winners}\n\n` +
                    `اضغط الزر للانتقال للخطوة التالية.`
                );

            const nextStepRow = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId('ads_giveaway_next_step')
                    .setLabel('الانتقال للخطوة التالية')
                    .setStyle('SUCCESS'),
                new MessageButton()
                    .setCustomId('ads_back_main')
                    .setLabel('إلغاء العملية')
                    .setStyle('DANGER')
            );

            await interaction.update({ embeds: [giveawaySavedEmbed], components: [nextStepRow] });
        }

        if (interaction.customId === 'ads_schedule_modal') {            const scheduleInput = interaction.fields.getTextInputValue('schedule_time').trim();
            updateSession(interaction.user.id, { scheduledTime: scheduleInput });
            await interaction.deferUpdate();
            await showPaymentStep(interaction);
        }

        if (interaction.customId === 'ads_write_ad_modal') {
            if (hasWrittenAd(interaction.user.id)) {
                return interaction.reply({
                    content: ' لقد قمت بإرسال إعلانك مسبقاً ويوجد طلب قيد المراجعة. لا يمكنك إرسال إعلان جديد إلا بعد إتمام عملية شراء جديدة.',
                    ephemeral: true
                });
            }

            const adContent = cleanAdContent(interaction.fields.getTextInputValue('ad_content'));
            const roomName = interaction.fields.getTextInputValue('room_name');

            if (!adContent || adContent.trim() === '') {
                return interaction.reply({ content: ' لا يمكن نشر إعلان فارغ أو يحتوي على منشنات فقط.', ephemeral: true });
            }

            const writeSess = getSession(interaction.user.id);

            const reviewChannel = interaction.guild.channels.cache.get(settings.Rooms.ReviewAds);
            if (!reviewChannel) {
                return interaction.reply({ content: ' حدث خطأ في إيجاد قناة المراجعة، يرجى التواصل مع الإدارة.', ephemeral: true });
            }

            const pendingEmbed = buildAdminPendingEmbed(interaction.user, roomName, writeSess, adContent);

            const sessionSnapshot = JSON.stringify({ adContent, roomName, sess: writeSess });
            const encodedSnapshot = Buffer.from(sessionSnapshot).toString('base64');
            const snapshotShort = encodedSnapshot.length > 180 ? encodedSnapshot.substring(0, 180) : encodedSnapshot;

            const reviewRow = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId(`ads_approve_${interaction.user.id}_${interaction.channel.id}_${snapshotShort}`)
                    .setLabel(' قبول الإعلان')
                    .setStyle('SUCCESS'),
                new MessageButton()
                    .setCustomId(`ads_reject_${interaction.user.id}_${interaction.channel.id}`)
                    .setLabel('❌ رفض الإعلان')
                    .setStyle('DANGER'),
                new MessageButton()
                    .setCustomId(`ads_info_${interaction.user.id}`)
                    .setLabel(' استعلام')
                    .setStyle('SECONDARY')
            );

            const reviewMsg = await reviewChannel.send({ embeds: [pendingEmbed], components: [reviewRow] });
            updateSession(interaction.user.id, {
                adContent,
                roomName,
                reviewMessageId: reviewMsg.id,
                reviewChannelId: reviewChannel.id,
                ticketChannelId: interaction.channel.id
            });

            markAdWritten(interaction.user.id);

            saveAdRecord({
                userId: interaction.user.id,
                username: interaction.user.tag,
                adContent,
                roomName,
                session: writeSess,
                timestamp: Date.now(),
                status: 'pending'
            });

            await interaction.update({
                embeds: [
                    new MessageEmbed()
                        .setColor(settings.لون_الامبيد)
                        .setTitle(' تم إرسال إعلانك للمراجعة')
                        .setDescription(
                            `تم إرسال إعلانك بنجاح إلى فريق الإدارة للمراجعة.\n\n` +
                            `⏳ يرجى الانتظار حتى تتم الموافقة على إعلانك.\n` +
                            ` ستتلقى إشعاراً فور قبول أو رفض إعلانك.`
                        )
                ],
                components: []
            });
        }

        if (interaction.customId === 'adsModalEveryPrivteRoom') {
            let ThePost = interaction.fields.getTextInputValue('ThePost');
            const NamePrivteRoom = interaction.fields.getTextInputValue('NamePrivteRoom');

            ThePost = cleanAdContent(ThePost);
            if (!ThePost || ThePost.trim() === '') {
                return await interaction.reply({ content: ' لا يمكن نشر إعلان فارغ.', ephemeral: true });
            }

            const giftSess = getSession(interaction.user.id);

            const channelOptions = {
                type: 'GUILD_TEXT',
                permissionOverwrites: [                    { id: interaction.guild.roles.everyone.id, deny: ['SEND_MESSAGES', 'MANAGE_CHANNELS'] }
                ]
            };

            channelOptions.parent = settings.Rooms.Adsrooms;

            const ChannelAds = await interaction.guild.channels.create(NamePrivteRoom, channelOptions);

            await ChannelAds.send({ content: `${ThePost}\n@everyone` });

            const durationMs = getDurationMs(giftSess.duration);
            const endTimestamp = Math.floor((Date.now() + durationMs) / 1000);

            if (giftSess.giftGiveawayAmount) {
                const gwEmbed = new MessageEmbed()
                    .setTitle(' قيفاواي مميّز ')
                    .setDescription(
                        `**الجائزة:** ${giftSess.giftGiveawayAmount}\n` +
                        `**عدد الفائزين:** ${giftSess.giftGiveawayWinners || 3}\n` +
                        `**ينتهي في:** <t:${endTimestamp}:R>\n` +
                        `**مقدّم من:** ${interaction.user}\n\n` +
                        `اضغط على التفاعل 🎉 للمشاركة!`
                    )
                    .setColor(settings.لون_الامبيد || '#0099ff');

                const gwMsg = await ChannelAds.send({ embeds: [gwEmbed] });
                await gwMsg.react('🎉');
            }

            setTimeout(() => {
                ChannelAds.send({ content: '**هذا الإعلان مدفوع وتقع المسؤولية الكاملة على صاحبه**' });
                if (settings.ServerInfo && settings.ServerInfo.line) ChannelAds.send({ files: [settings.ServerInfo.line] });
            }, 2000);

            setTimeout(async () => {
                const checkChannel = interaction.guild.channels.cache.get(ChannelAds.id);
                if (checkChannel) {
                    await checkChannel.delete().catch(() => {});
                    removeRoomRecord(ChannelAds.id);
                }
            }, durationMs);

            saveRoomRecord({
                channelId: ChannelAds.id,
                userId: interaction.user.id,
                roomName: NamePrivteRoom,
                roomType: 'gift',
                duration: giftSess.duration,
                createdAt: Date.now(),
                expiresAt: Date.now() + durationMs            });

            const embed = new MessageEmbed()
                .setTitle(' تمّت عملية نشر إعلانك بنجاح')
                .setColor(settings.لون_الامبيد)
                .setDescription(
                    `تهانينا!  تم نشر إعلانك في الروم الخاص بنجاح.\n\n` +
                    ` **الروم:** ${ChannelAds}\n` +
                    ` **مدة الإعلان:** ${DURATION_OPTIONS.find(d => d.value === giftSess.duration)?.label || '3 أيام'}`
                );

            await interaction.update({ embeds: [embed], components: [] });

            const Log = interaction.guild.channels.cache.get(settings.Rooms.ReviewAds);
            if (Log) {
                const rowLog = new MessageActionRow().addComponents(
                    new MessageButton().setCustomId(`del_rad_${ChannelAds.id}`).setLabel(' حذف الروم').setStyle('DANGER'),
                    new MessageButton().setCustomId(`info_rad_${interaction.user.id}`).setLabel(' استعلام').setStyle('SECONDARY')
                );

                const durationObj = DURATION_OPTIONS.find(d => d.value === giftSess.duration);
                const logEmbed = new MessageEmbed()
                    .setTitle(' إعلان روم خاص — هديّة')
                    .setDescription(
                        ` **صاحب الإعلان:** ${interaction.user} (ID: \`${interaction.user.id}\`)\n` +
                        ` **اسم الروم:** \`${NamePrivteRoom}\`\n` +
                        ` **الروم:** ${ChannelAds}\n` +
                        ` **النوع:** هديّة من الإدارة\n` +
                        ` **المدة:** ${durationObj ? durationObj.label : '3 أيام'}\n` +
                        ` **وقت النشر:** <t:${Math.floor(Date.now() / 1000)}:F>`
                    )
                    .setColor(settings.لون_الامبيد || '#0099ff');

                await Log.send({ embeds: [logEmbed], components: [rowLog] });
            }
        }

        if (interaction.customId === 'rad_admin_giveaway_modal') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            const amount = interaction.fields.getTextInputValue('gw_amount');
            let winners = parseInt(interaction.fields.getTextInputValue('gw_winners'));
            if (isNaN(winners) || winners < 1) winners = 1;
            if (winners > MAX_WINNERS) winners = MAX_WINNERS;

            radSess.giveawayAmount = amount;
            radSess.giveawayWinners = winners;
            pendingRadSessions.set(adminId, radSess);
            await interaction.deferUpdate();
            await showRadAdminExtraOptions(interaction, adminId);
        }

        if (interaction.customId === 'rad_admin_post_modal') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            let adContent = cleanAdContent(interaction.fields.getTextInputValue('rad_ad_content'));
            const roomName = interaction.fields.getTextInputValue('rad_room_name');

            if (!adContent || adContent.trim() === '') {
                return interaction.reply({ content: ' لا يمكن نشر إعلان فارغ.', ephemeral: true });
            }

            const targetId = radSess.targetId;
            await interaction.deferUpdate();

            const ChannelAds = await publishGiftAd(interaction, targetId, radSess, adContent, roomName);

            const durationObj = DURATION_OPTIONS.find(d => d.value === radSess.duration);
            const embed = new MessageEmbed()
                .setTitle(' تمّ نشر الإعلان الهدية بنجاح')
                .setColor('GREEN')
                .setDescription(
                    `تم نشر إعلان هدية للمستخدم <@${targetId}> بنجاح.\n\n` +
                    ` **الروم:** ${ChannelAds}\n` +
                    ` **المدة:** ${durationObj?.label || '3 أيام'}`
                );

            await interaction.editReply({ embeds: [embed], components: [] });
            pendingRadSessions.delete(adminId);
        }
    }

    if (interaction.isButton()) {

        if (interaction.customId === 'ads_back_main') {
            pendingAds.delete(interaction.user.id);
            removeSessionFromFile(interaction.user.id);
            clearAdWritten(interaction.user.id);
            await interaction.update({ content: ' تم إلغاء العملية بنجاح.', embeds: [], components: [] });
            return;
        }

        if (interaction.customId === 'ads_giveaway_input_open') {
            const modal = new Modal()
                .setCustomId('ads_giveaway_modal')                .setTitle('تفاصيل القيفاواي');

            const amountInput = new TextInputComponent()
                .setCustomId('giveaway_amount')
                .setLabel('مبلغ الجائزة (مثال: 200k أو 1m أو 500)')
                .setPlaceholder('500m')
                .setRequired(true)
                .setStyle('SHORT');

            const winnersInput = new TextInputComponent()
                .setCustomId('giveaway_winners')
                .setLabel('عدد الفائزين (أقصى 15)')
                .setPlaceholder('3')
                .setRequired(true)
                .setStyle('SHORT');

            modal.addComponents(
                new MessageActionRow().addComponents(amountInput),
                new MessageActionRow().addComponents(winnersInput)
            );

            await interaction.showModal(modal);
            return;
        }

        if (interaction.customId === 'ads_giveaway_next_step') {
            await showExtraOptionsStep(interaction);
            return;
        }

        if (interaction.customId.startsWith('ads_copy_transfer_')) {
            const encoded = interaction.customId.slice('ads_copy_transfer_'.length);
            const transferCode = Buffer.from(encoded, 'base64').toString('utf8');
            await interaction.reply({ content: transferCode, ephemeral: true });
            return;
        }

        if (interaction.customId.startsWith('CopyTransfer_')) {
            const encoded = interaction.customId.slice('CopyTransfer_'.length);
            const transferCode = Buffer.from(encoded, 'base64').toString('utf8');
            await interaction.reply({ content: transferCode, ephemeral: true });
            return;
        }

        if (interaction.customId === 'CancelButton') {
            await interaction.update({ content: ' تم إلغاء العملية.', embeds: [], components: [] });
            return;
        }

        if (interaction.customId === 'ads_write_ad_content') {            if (hasWrittenAd(interaction.user.id)) {
                return interaction.reply({
                    content: ' لقد قمت بإرسال إعلانك مسبقاً ويوجد طلب قيد المراجعة. لا يمكنك إرسال إعلان جديد إلا بعد إتمام عملية شراء جديدة.',
                    ephemeral: true
                });
            }

            const modal = new Modal()
                .setCustomId('ads_write_ad_modal')
                .setTitle('تفاصيل الإعلان');

            const adInput = new TextInputComponent()
                .setCustomId('ad_content')
                .setLabel('محتوى الإعلان')
                .setPlaceholder('سيتم حذف المنشنات والإيموجيات المخصصة تلقائياً')
                .setRequired(true)
                .setStyle('PARAGRAPH');

            const roomNameInput = new TextInputComponent()
                .setCustomId('room_name')
                .setLabel('اسم الروم الخاص')
                .setPlaceholder('اكتب اسم الروم الذي تريده')
                .setRequired(true)
                .setStyle('SHORT');

            modal.addComponents(
                new MessageActionRow().addComponents(adInput),
                new MessageActionRow().addComponents(roomNameInput)
            );

            await interaction.showModal(modal);
            return;
        }

        if (interaction.customId.startsWith('gift_rad_')) {
            const parts = interaction.customId.split('_');
            const targetId = parts[2];

            if (interaction.user.id !== targetId) {
                return interaction.reply({ content: '❌ هذا الزر مخصص للشخص الممنشن فقط!', ephemeral: true });
            }

            const PostModal = new Modal()
                .setCustomId('adsModalEveryPrivteRoom')
                .setTitle('إتمام عملية نشر إعلانك');

            const ThePost = new TextInputComponent()
                .setCustomId('ThePost')
                .setLabel('ما هو محتوى إعلانك؟')
                .setPlaceholder('ضع محتوى إعلانك هنا — سيتم حذف المنشنات والإيموجيات تلقائياً')                .setRequired(true)
                .setStyle('PARAGRAPH');

            const NamePrivteRoom = new TextInputComponent()
                .setCustomId('NamePrivteRoom')
                .setLabel('ما هو اسم الروم الخاص؟')
                .setPlaceholder('اكتب اسم الروم الذي تريده')
                .setRequired(true)
                .setStyle('SHORT');

            PostModal.addComponents(
                new MessageActionRow().addComponents(ThePost),
                new MessageActionRow().addComponents(NamePrivteRoom)
            );

            await interaction.message.delete().catch(() => {});
            await interaction.showModal(PostModal);
            return;
        }

        if (interaction.customId === 'rad_admin_cancel') {
            const adminId = interaction.user.id;
            pendingRadSessions.delete(adminId);
            await interaction.update({ content: ' تم إلغاء عملية الهدية.', embeds: [], components: [] });
            return;
        }

        if (interaction.customId === 'rad_admin_confirm_post') {
            const adminId = interaction.user.id;
            const radSess = pendingRadSessions.get(adminId);
            if (!radSess) return interaction.reply({ content: '❌ انتهت الجلسة.', ephemeral: true });

            const modal = new Modal().setCustomId('rad_admin_post_modal').setTitle('محتوى الإعلان الهدية');
            modal.addComponents(
                new MessageActionRow().addComponents(
                    new TextInputComponent()
                        .setCustomId('rad_ad_content')
                        .setLabel('محتوى الإعلان')
                        .setPlaceholder('سيتم حذف المنشنات تلقائياً')
                        .setRequired(true)
                        .setStyle('PARAGRAPH')
                ),
                new MessageActionRow().addComponents(
                    new TextInputComponent()
                        .setCustomId('rad_room_name')
                        .setLabel('اسم الروم')
                        .setPlaceholder('اكتب اسم الروم')
                        .setRequired(true)
                        .setStyle('SHORT')
                )            );
            await interaction.showModal(modal);
            return;
        }

        if (interaction.customId.startsWith('ads_approve_')) {
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) && !interaction.member.roles.cache.has(settings.Admins.DiscordLeder)) {
                return interaction.reply({ content: '❌ لا تمتلك صلاحية قبول الإعلانات.', ephemeral: true });
            }

            const parts = interaction.customId.split('_');
            const userId = parts[2];
            const ticketChannelId = parts[3];

            const approveSess = getSession(userId);

            if (!approveSess || !approveSess.adContent) {
                return interaction.reply({ content: '❌ لم أتمكن من إيجاد بيانات الإعلان، ربما انتهت الجلسة.', ephemeral: true });
            }

            const durationMs = getDurationMs(approveSess.duration);

            const permissionOverwrites = [
                { id: interaction.guild.roles.everyone.id, deny: ['SEND_MESSAGES', 'MANAGE_CHANNELS'] }
            ];

            const channelOptions = {
                type: 'GUILD_TEXT',
                permissionOverwrites
            };

            const roomTypeKey = approveSess.roomType;

            if (roomTypeKey === 'outside_cat') {
            } else {
                channelOptions.parent = settings.Rooms.Adsrooms;
            }

            if (roomTypeKey === 'first_cat') {
                channelOptions.position = 0;
            }

            const adsChannel = await interaction.guild.channels.create(approveSess.roomName || 'اعلان-خاص', channelOptions);

            const mentionStr = approveSess.mentionType === 'everyone' ? '@everyone' : approveSess.mentionType === 'here' ? '@here' : '';
            await adsChannel.send({ content: `${approveSess.adContent}${mentionStr ? '\n' + mentionStr : ''}` });

            if (approveSess.hasGiveaway && approveSess.giveawayAmount) {
                const endTimestamp = Math.floor((Date.now() + durationMs) / 1000);
                const gwEmbed = new MessageEmbed()                    .setTitle(' قيفاواي مميّز ')
                    .setDescription(
                        `**الجائزة:** ${approveSess.giveawayAmount}\n` +
                        `**عدد الفائزين:** ${approveSess.giveawayWinners || 1}\n` +
                        `**ينتهي في:** <t:${endTimestamp}:R>\n` +
                        `**مقدّم من:** <@${userId}>\n\n` +
                        `اضغط على التفاعل 🎉 للمشاركة!`
                    )
                    .setColor(settings.لون_الامبيد || '#0099ff');

                const gwMsg = await adsChannel.send({ embeds: [gwEmbed] });
                await gwMsg.react('🎉');
            }

            setTimeout(() => {
                adsChannel.send({ content: '**هذا الإعلان مدفوع وتقع المسؤولية الكاملة على صاحبه**' });
                if (settings.ServerInfo && settings.ServerInfo.line) adsChannel.send({ files: [settings.ServerInfo.line] });
            }, 2000);

            if (approveSess.greetDays && approveSess.greetDays > 0) {
                const greetChannelId = adsChannel.id;
                const greetMs = approveSess.greetDays * 24 * 60 * 60 * 1000;
                const greetEnd = Date.now() + greetMs;

                const greetHandler = async (member) => {
                    if (Date.now() > greetEnd) { client.off('guildMemberAdd', greetHandler); return; }
                    const greetCh = interaction.guild.channels.cache.get(greetChannelId);
                    if (!greetCh) { client.off('guildMemberAdd', greetHandler); return; }
                    const msg = await greetCh.send({ content: `${member} لا تنسَ تتحقق من هنا! 👀` }).catch(() => null);
                    if (msg) setTimeout(() => msg.delete().catch(() => {}), 3000);
                };

                client.on('guildMemberAdd', greetHandler);
                setTimeout(() => client.off('guildMemberAdd', greetHandler), greetMs);
            }

            if (approveSess.extraMentionCount && approveSess.extraMentionCount > 0 && approveSess.extraMentionType) {
                const mentionStr2 = approveSess.extraMentionType === 'everyone' ? '@everyone' : '@here';
                const intervalMs = 2 * 24 * 60 * 60 * 1000;
                let mentionsSent = 0;
                const totalMentions = approveSess.extraMentionCount;

                const mentionInterval = setInterval(async () => {
                    if (mentionsSent >= totalMentions) { clearInterval(mentionInterval); return; }
                    const ch = interaction.guild.channels.cache.get(adsChannel.id);
                    if (!ch) { clearInterval(mentionInterval); return; }
                    const msg = await ch.send({ content: mentionStr2 }).catch(() => null);
                    if (msg) setTimeout(() => msg.delete().catch(() => {}), 5000);
                    mentionsSent++;
                }, intervalMs);            }

            setTimeout(async () => {
                const ch = interaction.guild.channels.cache.get(adsChannel.id);
                if (ch) {
                    await ch.delete().catch(() => {});
                    removeRoomRecord(adsChannel.id);
                }
            }, durationMs);

            saveRoomRecord({
                channelId: adsChannel.id,
                userId,
                roomName: approveSess.roomName,
                roomType: approveSess.roomType,
                duration: approveSess.duration,
                createdAt: Date.now(),
                expiresAt: Date.now() + durationMs
            });

            clearAdWritten(userId);

            const ticketChannel = interaction.guild.channels.cache.get(ticketChannelId);
            if (ticketChannel) {
                const durationObj = DURATION_OPTIONS.find(d => d.value === approveSess.duration);
                await ticketChannel.send({
                    embeds: [
                        new MessageEmbed()
                            .setColor('GREEN')
                            .setTitle(' تم اكتمال عملية شراء إعلانك')
                            .setDescription(
                                `تهانينا!  تمّت الموافقة على إعلانك ونُشر بنجاح.\n\n` +
                                ` **الروم:** ${adsChannel}\n` +
                                ` **مدة الإعلان:** ${durationObj ? durationObj.label : '3 أيام'}\n` +
                                ` **ينتهي في:** <t:${Math.floor((Date.now() + durationMs) / 1000)}:R>`
                            )
                    ]
                });
            }

            await interaction.update({
                embeds: [
                    new MessageEmbed()
                        .setColor('GREEN')
                        .setTitle(' تم قبول الإعلان ونشره')
                        .setDescription(`تم نشر الإعلان بنجاح في ${adsChannel}`)
                ],
                components: []
            });
            const logCh = interaction.guild.channels.cache.get(settings.Rooms.ReviewAds);
            if (logCh) {
                const rowLog = new MessageActionRow().addComponents(
                    new MessageButton().setCustomId(`del_rad_${adsChannel.id}`).setLabel(' حذف الروم').setStyle('DANGER'),
                    new MessageButton().setCustomId(`info_rad_${userId}`).setLabel(' استعلام').setStyle('SECONDARY')
                );

                const total = calcTotal(approveSess);
                const tax = calcTax(total);
                const extType = approveSess.extraMentionType ? EXTRA_MENTION_TYPES[approveSess.extraMentionType] : null;
                const durationObj = DURATION_OPTIONS.find(d => d.value === approveSess.duration);

                const logEmbed = new MessageEmbed()
                    .setTitle(' إعلان روم خاص جديد — تم نشره')
                    .setDescription(
                        ` **صاحب الإعلان:** <@${userId}> (ID: \`${userId}\`)\n` +
                        ` **اسم الروم:** \`${approveSess.roomName || '—'}\`\n` +
                        ` **الروم:** ${adsChannel}\n` +
                        ` **نوع الروم:** ${ROOM_TYPES[approveSess.roomType] ? ROOM_TYPES[approveSess.roomType].label : '—'}\n` +
                        ` **المدة:** ${durationObj ? durationObj.label : '3 أيام'}\n` +
                        ` **المنشن:** ${MENTION_TYPES[approveSess.mentionType] ? MENTION_TYPES[approveSess.mentionType].label : '—'}\n` +
                        ` **منشنات إضافية:** ${approveSess.extraMentionCount ? `${approveSess.extraMentionCount} × ${extType ? extType.label : '—'}` : 'لا'}\n` +
                        ` **قيفاواي:** ${approveSess.hasGiveaway ? `نعم — ${approveSess.giveawayAmount} — ${approveSess.giveawayWinners} فائز` : 'لا'}\n` +
                        ` **Greet:** ${approveSess.greetDays ? `${approveSess.greetDays} يوم` : 'لا'}\n` +
                        ` **المبلغ المدفوع:** ${tax.toLocaleString()} كريدت\n` +
                        ` **وقت الموافقة:** <t:${Math.floor(Date.now() / 1000)}:F>`
                    )
                    .setColor(settings.لون_الامبيد || '#0099ff');

                await logCh.send({ embeds: [logEmbed], components: [rowLog] });
            }

            pendingAds.delete(userId);
            removeSessionFromFile(userId);
            return;
        }

        if (interaction.customId.startsWith('ads_reject_')) {
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) && !interaction.member.roles.cache.has(settings.Admins.DiscordLeder)) {
                return interaction.reply({ content: ' لا تمتلك صلاحية رفض الإعلانات.', ephemeral: true });
            }

            const parts = interaction.customId.split('_');
            const userId = parts[2];
            const ticketChannelId = parts[3];

            clearAdWritten(userId);

            const ticketChannel = interaction.guild.channels.cache.get(ticketChannelId);
            if (ticketChannel) {                const rewriteRow = new MessageActionRow().addComponents(
                    new MessageButton()
                        .setCustomId('ads_write_ad_content')
                        .setLabel(' إعادة كتابة الإعلان')
                        .setStyle('PRIMARY')
                );

                await ticketChannel.send({
                    content: `<@${userId}>`,
                    embeds: [
                        new MessageEmbed()
                            .setColor('RED')
                            .setTitle(' تم رفض إعلانك')
                            .setDescription(
                                `عزيزي المُعلِن، تم رفض إعلانك من قِبَل الإدارة.\n\n` +
                                `يرجى مراجعة معايير الإعلانات وإعادة كتابة إعلانك بما يتوافق مع سياسة السيرفر.`
                            )
                    ],
                    components: [rewriteRow]
                });
            }

            await interaction.update({
                embeds: [
                    new MessageEmbed()
                        .setColor('RED')
                        .setTitle(' تم رفض الإعلان')
                        .setDescription(`تم رفض إعلان المستخدم <@${userId}> وتم إشعاره.`)
                ],
                components: []
            });
            return;
        }

        if (interaction.customId.startsWith('ads_info_')) {
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) && !interaction.member.roles.cache.has(settings.Admins.DiscordLeder)) {
                return interaction.reply({ content: ' لا تمتلك صلاحية الاستعلام.', ephemeral: true });
            }
            const userId = interaction.customId.split('_')[2];
            const infoSess = getSession(userId);
            const durationObj = DURATION_OPTIONS.find(d => d.value === infoSess.duration);
            const extType = infoSess.extraMentionType ? EXTRA_MENTION_TYPES[infoSess.extraMentionType] : null;
            const total = calcTotal(infoSess);
            const tax = calcTax(total);

            return interaction.reply({
                embeds: [
                    new MessageEmbed()
                        .setTitle(' معلومات الإعلان')
                        .setColor(settings.لون_الامبيد)                        .setDescription(
                            ` **صاحب الإعلان:** <@${userId}> (ID: \`${userId}\`)\n` +
                            ` **اسم الروم:** \`${infoSess.roomName || '—'}\`\n` +
                            ` **نوع الروم:** ${ROOM_TYPES[infoSess.roomType] ? ROOM_TYPES[infoSess.roomType].label : '—'}\n` +
                            ` **المدة:** ${durationObj ? durationObj.label : '—'}\n` +
                            ` **المنشن:** ${MENTION_TYPES[infoSess.mentionType] ? MENTION_TYPES[infoSess.mentionType].label : '—'}\n` +
                            ` **منشنات إضافية:** ${infoSess.extraMentionCount ? `${infoSess.extraMentionCount} × ${extType ? extType.label : '—'}` : 'لا'}\n` +
                            ` **قيفاواي:** ${infoSess.hasGiveaway ? `نعم — ${infoSess.giveawayAmount} — ${infoSess.giveawayWinners} فائز` : 'لا'}\n` +
                            ` **Greet:** ${infoSess.greetDays ? `${infoSess.greetDays} يوم` : 'لا'}\n` +
                            ` **موعد النشر:** ${infoSess.scheduledTime || 'فوري'}\n` +
                            ` **المبلغ الإجمالي:** ${tax.toLocaleString()} كريدت`
                        )
                ],
                ephemeral: true
            });
        }

        if (interaction.customId.startsWith('del_rad_')) {
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) && !interaction.member.roles.cache.has(settings.Admins.DiscordLeder)) {
                return interaction.reply({ content: ' لا تمتلك صلاحية حذف الأرومة.', ephemeral: true });
            }
            const chId = interaction.customId.split('_')[2];
            const ch = interaction.guild.channels.cache.get(chId);
            if (ch) {
                await ch.delete().catch(() => {});
                removeRoomRecord(chId);
                return interaction.reply({ content: ' تم حذف روم الإعلان بنجاح.', ephemeral: true });
            }
            return interaction.reply({ content: ' لم أتمكن من العثور على الروم أو تم حذفه مسبقاً.', ephemeral: true });
        }

        if (interaction.customId.startsWith('info_rad_')) {
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) && !interaction.member.roles.cache.has(settings.Admins.DiscordLeder)) {
                return interaction.reply({ content: ' لا تمتلك صلاحية الاستعلام.', ephemeral: true });
            }
            const userId = interaction.customId.split('_')[2];
            return interaction.reply({ content: ` هذا الإعلان يتبع للمستخدم: <@${userId}> (ID: \`${userId}\`)`, ephemeral: true });
        }
    }
});

async function showExtraOptionsStep(interaction) {
    const extraSess = getSession(interaction.user.id);
    const durationObj = DURATION_OPTIONS.find(d => d.value === extraSess.duration);
    const mentionObj = MENTION_TYPES[extraSess.mentionType];

    const extraRow = new MessageActionRow().addComponents(
        new MessageSelectMenu()
            .setCustomId('ads_extra_options_select')
            .setPlaceholder('اختر الإضافات (يمكن اختيار أكثر من واحدة)')            .setMinValues(1)
            .setMaxValues(3)
            .addOptions([
                {
                    label: 'خاصية Greet',
                    description: `عند دخول أي عضو يُرسل منشن في رومك — ${GREET_PRICE_PER_DAY.toLocaleString()} كريدت/يوم`,
                    value: 'greet',
                    emoji: ''
                },
                {
                    label: 'منشنات إضافية مجدولة',
                    description: 'منشن تلقائي كل يومين طوال فترة الإعلان',
                    value: 'extra_mention',
                    emoji: '<:emoji_6:1503409260334284928>'
                },
                {
                    label: 'لا شكراً — الانتقال للجدولة والدفع',
                    description: 'المتابعة بدون إضافات',
                    value: 'skip',
                    emoji: '<:emoji_33:1503404310355247295>'
                }
            ])
    );

    const backRow = new MessageActionRow().addComponents(
        new MessageButton().setCustomId('ads_back_main').setLabel('إلغاء العملية').setStyle('DANGER')
    );

    const embed = new MessageEmbed()
        .setTitle(' الإضافات الاختيارية')
        .setColor(settings.لون_الامبيد)
        .setDescription(
            ` **نوع الروم:** ${ROOM_TYPES[extraSess.roomType] ? ROOM_TYPES[extraSess.roomType].label : ''}\n` +
            ` **المدة:** ${durationObj ? durationObj.label : ''}\n` +
            ` **المنشن:** ${mentionObj ? mentionObj.label : ''}\n` +
            (extraSess.hasGiveaway ? ` **قيفاواي:** جائزة ${extraSess.giveawayAmount} — ${extraSess.giveawayWinners} فائز\n` : '') +
            `\n━━━━━━━━━━━━━━━━━━━━━━\n` +
            `**هل تودّ إضافة ميّزات إضافية لإعلانك؟**\n\n` +
            ` **خاصية Greet** — عند دخول أي عضو جديد للسيرفر يُرسَل منشن له في قناة إعلانك تلقائياً ثم يُحذف بعد 3 ثواني\n` +
            `   ┗  ${GREET_PRICE_PER_DAY.toLocaleString()} كريدت/يوم — الحد الأقصى: ${MAX_GREET_DAYS} يوم\n\n` +
            ` **منشنات إضافية مجدولة** — يُرسَل منشن تلقائياً كل يومين للإبقاء على تفاعل أعضائك\n` +
            `   ┗  ${EXTRA_MENTION_TYPES.everyone.pricePerMention.toLocaleString()} كريدت/منشن (ايفري) أو ${EXTRA_MENTION_TYPES.here.pricePerMention.toLocaleString()} (هير)\n\n` +
            ` يمكنك اختيار كلتا الإضافتين معاً`
        );

    await interaction.update({ embeds: [embed], components: [extraRow, backRow] });
}

async function processNextExtraOption(interaction, fromSubStep = false) {
    const procSess = getSession(interaction.user.id);    const queue = procSess.extraOptionsQueue || [];

    if (queue.length === 0) { await showScheduleStep(interaction); return; }

    let index = procSess.extraOptionIndex || 0;
    if (fromSubStep) index++;
    updateSession(interaction.user.id, { extraOptionIndex: index });

    if (index >= queue.length) { await showScheduleStep(interaction); return; }

    const nextOption = queue[index];

    if (nextOption === 'greet') {
        const greetSess = getSession(interaction.user.id);
        const durationObj = DURATION_OPTIONS.find(d => d.value === greetSess.duration);
        const maxDays = durationObj ? Math.min(MAX_GREET_DAYS, durationObj.days) : MAX_GREET_DAYS;

        const greetOptions = [];
        for (let i = 1; i <= maxDays; i++) {
            greetOptions.push({ label: `${i} يوم`, description: ` ${(i * GREET_PRICE_PER_DAY).toLocaleString()} كريدت`, value: String(i) });
        }

        const greetRow = new MessageActionRow().addComponents(
            new MessageSelectMenu().setCustomId('ads_greet_days_select').setPlaceholder('كم يوم تريد تفعيل Greet؟').addOptions(greetOptions)
        );

        const backRow = new MessageActionRow().addComponents(
            new MessageButton().setCustomId('ads_back_main').setLabel('إلغاء العملية').setStyle('DANGER')
        );

        await interaction.update({
            embeds: [new MessageEmbed().setTitle(' مدة خاصية Greet').setColor(settings.لون_الامبيد)
                .setDescription(
                    ` **نوع الروم:** ${ROOM_TYPES[greetSess.roomType]?.label || ''}\n` +
                    ` **مدة الإعلان:** ${durationObj?.label || ''}\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `**كم يوم تريد تفعيل خاصية Greet؟**\n\n` +
                    ` عند دخول أي عضو جديد يُرسَل له منشن تلقائياً ثم يُحذف بعد 3 ثواني.\n\n` +
                    ` **سعر اليوم الواحد:** ${GREET_PRICE_PER_DAY.toLocaleString()} كريدت\n` +
                    ` **الحد الأقصى:** ${MAX_GREET_DAYS} يوم`
                )],
            components: [greetRow, backRow]
        });

    } else if (nextOption === 'extra_mention') {
        const extMentionSess = getSession(interaction.user.id);
        const durationObj = DURATION_OPTIONS.find(d => d.value === extMentionSess.duration);

        const typeRow = new MessageActionRow().addComponents(
            new MessageSelectMenu().setCustomId('ads_extra_mention_type_select').setPlaceholder('اختر نوع المنشن الإضافي')                .addOptions([
                    { label: 'منشن ايفري (@everyone)', description: `${EXTRA_MENTION_TYPES.everyone.pricePerMention.toLocaleString()} كريدت لكل منشن`, value: 'everyone', emoji: '<:emoji_21:1503404165596975257>' },
                    { label: 'منشن هير (@here)', description: `${EXTRA_MENTION_TYPES.here.pricePerMention.toLocaleString()} كريدت لكل منشن`, value: 'here', emoji: '<:emoji_57:1503404346929582162>' }
                ])
        );

        const backRow = new MessageActionRow().addComponents(
            new MessageButton().setCustomId('ads_back_main').setLabel('إلغاء العملية').setStyle('DANGER')
        );

        await interaction.update({
            embeds: [new MessageEmbed().setTitle(' المنشنات الإضافية المجدولة').setColor(settings.لون_الامبيد)
                .setDescription(
                    ` **المدة:** ${durationObj?.label || ''}\n\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `**اختر نوع المنشن الإضافي:**\n\n` +
                    `يُرسَل المنشن تلقائياً كل يومين.\n\n` +
                    ` **@everyone** — ${EXTRA_MENTION_TYPES.everyone.pricePerMention.toLocaleString()} كريدت/منشن\n` +
                    ` **@here** — ${EXTRA_MENTION_TYPES.here.pricePerMention.toLocaleString()} كريدت/منشن`
                )],
            components: [typeRow, backRow]
        });
    }
}

async function showScheduleStep(interaction) {
    const schedSess = getSession(interaction.user.id);
    const total = calcTotal(schedSess);

    const scheduleRow = new MessageActionRow().addComponents(
        new MessageSelectMenu().setCustomId('ads_schedule_select').setPlaceholder('هل تريد جدولة موعد النشر؟')
            .addOptions([
                { label: 'نعم، أريد جدولة الإعلان', description: 'حدّد متى يُنشر إعلانك بعد موافقة الإدارة — مجاني', value: 'schedule', emoji: '' },
                { label: 'لا، نشر فوري', description: 'الانتقال لصفحة الدفع الآن', value: 'now', emoji: '' }
            ])
    );

    const backRow = new MessageActionRow().addComponents(
        new MessageButton().setCustomId('ads_back_main').setLabel('إلغاء العملية').setStyle('DANGER')
    );

    await interaction.update({
        embeds: [new MessageEmbed().setTitle(' جدولة موعد النشر').setColor(settings.لون_الامبيد)
            .setDescription(
                ` **الإجمالي حتى الآن:** ${total.toLocaleString()} كريدت\n\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `**هل تريد جدولة موعد نشر إعلانك؟**\n\n` +
                ` **الجدولة مجانية تماماً!**\n\n` +
                `يدعم: \`d\` للأيام — \`h\` للساعات — \`w\` للأسابيع\n` +
                `مثال: \`2d\` = يومين | \`6h\` = 6 ساعات | \`1w\` = أسبوع`            )],
        components: [scheduleRow, backRow]
    });
}

async function showPaymentStep(interaction) {
    const paySess = getSession(interaction.user.id);
    const total = calcTotal(paySess);
    const tax = calcTax(total);
    const transferCode = `#credit ${settings.BankID} ${tax}`;
    const embed = buildSummaryEmbed(paySess, interaction.guild);

    const actionRow = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`ads_copy_transfer_${Buffer.from(transferCode).toString('base64')}`)
            .setLabel(' نسخ أمر التحويل')
            .setStyle('SUCCESS'),
        new MessageButton()
            .setCustomId('ads_back_main')
            .setLabel('إلغاء العملية')
            .setStyle('DANGER')
    );

    await interaction.editReply({ embeds: [embed], components: [actionRow] });

    const filter = m => {
    if (m.author.id !== settings.Probot) return false;
    const content = m.content;
    const isTransfer = content.includes(':moneybag:') || content.includes('تحويل');
    const hasBank = content.includes(settings.BankID);
    const hasUser = content.includes(interaction.user.username) || content.includes(interaction.user.id) || content.includes(`<@${interaction.user.id}>`);
    
    const tolerance = 1000;
    const numbers = content.match(/\d{3,}/g);
    if (!numbers) return false;
    
    const hasPrice = numbers.some(numStr => {
        const num = parseInt(numStr.replace(/,/g, ''));
        const diff = Math.abs(num - tax);
        return diff <= tolerance;
    });
    
    return isTransfer && hasBank && hasUser && hasPrice;
};

let paymentReceived = false;

const collector = interaction.channel.createMessageCollector({ filter, max: 1, time: 300000 });

collector.on('collect', async () => {
    paymentReceived = true;
    collector.stop('payment_received');
});

    collector.on('end', async (collected, reason) => {
        if (reason !== 'payment_received' && collected.size === 0) {
            try {
                await interaction.editReply({
                    embeds: [new MessageEmbed()
                        .setColor('RED')                        .setTitle(' انتهت مهلة الدفع')
                        .setDescription(
                            `${interaction.user} انتهت المهلة المحددة للدفع (5 دقائق).\n\n` +
                            ` **لا تقم بإجراء التحويل الآن** فلن يُسجَّل.\n` +
                            `يمكنك البدء من جديد لإتمام عملية الشراء.`
                        )],
                    components: []
                });
            } catch (e) {}
            return;
        }

        if (!paymentReceived) return;

        try {
            const DataTicket = await dbTickets.get('Tickets_Support');
            const ExitData = DataTicket?.find(t => t.Ticket === interaction.channel.id);
            if (ExitData) {
                ExitData.Buys = ExitData.Buys ? ExitData.Buys + ', تم شراء إعلان روم خاص' : 'تم شراء إعلان روم خاص';
                await dbTickets.set('Tickets_Support', DataTicket);
            }
        } catch (dbErr) {}

        try {
            const extType = paySess.extraMentionType ? EXTRA_MENTION_TYPES[paySess.extraMentionType] : null;
            const durationObj = DURATION_OPTIONS.find(d => d.value === paySess.duration);
            await interaction.user.send({
                embeds: [
                    new MessageEmbed()
                        .setTitle(' فاتورة شراء إعلان روم خاص')
                        .setColor(settings.لون_الامبيد)
                        .setDescription(
                            ` **تم استلام دفعتك بنجاح!**\n\n` +
                            `━━━━━━━━━━━━━━━━━━━━━━\n` +
                            ` **المبلغ المدفوع:** ${tax.toLocaleString()} كريدت\n` +
                            ` **نوع الروم:** ${ROOM_TYPES[paySess.roomType]?.label || '—'}\n` +
                            ` **المدة:** ${durationObj?.label || '3 أيام'}\n` +
                            ` **المنشن:** ${MENTION_TYPES[paySess.mentionType]?.label || '—'}\n` +
                            ` **منشنات إضافية:** ${paySess.extraMentionCount ? `${paySess.extraMentionCount} × ${extType?.label || '—'}` : 'لا'}\n` +
                            ` **قيفاواي:** ${paySess.hasGiveaway ? `نعم — ${paySess.giveawayAmount} — ${paySess.giveawayWinners} فائز` : 'لا'}\n` +
                            ` **Greet:** ${paySess.greetDays ? `${paySess.greetDays} يوم` : 'لا'}\n` +
                            ` **موعد النشر:** ${paySess.scheduledTime || 'فوري'}\n` +
                            `━━━━━━━━━━━━━━━━━━━━━━\n` +
                            ` **وقت الدفع:** <t:${Math.floor(Date.now() / 1000)}:F>`
                        )
                ]
            });
        } catch (dmError) {}

        try {            const Log = interaction.guild.channels.cache.get(settings.Rooms.ReviewAds);
            if (Log) {
                const extType = paySess.extraMentionType ? EXTRA_MENTION_TYPES[paySess.extraMentionType] : null;
                const durationObj = DURATION_OPTIONS.find(d => d.value === paySess.duration);
                await Log.send({
                    embeds: [new MessageEmbed()
                        .setTitle(' دفعة واردة — إعلان روم خاص')
                        .setColor(settings.لون_الامبيد)
                        .setDescription(
                            ` **الشخص:** ${interaction.user} (ID: \`${interaction.user.id}\`)\n` +
                            ` **المبلغ المدفوع:** ${tax.toLocaleString()} كريدت\n` +
                            ` **نوع الروم:** ${ROOM_TYPES[paySess.roomType]?.label || '—'}\n` +
                            ` **المدة:** ${durationObj?.label || '3 أيام'}\n` +
                            ` **المنشن:** ${MENTION_TYPES[paySess.mentionType]?.label || '—'}\n` +
                            ` **منشنات إضافية:** ${paySess.extraMentionCount ? `${paySess.extraMentionCount} × ${extType?.label || '—'}` : 'لا'}\n` +
                            ` **قيفاواي:** ${paySess.hasGiveaway ? `نعم — ${paySess.giveawayAmount} — ${paySess.giveawayWinners} فائز` : 'لا'}\n` +
                            ` **Greet:** ${paySess.greetDays ? `${paySess.greetDays} يوم` : 'لا'}\n` +
                            ` **موعد النشر:** ${paySess.scheduledTime || 'فوري'}\n` +
                            ` **الوقت:** <t:${Math.floor(Date.now() / 1000)}:R>`
                        )]
                });
            }
        } catch (logErr) {}

        const writeAdButton = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId('ads_write_ad_content')
                .setLabel(' اضغط هنا لإدخال تفاصيل إعلانك')
                .setStyle('PRIMARY')
        );

        const successEmbed = new MessageEmbed()
            .setTitle(' تمت عملية الدفع بنجاح!')
            .setColor('GREEN')
            .setDescription(
                ` تم استلام دفعتك بنجاح!\n\n` +
                `━━━━━━━━━━━━━━━━━━━━━━\n` +
                `**اضغط الزر أدناه لإدخال تفاصيل إعلانك**\n` +
                ` بعد الإرسال، سيراجع فريق الإدارة إعلانك قبل النشر.`
            );

        try {
            await interaction.editReply({ embeds: [successEmbed], components: [writeAdButton] });
        } catch (e) {}
    });
}

async function showRadAdminExtraOptions(interaction, adminId) {
    const radSess = pendingRadSessions.get(adminId);
    const extraRow = new MessageActionRow().addComponents(
        new MessageSelectMenu()
            .setCustomId('rad_admin_extra_options')
            .setPlaceholder('اختر الإضافات')
            .setMinValues(1)
            .setMaxValues(3)
            .addOptions([
                { label: 'خاصية Greet', description: `${GREET_PRICE_PER_DAY.toLocaleString()} كريدت/يوم — مجاني للهدية`, value: 'greet', emoji: '' },
                { label: 'منشنات إضافية مجدولة', description: 'منشن تلقائي كل يومين', value: 'extra_mention', emoji: '<:emoji_6:1503409260334284928>' },
                { label: 'لا شكراً — متابعة', description: 'بدون إضافات', value: 'skip', emoji: '<:emoji_33:1503404310355247295>' }
            ])
    );

    const cancelRow = new MessageActionRow().addComponents(
        new MessageButton().setCustomId('rad_admin_cancel').setLabel('إلغاء').setStyle('DANGER')
    );

    const durationObj = DURATION_OPTIONS.find(d => d.value === radSess.duration);

    await interaction.editReply({
        embeds: [new MessageEmbed().setTitle(' الإضافات الاختيارية للهدية').setColor(settings.لون_الامبيد)
            .setDescription(
                ` **المستخدم:** <@${radSess.targetId}>\n` +
                ` **نوع الروم:** ${ROOM_TYPES[radSess.roomType]?.label}\n` +
                ` **المدة:** ${durationObj?.label}\n` +
                ` **المنشن:** ${MENTION_TYPES[radSess.mentionType]?.label}\n` +
                (radSess.hasGiveaway ? ` **قيفاواي:** ${radSess.giveawayAmount} — ${radSess.giveawayWinners} فائز\n` : '') +
                `\nاختر الإضافات أو تخطَّ:`
            )],
        components: [extraRow, cancelRow]
    });
}

async function processNextRadExtraOption(interaction, adminId, fromSubStep = false) {
    const radSess = pendingRadSessions.get(adminId);
    const queue = radSess.radExtraQueue || [];
    const index = radSess.radExtraIndex || 0;

    if (index >= queue.length) {
        await showRadAdminFinalStep(interaction, adminId);
        return;
    }

    const nextOption = queue[index];

    if (nextOption === 'greet') {
        const durationObj = DURATION_OPTIONS.find(d => d.value === radSess.duration);
        const maxDays = durationObj ? Math.min(MAX_GREET_DAYS, durationObj.days) : MAX_GREET_DAYS;

        const greetOptions = [];        for (let i = 1; i <= maxDays; i++) {
            greetOptions.push({ label: `${i} يوم`, description: `${(i * GREET_PRICE_PER_DAY).toLocaleString()} كريدت`, value: String(i) });
        }

        const greetRow = new MessageActionRow().addComponents(
            new MessageSelectMenu().setCustomId('rad_admin_greet_days').setPlaceholder('كم يوم Greet؟').addOptions(greetOptions)
        );
        const cancelRow = new MessageActionRow().addComponents(
            new MessageButton().setCustomId('rad_admin_cancel').setLabel('إلغاء').setStyle('DANGER')
        );

        await interaction.update({
            embeds: [new MessageEmbed().setTitle(' مدة خاصية Greet').setColor(settings.لون_الامبيد)
                .setDescription(`كم يوم تريد تفعيل Greet؟\n **الحد الأقصى:** ${MAX_GREET_DAYS} يوم`)],
            components: [greetRow, cancelRow]
        });

    } else if (nextOption === 'extra_mention') {
        const typeRow = new MessageActionRow().addComponents(
            new MessageSelectMenu().setCustomId('rad_admin_extra_mention_type').setPlaceholder('نوع المنشن الإضافي')
                .addOptions([
                    { label: 'منشن ايفري (@everyone)', value: 'everyone' },
                    { label: 'منشن هير (@here)', value: 'here' }
                ])
        );
        const cancelRow = new MessageActionRow().addComponents(
            new MessageButton().setCustomId('rad_admin_cancel').setLabel('إلغاء').setStyle('DANGER')
        );

        await interaction.update({
            embeds: [new MessageEmbed().setTitle(' نوع المنشن الإضافي').setColor(settings.لون_الامبيد)
                .setDescription('اختر نوع المنشن الإضافي المجدول:')],
            components: [typeRow, cancelRow]
        });
    }
}

async function showRadAdminFinalStep(interaction, adminId) {
    const radSess = pendingRadSessions.get(adminId);
    const durationObj = DURATION_OPTIONS.find(d => d.value === radSess.duration);
    const extType = radSess.extraMentionType ? EXTRA_MENTION_TYPES[radSess.extraMentionType] : null;

    const confirmRow = new MessageActionRow().addComponents(
        new MessageButton().setCustomId('rad_admin_confirm_post').setLabel(' إدخال محتوى الإعلان والنشر').setStyle('SUCCESS'),
        new MessageButton().setCustomId('rad_admin_cancel').setLabel('إلغاء').setStyle('DANGER')
    );

    const embed = new MessageEmbed()
        .setTitle(' ملخص الإعلان الهدية — تأكيد')
        .setColor(settings.لون_الامبيد)        .setDescription(
            `━━━━━━━━━━━━━━━━━━━━━━\n` +
            ` **المستخدم المستهدف:** <@${radSess.targetId}>\n` +
            ` **نوع الروم:** ${ROOM_TYPES[radSess.roomType]?.label || '—'}\n` +
            ` **المدة:** ${durationObj?.label || '3 أيام'}\n` +
            ` **المنشن الأساسي:** ${MENTION_TYPES[radSess.mentionType]?.label || '—'}\n` +
            ` **قيفاواي:** ${radSess.hasGiveaway ? `نعم — ${radSess.giveawayAmount} — ${radSess.giveawayWinners} فائز` : 'لا'}\n` +
            ` **Greet:** ${radSess.greetDays ? `${radSess.greetDays} يوم` : 'لا'}\n` +
            ` **منشنات إضافية:** ${radSess.extraMentionCount ? `${radSess.extraMentionCount} × ${extType?.label || '—'}` : 'لا'}\n` +
            `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `اضغط الزر لإدخال محتوى الإعلان واسم الروم ثم يُنشر فوراً.`
        );

    const updateMethod = interaction.deferred || interaction.replied ? 'editReply' : 'update';
    await interaction[updateMethod]({ embeds: [embed], components: [confirmRow] });
}
