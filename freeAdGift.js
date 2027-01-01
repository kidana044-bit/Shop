const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
    MessageActionRow,
    MessageButton,
    MessageEmbed,
    Modal,
    Permissions,
    TextInputComponent,
} = require('discord.js');
const { client, settings } = require('../../index');
const {
    getClaim,
    redeemClaim,
} = require('../../function/giveawayClaims');

const FREE_ADS_FILE = path.join(__dirname, '../../data/freeAds.json');
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TIMER_MS = 2 ** 31 - 1;
const expiryTimers = new Map();

function readStore() {
    if (!fs.existsSync(FREE_ADS_FILE)) return { orders: [] };
    const store = JSON.parse(fs.readFileSync(FREE_ADS_FILE, 'utf8'));
    if (!store || typeof store !== 'object' || Array.isArray(store)) {
        throw new Error('ملف الإعلانات المجانية غير صالح.');
    }
    if (!Array.isArray(store.orders)) store.orders = [];
    return store;
}

function saveStore(store) {
    fs.mkdirSync(path.dirname(FREE_ADS_FILE), { recursive: true });
    const temporaryFile = `${FREE_ADS_FILE}.tmp`;
    fs.writeFileSync(temporaryFile, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(temporaryFile, FREE_ADS_FILE);
}

function findOrder(orderId) {
    return readStore().orders.find(order => order.orderId === orderId) || null;
}

function saveOrder(updatedOrder) {
    const store = readStore();
    const index = store.orders.findIndex(order => order.orderId === updatedOrder.orderId);
    if (index === -1) store.orders.push(updatedOrder);
    else store.orders[index] = updatedOrder;
    saveStore(store);
}

function isStaff(member) {
    return Boolean(
        member?.permissions?.has(Permissions.FLAGS.ADMINISTRATOR) ||
        (settings.Admins?.DiscordLeder && member?.roles?.cache?.has(settings.Admins.DiscordLeder))
    );
}

function makeOrderId() {
    return `FA-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function cleanAdContent(value) {
    return String(value || '')
        .replace(/<@!?[0-9]+>/g, '')
        .replace(/<@&[0-9]+>/g, '')
        .replace(/@(everyone|here)/gi, '')
        .replace(/<a?:[a-zA-Z0-9_]+:[0-9]+>/g, '')
        .trim();
}

function cleanRoomName(value) {
    return String(value || '')
        .normalize('NFKC')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^a-zA-Z0-9_\-\u0600-\u06FF]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 90) || 'اعلان-مجاني';
}

function makeGiftEmbed(order) {
    return new MessageEmbed()
        .setColor('#08B9EF')
        .setTitle('إعلان مجاني جاهز')
        .setDescription(
            `تم تجهيز إعلان مجاني للعضو <@${order.userId}>.\n\n` +
            `**بواسطة:** <@${order.grantedBy}>\n` +
            '**المكان:** روم خاص\n' +
            '**المدة:** يوم واحد\n' +
            '**القيف:** بدون\n' +
            '**المنشن الإضافي:** بدون\n\n' +
            'اضغط على الزر بالأسفل، واكتب إعلانك واسم الروم. سيُرسل الإعلان لمراجعة الإدارة قبل النشر.'
        )
        .setFooter(`رقم الطلب: ${order.orderId}`)
        .setTimestamp();
}

function makeClaimButton(orderId, label = 'اضغط هنا لوضع إعلانك') {
    return new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`freead_submit_${orderId}`)
            .setLabel(label)
            .setStyle('PRIMARY')
    );
}

function makeReviewEmbed(order, status = 'pending') {
    const embed = new MessageEmbed()
        .setColor(status === 'pending' ? '#F1C40F' : status === 'approved' ? '#2ECC71' : '#E74C3C')
        .setTitle(
            status === 'pending'
                ? 'إعلان مجاني — بانتظار المراجعة'
                : status === 'approved'
                    ? 'تم قبول الإعلان المجاني'
                    : 'تم رفض الإعلان المجاني'
        )
        .setDescription(
            `**صاحب الإعلان:** <@${order.userId}> (\`${order.userId}\`)\n` +
            `**رقم الطلب:** \`${order.orderId}\`\n` +
            `**اسم الروم:** \`${order.roomName || '—'}\`\n` +
            `**المدة:** يوم واحد\n\n` +
            `**محتوى الإعلان:**\n${order.adContent || '—'}`
        )
        .setTimestamp();

    if (order.channelId) {
        embed.addField('رابط الإعلان', `https://discord.com/channels/${order.guildId}/${order.channelId}`);
    }
    return embed;
}

function makeReviewButtons(orderId) {
    return new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`freead_approve_${orderId}`)
            .setLabel('قبول ونشر')
            .setStyle('SUCCESS'),
        new MessageButton()
            .setCustomId(`freead_reject_${orderId}`)
            .setLabel('رفض')
            .setStyle('DANGER')
    );
}

function scheduleExpiry(order) {
    const previousTimer = expiryTimers.get(order.orderId);
    if (previousTimer) clearTimeout(previousTimer);
    if (order.status !== 'approved' || !order.expiresAt || !order.channelId) return;

    const delay = Math.min(Math.max(order.expiresAt - Date.now(), 0), MAX_TIMER_MS);
    const timer = setTimeout(async () => {
        if (Date.now() < order.expiresAt) {
            scheduleExpiry(order);
            return;
        }

        try {
            const guild = client.guilds.cache.get(order.guildId) ||
                await client.guilds.fetch(order.guildId);
            const channel = guild.channels.cache.get(order.channelId) ||
                await guild.channels.fetch(order.channelId).catch(() => null);
            if (channel) await channel.delete('انتهت مدة الإعلان المجاني');
            const current = findOrder(order.orderId);
            if (current) {
                current.status = 'expired';
                current.expiredAt = Date.now();
                saveOrder(current);
            }
        } catch (error) {
            console.error(`[free-ad] تعذر حذف روم الطلب ${order.orderId}:`, error.message);
        } finally {
            expiryTimers.delete(order.orderId);
        }
    }, delay);

    expiryTimers.set(order.orderId, timer);
}

async function fetchChannel(guild, channelId) {
    if (!channelId) return null;
    return guild.channels.cache.get(channelId) ||
        await guild.channels.fetch(channelId).catch(() => null);
}

async function sendTicketUpdate(order, payload) {
    if (!order.ticketChannelId) return;
    const guild = client.guilds.cache.get(order.guildId);
    if (!guild) return;
    const channel = await fetchChannel(guild, order.ticketChannelId);
    if (channel?.send) await channel.send(payload).catch(() => {});
}

function makePublishedEmbed(order) {
    return new MessageEmbed()
        .setColor('#2ECC71')
        .setTitle('تم قبول إعلانك ونشره بنجاح')
        .setDescription(
            `تهانينا <@${order.userId}>، تم قبول إعلانك.\n\n` +
            '**نوع الإعلان:** روم خاص\n' +
            `**رقم الطلب:** \`${order.orderId}\`\n` +
            `**رابط الإعلان:** [اضغط هنا](https://discord.com/channels/${order.guildId}/${order.channelId}/${order.adMessageId})\n` +
            `**ينتهي:** <t:${Math.floor(order.expiresAt / 1000)}:R>\n\n` +
            'هل أعجبتك الخدمة؟'
        )
        .setFooter('Dexter $')
        .setTimestamp();
}

function makeRatingButtons(orderId) {
    return new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`freead_rate_${orderId}_yes`)
            .setLabel('راضي جداً')
            .setStyle('PRIMARY'),
        new MessageButton()
            .setCustomId(`freead_rate_${orderId}_no`)
            .setLabel('غير راضي')
            .setStyle('SECONDARY')
    );
}

async function handleSubmitButton(interaction, orderId) {
    const order = findOrder(orderId);
    if (!order || order.status !== 'ready') {
        return interaction.reply({ content: 'هذا الطلب غير متاح للإرسال الآن.', ephemeral: true });
    }
    if (interaction.user.id !== order.userId) {
        return interaction.reply({ content: 'هذا الزر مخصص لصاحب الإعلان فقط.', ephemeral: true });
    }

    const modal = new Modal()
        .setCustomId(`freead_modal_${orderId}`)
        .setTitle('إتمام إعلانك المجاني');
    modal.addComponents(
        new MessageActionRow().addComponents(
            new TextInputComponent()
                .setCustomId('freead_content')
                .setLabel('محتوى الإعلان')
                .setPlaceholder('اكتب الإعلان بدون منشنات')
                .setRequired(true)
                .setMaxLength(1000)
                .setStyle('PARAGRAPH')
        ),
        new MessageActionRow().addComponents(
            new TextInputComponent()
                .setCustomId('freead_room_name')
                .setLabel('اسم الروم')
                .setPlaceholder('اكتب اسم الروم المطلوب')
                .setRequired(true)
                .setMaxLength(90)
                .setStyle('SHORT')
        )
    );
    return interaction.showModal(modal);
}

async function handleSubmitModal(interaction, orderId) {
    const order = findOrder(orderId);
    if (!order || order.status !== 'ready' || interaction.user.id !== order.userId) {
        return interaction.reply({ content: 'الطلب غير متاح لك أو انتهت صلاحيته.', ephemeral: true });
    }

    const adContent = cleanAdContent(interaction.fields.getTextInputValue('freead_content'));
    const roomName = cleanRoomName(interaction.fields.getTextInputValue('freead_room_name'));
    if (!adContent) {
        return interaction.reply({ content: 'اكتب محتوى الإعلان؛ لا يمكن إرسال إعلان فارغ.', ephemeral: true });
    }

    const reviewChannel = await fetchChannel(interaction.guild, settings.Rooms?.ReviewAds);
    if (!reviewChannel?.send) {
        return interaction.reply({
            content: 'روم مراجعة الإعلانات غير مضبوط أو لا يستطيع البوت الوصول إليه. تواصل مع الإدارة.',
            ephemeral: true,
        });
    }

    order.adContent = adContent;
    order.roomName = roomName;
    order.status = 'pending_review';
    order.submittedAt = Date.now();
    order.reviewChannelId = reviewChannel.id;

    const reviewMessage = await reviewChannel.send({
        embeds: [makeReviewEmbed(order)],
        components: [makeReviewButtons(order.orderId)],
        allowedMentions: { users: [order.userId] },
    });
    order.reviewMessageId = reviewMessage.id;
    saveOrder(order);

    await interaction.reply({
        content: 'تم إرسال إعلانك إلى الإدارة للمراجعة. ستصلك رسالة عند القبول أو الرفض.',
        ephemeral: true,
    });
    await sendTicketUpdate(order, {
        content: `<@${order.userId}>`,
        embeds: [
            new MessageEmbed()
                .setColor('#F1C40F')
                .setTitle('تم إرسال إعلانك للمراجعة')
                .setDescription('أُرسل إعلانك إلى فريق الإدارة. انتظر حتى تتم الموافقة عليه.')
                .setFooter(`رقم الطلب: ${order.orderId}`),
        ],
        allowedMentions: { users: [order.userId] },
    });
}

async function handleApprove(interaction, orderId) {
    if (!isStaff(interaction.member)) {
        return interaction.reply({ content: 'لا تملك صلاحية قبول الإعلانات.', ephemeral: true });
    }
    const order = findOrder(orderId);
    if (!order || order.status !== 'pending_review') {
        return interaction.reply({ content: 'هذا الإعلان لم يعد بانتظار المراجعة.', ephemeral: true });
    }
    if (order.guildId !== interaction.guildId) {
        return interaction.reply({ content: 'هذا الطلب تابع لسيرفر آخر.', ephemeral: true });
    }

    await interaction.deferUpdate();
    order.status = 'publishing';
    order.reviewedBy = interaction.user.id;
    saveOrder(order);

    let adChannel;
    try {
        const parent = await fetchChannel(interaction.guild, settings.Rooms?.Adsrooms);
        adChannel = await interaction.guild.channels.create(order.roomName || 'اعلان-مجاني', {
            type: 'GUILD_TEXT',
            ...(parent?.type === 'GUILD_CATEGORY' ? { parent: parent.id } : {}),
            permissionOverwrites: [
                {
                    id: interaction.guild.roles.everyone.id,
                    deny: ['SEND_MESSAGES', 'MANAGE_CHANNELS'],
                },
            ],
        });

        order.channelId = adChannel.id;
        order.expiresAt = Date.now() + DAY_MS;
        saveOrder(order);

        const adMessage = await adChannel.send({
            content: order.adContent,
            allowedMentions: { parse: [] },
        });
        order.adMessageId = adMessage.id;
        order.status = 'approved';
        order.approvedAt = Date.now();
        saveOrder(order);
        scheduleExpiry(order);

        await interaction.editReply({
            embeds: [makeReviewEmbed(order, 'approved')],
            components: [],
        });

        const user = await client.users.fetch(order.userId).catch(() => null);
        if (user) {
            await user.send({
                embeds: [makePublishedEmbed(order)],
                components: [makeRatingButtons(order.orderId)],
                allowedMentions: { users: [order.userId] },
            }).catch(error => {
                console.warn(`[free-ad] تعذر إرسال رسالة خاصة للطلب ${order.orderId}:`, error.message);
            });
        }

        await sendTicketUpdate(order, {
            content: `<@${order.userId}>`,
            embeds: [makePublishedEmbed(order)],
            allowedMentions: { users: [order.userId] },
        });
    } catch (error) {
        console.error(`[free-ad] تعذر نشر الطلب ${order.orderId}:`, error);
        if (adChannel) await adChannel.delete('فشل نشر الإعلان المجاني').catch(() => {});
        order.channelId = null;
        order.adMessageId = null;
        order.expiresAt = null;
        order.status = 'pending_review';
        saveOrder(order);
        await interaction.editReply({
            content: 'تعذر نشر الإعلان. بقي الطلب في قائمة المراجعة؛ تحقق من صلاحيات البوت وحاول مرة أخرى.',
            components: [makeReviewButtons(order.orderId)],
        }).catch(() => {});
    }
}

async function handleReject(interaction, orderId) {
    if (!isStaff(interaction.member)) {
        return interaction.reply({ content: 'لا تملك صلاحية رفض الإعلانات.', ephemeral: true });
    }
    const order = findOrder(orderId);
    if (!order || order.status !== 'pending_review') {
        return interaction.reply({ content: 'هذا الإعلان لم يعد بانتظار المراجعة.', ephemeral: true });
    }
    if (order.guildId !== interaction.guildId) {
        return interaction.reply({ content: 'هذا الطلب تابع لسيرفر آخر.', ephemeral: true });
    }

    order.status = 'ready';
    order.adContent = null;
    order.roomName = null;
    order.reviewedBy = interaction.user.id;
    order.reviewMessageId = null;
    order.reviewChannelId = null;
    saveOrder(order);

    await interaction.update({
        embeds: [makeReviewEmbed({ ...order, adContent: 'أُعيد الطلب للمستخدم لإعادة كتابة الإعلان.' }, 'rejected')],
        components: [],
    });
    await sendTicketUpdate(order, {
        content: `<@${order.userId}>`,
        embeds: [
            new MessageEmbed()
                .setColor('#E74C3C')
                .setTitle('يرجى تعديل إعلانك وإعادة إرساله')
                .setDescription('لم يُقبل الإعلان بصيغته الحالية. استخدم الزر أدناه لإعادة كتابة المحتوى واسم الروم.'),
        ],
        components: [makeClaimButton(order.orderId, 'إعادة كتابة الإعلان')],
        allowedMentions: { users: [order.userId] },
    });
}

async function handleRating(interaction, orderId, value) {
    const order = findOrder(orderId);
    if (!order || order.status !== 'approved' || interaction.user.id !== order.userId) {
        return interaction.reply({ content: 'هذا التقييم غير متاح لك.', ephemeral: true });
    }
    if (order.rating) {
        return interaction.reply({ content: 'تم تسجيل تقييمك مسبقًا، شكرًا لك.', ephemeral: true });
    }

    order.rating = value === 'yes' ? 'راضي جداً' : 'غير راضي';
    order.ratedAt = Date.now();
    saveOrder(order);
    return interaction.update({
        embeds: [
            makePublishedEmbed(order).setDescription(
                makePublishedEmbed(order).description + `\n\nتم تسجيل تقييمك: **${order.rating}**. شكرًا لك.`
            ),
        ],
        components: [],
    });
}

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild || !message.member) return;
    const prefix = settings.prefix || '$';
    const command = `${prefix}rad`;
    const content = message.content.trim();
    if (content !== command && !content.startsWith(`${command} `)) return;

    if (!isStaff(message.member)) {
        return message.reply('هذا الأمر متاح للإدارة فقط.');
    }

    const targetId = message.mentions.members.first()?.id ||
        message.content.split(/\s+/)[1]?.replace(/[<@!>]/g, '');
    if (!targetId || !/^\d{15,22}$/.test(targetId)) {
        return message.reply(`الاستخدام: \`${command} @العضو [كود الجائزة]\``);
    }
    const target = message.guild.members.cache.get(targetId) ||
        await message.guild.members.fetch(targetId).catch(() => null);
    if (!target) return message.reply('لم أجد العضو في هذا السيرفر.');

    const args = message.content.trim().split(/\s+/);
    const claimCode = args[2] || null;
    let claim = null;
    if (claimCode) {
        claim = getClaim(claimCode);
        if (
            !claim ||
            claim.status !== 'issued' ||
            claim.guildId !== message.guild.id ||
            claim.userId !== target.id ||
            !/(روم|إعلان|اعلان)/i.test(claim.prize || '')
        ) {
            return message.reply('كود الجائزة غير صالح لهذا العضو أو لا يتضمن إعلانًا/رومًا مجانيًا.');
        }
    }

    const store = readStore();
    const existing = store.orders.find(order =>
        order.guildId === message.guild.id &&
        order.userId === target.id &&
        ['ready', 'pending_review', 'publishing'].includes(order.status)
    );
    if (existing) {
        return message.reply(`لدى هذا العضو طلب إعلان مجاني قائم بالفعل. رقم الطلب: \`${existing.orderId}\`.`);
    }

    const order = {
        orderId: makeOrderId(),
        guildId: message.guild.id,
        userId: target.id,
        userTag: target.user.tag,
        grantedBy: message.author.id,
        ticketChannelId: message.channel.id,
        status: 'ready',
        roomType: 'private',
        durationDays: 1,
        mentionType: 'none',
        hasGiveaway: false,
        createdAt: Date.now(),
        ...(claim ? { claimCode: claim.code, prize: claim.prize } : {}),
    };
    store.orders.push(order);
    saveStore(store);

    let card;
    try {
        card = await message.channel.send({
            content: `${target}`,
            embeds: [makeGiftEmbed(order)],
            components: [makeClaimButton(order.orderId)],
            allowedMentions: { users: [target.id] },
        });
    } catch (error) {
        store.orders = store.orders.filter(item => item.orderId !== order.orderId);
        saveStore(store);
        console.error('[free-ad] تعذر إرسال بطاقة الإعلان المجاني:', error);
        return message.reply('تعذر إرسال بطاقة الإعلان. تأكد من صلاحية البوت لإرسال الرسائل والإيمبدات.');
    }

    order.cardMessageId = card.id;
    saveOrder(order);
    if (claim) {
        const result = redeemClaim(claim.code, {
            guildId: message.guild.id,
            userId: target.id,
            orderId: order.orderId,
            adminId: message.author.id,
        });
        if (!result.ok) {
            order.status = 'cancelled';
            saveOrder(order);
            await card.edit({ content: '', components: [] }).catch(() => {});
            return message.reply('تعذر اعتماد كود الجائزة لأنه استُخدم للتو أو لم يعد صالحًا.');
        }
    }
});

client.on('interactionCreate', async interaction => {
    try {
        if (interaction.isButton()) {
            if (interaction.customId.startsWith('freead_submit_')) {
                return await handleSubmitButton(interaction, interaction.customId.slice('freead_submit_'.length));
            }
            if (interaction.customId.startsWith('freead_approve_')) {
                return await handleApprove(interaction, interaction.customId.slice('freead_approve_'.length));
            }
            if (interaction.customId.startsWith('freead_reject_')) {
                return await handleReject(interaction, interaction.customId.slice('freead_reject_'.length));
            }
            const ratingMatch = interaction.customId.match(/^freead_rate_(.+)_(yes|no)$/);
            if (ratingMatch) return await handleRating(interaction, ratingMatch[1], ratingMatch[2]);
        }

        if (interaction.isModalSubmit() && interaction.customId.startsWith('freead_modal_')) {
            return await handleSubmitModal(interaction, interaction.customId.slice('freead_modal_'.length));
        }
    } catch (error) {
        console.error('[free-ad] تعذر إكمال التفاعل:', error);
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({
                content: 'حدث خطأ أثناء معالجة الإعلان. أبلغ الإدارة مع رقم الطلب إن وجد.',
                ephemeral: true,
            }).catch(() => {});
        }
    }
});

client.once('ready', () => {
    try {
        for (const order of readStore().orders) scheduleExpiry(order);
    } catch (error) {
        console.error('[free-ad] تعذر استعادة مواعيد انتهاء الإعلانات:', error);
    }
});
