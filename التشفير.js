const { MessageActionRow, MessageSelectMenu, Modal, MessageEmbed, MessageButton, TextInputComponent } = require('discord.js');
const { client, db, dbpoint, settings } = require('../../index');
const Roles = require('../../config/Roles');
const { createEmbed } = require('../../function/function/Embed');
const isGuildOwner = require('../../function/isGuildOwner');
const { getServerLine, saveServerLine } = require('../../function/serverSetupConfig');
const {
    SALES_CATEGORY_KEY,
    SALES_FALLBACK_KEY,
    STATUS_CHANNEL_KEY,
    getConfiguredSalesRooms,
    invalidateSalesRoomsCache,
    incrementSalesPostPoints,
    upsertStatusMessage,
} = require('../../function/sellerRoomMaintenance');
const fs = require('fs');
const path = require('path');
const PRIVATE_ROOMS_PATH = path.join(__dirname, '../../data/privateRooms.json');
const SALES_POST_ROOM_CACHE_TTL_MS = 5000;
const salesPostRoomCache = new Map();
const publisherWebhookCache = new Map();
let privateRoomsFileCache = { mtimeMs: -1, roomIds: [] };

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild) return;
    if (message.content == `${settings.prefix}setup-tashfer`){
     if (!await isGuildOwner(message.guild, message.author.id)) {
        return message.reply('إعداد لوحة التشفير متاح لمالك السيرفر فقط.');
     }


        const embed = createEmbed({
            interaction : message , 
            title : `تشفير ديكستر`, 
            description : `**لتشفير منشورك يرجى ضغط الزر وضع منشورك**`, 
            image : settings.ServerInfo.tashfer
        })

        const buttons = new MessageActionRow().addComponents(
            new MessageButton()
            .setCustomId('Tashfeer')
            .setLabel('شفر منشورك الان')
            .setStyle('SECONDARY'), 
        )

        await message.delete()
        await message.channel.send({embeds : [embed ], components : [buttons]})


    }
})
const wordReplacements = {
    
    "طرق": "طـrق",
    "كريدت": "كـrيدت",
    "نيترو": "نـiترو",
    "بوستات": "بـoستات",
    "ديسكورد": "ديسـkورد",
    "كاش": "كـaش",
    "فلوس": "فلـws",
    "مصري": "مصـrي",
    "مطلوب": "مطلـwb",
    "بروجكت": "بروجـkت",
    "بروجكتات": "بروجكـtات",
    "سيرفرات": "سـrفرات",
    "حسابات": "حسـaبات",
    "عروض": "عـrوض",
    "متوفر": "متـvفر",
    "بيع": "بيـ3",
    "شراء": "شرaء",
    "ضمان": "ضمـaن",
    "رخيص": "رخيـs",
    "تسليم": "تسـlيم",
    "فوري": "فوrي",
    "دفع": "دفـ3",
    "ستور": "ستـoر",
    "ألعاب": "ألـ3اب",
    "نقاط": "نقـaط",
    "تفعيل": "تفعـiل",
    "كود": "كـoد",
    "متجر": "متـjر",
    "خصم": "خصـm",
    "هدية": "هدiة",
    "بوت": "بـoت",
    "تواصل": "توaصل",
    "دعم": "دعـm",
    "رصيد": "رصـiد",
    "فيزا": "فيـzا",
    "بنك": "بنـk",
    "تحويل": "تحـwيل",
    "مضمون": "مضـmون",
    "ثقة": "ثقـ3",
    "دائم": "داm",
    "اشتراك": "اشتـrاك",
    "برو": "بـrو",
    "بلس": "بلـs",
    "خاص": "خاs",
    "عام": "عاm",
    "سريع": "سرiع",
    "قوي": "قوi",
    "حصري": "حصـrي",
    "جديد": "جـdيد",
    "سعر": "سعـr",
    "مميز": "ممـiز",
    "تيك": "تيـk",
    "انستا": "انسـtا",
    "برامج": "برaمج",
    "خدمات": "خدmات",
    "طلب": "طلـb",
    "شحن": "شـhن",
    "رصيد": "رصـiد",
    "بينس": "بيـns",
    "باي": "بـay",
    "بال": "بـal",
    "كاش": "كـaش",
    "فودافون": "فوداfون",
    "اتصالات": "اتصـalat",
    "اورنج": "اورنـj",
    "وي": "wي",
    "تيكتوك": "تيكـtok",
    "متابعين": "متابـ3ين",
    "لايكات": "لايكـat",
    "مشاهدات": "مشاهـdat",
    "تفاعل": "تفا3ـl",
    "حقيقي": "حقيـqi",
    "عربي": "عرbـي",
    "اجنبي": "اجنـbi",
    "تزويد": "تزوiد",
    "نصب": "نـsb",
    "هاك": "هـak",
    "سحب": "سـhب",
    "تخمين": "تخـmin",
    "ثغرة": "ثغـra",
    "داتا": "داtا",
    "ملفات": "ملـfat",
    "سورس": "سوrs",
    "كود": "كـod",
    "برمجة": "برمـja",
    "تطوير": "تطـwir",
    "مصمم": "مصـmm",
    "لوجو": "لوjو",
    "بنر": "بنـr",
    "هوية": "هوya",
    "فوتوشوب": "فوتوshوب",
    "مونتاج": "مونتـaj",
    "فيديو": "فيديo",
    "اعلان": "اعـlan",
    "ترويج": "تروij",
    "ممول": "مموl",
    "فيزا": "vيزا",
    "وهمي": "وهـmi",
    "ارقام": "ارقاm",
    "تليجرام": "تليـgram",
    "جروبات": "جروbat",
    "قنوات": "قنوat",
    "تمويل": "تموil",
    "نشر": "نشـr",
    "تفاعل": "تفا3ل",
    "هدية": "هدya",
    "جواهر": "جواهr",
    "شدات": "شداt",
    "بجي": "بـgي",
    "فري": "فـri",
    "فاير": "فايـr",
    "كلاش": "كلاsh",
    "رويال": "رويـal",
    "كونكر": "كونكr",
    "مباريات": "مبارياt",
    "بث": "بـth",
    "مباشر": "مباshر",
    "نت": "نـt",
    "مجاني": "مجاni",
    "بروكسي": "بروكسi",
    "سرية": "سـriة",
    "امان": "اماn",
    "حماية": "حماya",
    "اختراق": "اختـraq",
    "هكر": "هـkr",
    "تطبيقات": "تطبيـqat",
    "موقع": "موqع",
    "استضافة": "استضاfa",
    "دومين": "دوميn",
    "استلام": "استلاm",
    "شغال": "شغاl",
    "كفاءة": "كفاaة",
    "خبرة": "خبra",
    "سنة": "سـna",
    "شهر": "شهr",
    "اسبوع": "اسبو3",
    "يوم": "يوm",
    "ساعة": "سا3ة",
    "لحظي": "لحظi",
    "تلقائي": "تلقاi",
    "تجهيز": "تجهيz",
    "تعديل": "تعديl",
    "تصميم": "تصميm",
    "اصلي": "اصـli",
    "تقليد": "تقليd",
    "مستعمل": "مستعمl",
    "نظيف": "نظيf",
    "شحن": "شحn",
    "توصيل": "توصيl",
    "بلد": "بلd",
    "دولة": "دوla",
    "عالمي": "عالـmi",
    "محلي": "محـli",
    "بنكي": "بنكi",
    "الكتروني": "الكتروni",
    "رقمي": "رقـmi",
    "عملة": "عملـa",
    "دولار": "دولاr",
    "جنيه": "جنيh",
    "ريال": "رياl",
    "دينار": "ديناr",
    "يورو": "يورo",
    "بيتكوين": "بيتـkوين",
    "تعدين": "تعديn",
    "محفظة": "محفظa",
    "تداول": "تداوl",
    "استثمار": "استثماr",
    "ربح": "ربـh",
    "خسارة": "خساra",
    "كوبون": "كوبوn",
    "كاش باك": "كاش bاك",
    "توفير": "توفيr",
    "جملة": "جملـa",
    "قطاعي": "قطاعi",
    "كمية": "كميـa",
    "محدودة": "محدوda",
    "فرصة": "فرصـa",
    "الحق": "الحـq",
    "قبل": "قـbl",
    "نفاذ": "نفاdh",
    "الكمية": "الكميa",
    "مجان": "مجاn",
    "تخفيض": "تخفيdh",
    "مسابقة": "مسابـqa",
    "فوز": "فوz",
    "جائزة": "جائzة",
    "سحب": "سحb",
    "حظ": "حـz",
    "تخمين": "تخميn",
    "موزع": "موز3",
    "وكيل": "وكيl",
    "رسمي": "رسمi",
    "قناة": "قناa",
    "جروب": "جروb",
    "سيرفر": "سيرفr",
    "رتبة": "رتبـa",
    "ادارة": "اداراة",
    "برمجة": "برمجـa",
    "تطوير": "تطويr",
    "سكربت": "سكربـt",
    "اوامر": "اواmر",
    "حماية": "حمايـa",
    "لوحة": "لوحـa",
    "تحكم": "تحكm",
    "تواصل": "تواصl",
    "خاص": "خاs",
    "مفتوح": "مفتوh",
    "مغلق": "مغلq" , 
"حساب" : "7ساب",
"الحساب" : "ال7ساب",
"كريدت" : "كrrدت",
"كردت" : "كrدت",
"طرق" : "طrق",
"طريقه" : "طrيقه"   
    
};

const replacementPattern = new RegExp(
    Object.keys(wordReplacements)
        .sort((left, right) => right.length - left.length)
        .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|'),
    'gi'
);

function encryptText(text = '') {
    return String(text).replace(
        replacementPattern,
        match => wordReplacements[match.toLowerCase()] || match
    );
}

function encryptEmbedValue(value) {
    if (typeof value === 'string') return encryptText(value);
    if (Array.isArray(value)) return value.map(encryptEmbedValue);
    if (value && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value).map(([key, item]) => [key, encryptEmbedValue(item)])
        );
    }
    return value;
}

async function getSalesRoomIds(guildId) {
    const cached = salesPostRoomCache.get(guildId);
    if (cached && cached.expiresAt > Date.now()) return [...cached.roomIds];

    const guild = client.guilds.cache.get(guildId);
    const configuredRooms = await getConfiguredSalesRooms(guildId, guild);
    try {
        const { mtimeMs } = fs.statSync(PRIVATE_ROOMS_PATH);
        if (mtimeMs !== privateRoomsFileCache.mtimeMs) {
            const roomData = JSON.parse(fs.readFileSync(PRIVATE_ROOMS_PATH, 'utf8'));
            privateRoomsFileCache = {
                mtimeMs,
                roomIds: (Array.isArray(roomData.rooms) ? roomData.rooms : [])
                    .filter(room => room.active && room.channelId)
                    .map(room => room.channelId),
            };
        }
    } catch {
        if (privateRoomsFileCache.mtimeMs === -1) privateRoomsFileCache = { mtimeMs: 0, roomIds: [] };
    }

    const roomIds = [...new Set([
        ...configuredRooms,
        ...privateRoomsFileCache.roomIds,
    ])];
    salesPostRoomCache.set(guildId, {
        roomIds,
        expiresAt: Date.now() + SALES_POST_ROOM_CACHE_TTL_MS,
    });
    return roomIds;
}

function invalidateSalesPostRoomCache(guildId) {
    salesPostRoomCache.delete(guildId);
}

async function getPublisherWebhook(channel) {
    const cached = publisherWebhookCache.get(channel.id);
    if (cached) return cached;

    const pending = (async () => {
        const hooks = await channel.fetchWebhooks();
        let webhook = hooks.find(item => item.owner && item.owner.id === client.user.id);
        if (!webhook) {
            webhook = await channel.createWebhook('ناشر غرف البيع', {
                avatar: client.user.displayAvatarURL({ dynamic: true, format: 'png' }),
            });
        }
        return webhook;
    })();
    publisherWebhookCache.set(channel.id, pending);

    try {
        const webhook = await pending;
        publisherWebhookCache.set(channel.id, webhook);
        return webhook;
    } catch (error) {
        if (publisherWebhookCache.get(channel.id) === pending) publisherWebhookCache.delete(channel.id);
        throw error;
    }
}

async function sendPublisherWebhook(channel, payload) {
    const webhook = await getPublisherWebhook(channel);
    try {
        return await webhook.send(payload);
    } catch (error) {
        publisherWebhookCache.delete(channel.id);
        if ([10015, 50027].includes(Number(error.code))) {
            const refreshedWebhook = await getPublisherWebhook(channel);
            return refreshedWebhook.send(payload);
        }
        throw error;
    }
}

function splitPost(text, limit = 1900) {
    if (!text) return [];
    const parts = [];
    let remaining = text;
    while (remaining.length > limit) {
        let splitAt = remaining.lastIndexOf('\n', limit);
        if (splitAt < limit * 0.55) splitAt = remaining.lastIndexOf(' ', limit);
        if (splitAt < limit * 0.55) splitAt = limit;
        parts.push(remaining.slice(0, splitAt));
        remaining = remaining.slice(splitAt).trimStart();
    }
    if (remaining) parts.push(remaining);
    return parts;
}

function buildPostButtons(sellerId) {
    return new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`sale_contact:${sellerId}`)
            .setLabel('التواصل مع البائع')
            .setEmoji('👤')
            .setStyle('PRIMARY'),
        new MessageButton()
            .setCustomId(`sale_edit:${sellerId}`)
            .setLabel('تعديل')
            .setEmoji('🔎')
            .setStyle('SECONDARY'),
        new MessageButton()
            .setCustomId(`sale_warn:${sellerId}`)
            .setLabel('تحذير البائع')
            .setEmoji('⚠️')
            .setStyle('DANGER')
    );
}

function isStaff(interaction) {
    const member = interaction.member;
    return settings.Owners.includes(interaction.user.id) ||
        member?.roles?.cache?.has(settings.Admins.DiscordStaff) ||
        member?.roles?.cache?.has(settings.Admins.DiscordLeder) ||
        member?.permissions?.has('ADMINISTRATOR');
}

client.on('messageCreate', async message => {
    if (!message.guild || message.author.bot) return;
    if (message.content.trim().startsWith(settings.prefix)) return;

    try {
        const salesRoomIds = await getSalesRoomIds(message.guild.id);
        if (!salesRoomIds.includes(message.channel.id)) return;
        if (!message.content && !message.attachments.size && !message.embeds.length) return;
        if (message.content === 'خط' || message.content === '-') return;

        const contentParts = splitPost(encryptText(message.content || ''));
        const transformedEmbeds = message.embeds.map(embed => encryptEmbedValue(embed.toJSON()));
        const files = message.attachments.map(attachment => ({
            attachment: attachment.url,
            name: attachment.name,
        }));
        const postOptions = {
            username: (message.member?.displayName || message.author.username).slice(0, 80),
            avatarURL: message.author.displayAvatarURL({ dynamic: true, format: 'png' }),
            content: contentParts[0] || undefined,
            embeds: transformedEmbeds,
            files,
            components: [buildPostButtons(message.author.id)],
            allowedMentions: { parse: ['users'], repliedUser: false },
        };

        await sendPublisherWebhook(message.channel, postOptions);
        incrementSalesPostPoints(message.guild.id, message.author.id).catch(error => {
            console.error('تعذر تحديث نقاط النشر:', error.message);
        });
        for (const extraPart of contentParts.slice(1)) {
            await sendPublisherWebhook(message.channel, {
                username: postOptions.username,
                avatarURL: postOptions.avatarURL,
                content: extraPart,
                allowedMentions: { parse: ['users'], repliedUser: false },
            });
        }
        const lineImage = await getServerLine(message.guild.id);
        if (lineImage) {
            await message.channel.send({ files: [lineImage] }).catch(error => {
                console.error('تعذر إرسال الخط بعد منشور البيع:', error.message);
            });
        }
        await message.delete().catch(() => {});
    } catch (error) {
        console.error('تعذر تشفير منشور البيع عبر Webhook:', error.message);
    }
});

client.on('interactionCreate', async interaction => {
    if (interaction.isCommand() && interaction.commandName === 'edit-line') {
        if (!await isGuildOwner(interaction.guild, interaction.user.id)) {
            return interaction.reply({ content: 'تعديل الخط متاح لمالك السيرفر فقط.', ephemeral: true });
        }
        const attachment = interaction.options.getAttachment('image', true);
        const isImage = attachment.contentType?.startsWith('image/') ||
            /\.(png|jpe?g|gif|webp)$/i.test(attachment.name || '');
        if (!isImage) {
            return interaction.reply({ content: 'ارفع ملف صورة صالحًا لتعيينه كخط.', ephemeral: true });
        }
        if (attachment.size > 8 * 1024 * 1024) {
            return interaction.reply({ content: 'حجم صورة الخط يجب ألا يتجاوز 8 ميغابايت.', ephemeral: true });
        }

        try {
            await saveServerLine(interaction.guild.id, attachment.url);
        } catch (error) {
            console.error('[SellerRooms] تعذر حفظ صورة الخط:', error.message);
            return interaction.reply({ content: 'تعذر حفظ صورة الخط. حاول مرة أخرى بعد قليل.', ephemeral: true });
        }
        return interaction.reply({
            content: 'تم حفظ صورة الخط الجديدة. ستُستخدم بعد منشورات الويبهوك القادمة، ويمكنك تشغيل `/setup` لنشرها في غرف البيع الآن.',
            ephemeral: true,
        });
    }

    if (interaction.isCommand() && interaction.commandName === 'setup') {
        if (!await isGuildOwner(interaction.guild, interaction.user.id)) {
            return interaction.reply({ content: 'إعداد غرف البيع متاح لمالك السيرفر فقط.', ephemeral: true });
        }

        const selectedCategory = interaction.options.getChannel('sales_category', true);
        if (selectedCategory.type !== 'GUILD_CATEGORY') {
            return interaction.reply({ content: 'اختر فئة (Category) لغرف البيع.', ephemeral: true });
        }

        const backupChannels = ['backup1', 'backup2', 'backup3'].map(name =>
            interaction.options.getChannel(name, true)
        );
        if (backupChannels.some(channel => !['GUILD_TEXT', 'GUILD_NEWS'].includes(channel.type))) {
            return interaction.reply({ content: 'غرف الاحتياط يجب أن تكون قنوات نصية أو قنوات إعلانات.', ephemeral: true });
        }

        const requestedServerName = interaction.options.getString('server_name', false);
        if (requestedServerName && requestedServerName.length > 100) {
            return interaction.reply({ content: 'اسم السيرفر يجب ألا يتجاوز 100 حرف.', ephemeral: true });
        }

        const backupIds = [...new Set(backupChannels.map(channel => channel.id))];
        if (backupIds.length !== 3) {
            return interaction.reply({ content: 'اختر ثلاث غرف احتياط مختلفة.', ephemeral: true });
        }
        const categoryRoomIds = interaction.guild.channels.cache
            .filter(channel =>
                channel.parentId === selectedCategory.id &&
                ['GUILD_TEXT', 'GUILD_NEWS'].includes(channel.type)
            )
            .map(channel => channel.id);
        const roomIds = [...new Set([...categoryRoomIds, ...backupIds])];
        if (!roomIds.length) {
            return interaction.reply({ content: 'أضف قناة نصية واحدة على الأقل داخل فئة البيع أو اختر غرف الاحتياط.', ephemeral: true });
        }

        const selectedStatusRoom = interaction.options.getChannel('status_room', false);
        if (selectedStatusRoom && !['GUILD_TEXT', 'GUILD_NEWS'].includes(selectedStatusRoom.type)) {
            return interaction.reply({ content: 'اختر قناة نصية لروم الحالة.', ephemeral: true });
        }
        const savedStatusRoomId = await db.get(STATUS_CHANNEL_KEY(interaction.guild.id)).catch(() => null);
        const statusRoomId = selectedStatusRoom?.id || savedStatusRoomId;
        if (statusRoomId && roomIds.includes(statusRoomId)) {
            return interaction.reply({
                content: 'روم الحالة يجب أن تكون منفصلة عن غرف البيع حتى تبقى رسالة الحالة محفوظة.',
                ephemeral: true,
            });
        }

        await interaction.deferReply({ ephemeral: true });
        try {
            await Promise.all([
                db.set(SALES_CATEGORY_KEY(interaction.guild.id), selectedCategory.id),
                db.set(SALES_FALLBACK_KEY(interaction.guild.id), backupIds),
                selectedStatusRoom ? db.set(STATUS_CHANNEL_KEY(interaction.guild.id), selectedStatusRoom.id) : Promise.resolve(),
            ]);
        } catch (error) {
            console.error('[SellerRooms] تعذر حفظ إعداد غرف البيع:', error.message);
            return interaction.editReply({ content: 'تعذر حفظ الإعدادات. لم يتم إرسال الخط؛ حاول مرة أخرى.' });
        }
        invalidateSalesRoomsCache(interaction.guild.id);
        invalidateSalesPostRoomCache(interaction.guild.id);

        let renameNote = '';
        if (requestedServerName && requestedServerName !== interaction.guild.name) {
            try {
                await interaction.guild.setName(requestedServerName, 'إعداد غرف البيع عبر /setup');
                renameNote = ` تم تغيير اسم السيرفر إلى «${requestedServerName}».`;
            } catch (error) {
                renameNote = ' تعذر تغيير اسم السيرفر؛ تأكد من صلاحية Manage Server للبوت.';
            }
        }

        let sent = 0;
        const lineImage = await getServerLine(interaction.guild.id);
        const sendResults = await Promise.all(roomIds.map(async roomId => {
            const room = interaction.guild.channels.cache.get(roomId);
            if (!room || !['GUILD_TEXT', 'GUILD_NEWS'].includes(room.type)) return { roomId, ok: false };
            try {
                await room.send({ files: [lineImage] });
                return { roomId, ok: true };
            } catch (error) {
                return { roomId, ok: false };
            }
        }));
        sent = sendResults.filter(result => result.ok).length;
        const failed = sendResults.filter(result => !result.ok);

        let statusNote = '';
        if (statusRoomId) {
            try {
                const statusMessage = await upsertStatusMessage(interaction.guild, statusRoomId);
                statusNote = statusMessage
                    ? ' وتم تجهيز رسالة الحالة في الروم المحددة.'
                    : ' تعذر تجهيز رسالة الحالة؛ تحقق من صلاحيات القناة.';
            } catch (error) {
                statusNote = ' تعذر إرسال رسالة الحالة؛ تحقق من صلاحيات القناة.';
            }
        }

        const failureNote = failed.length ? `\nتعذر الوصول أو إرسال الخط إلى ${failed.length} غرفة.` : '';
        return interaction.editReply({
            content: `تم إعداد ${roomIds.length} غرفة بيع وإرسال الخط إلى ${sent} غرفة. سيُشفّر النشر تلقائيًا باسم وصورة صاحبه.${renameNote}${statusNote}${failureNote}`,
        });
    }

    if (!interaction.isButton() && !interaction.isModalSubmit()) return;
    const { customId } = interaction;

    if (customId === 'Tashfeer') {
        const modal = new Modal()
            .setCustomId('TashfeerModal')
            .setTitle('شفر منشورك الآن');
        const postInput = new TextInputComponent()
            .setCustomId('ThePost')
            .setLabel('منشورك')
            .setPlaceholder('اكتب منشورك هنا')
            .setStyle('PARAGRAPH')
            .setMaxLength(2000);
        modal.addComponents(new MessageActionRow().addComponents(postInput));
        return interaction.showModal(modal);
    }

    if (customId === 'TashfeerModal') {
        const originalPost = interaction.fields.getTextInputValue('ThePost');
        return interaction.reply({
            content: `- منشورك بعد التشفير:\n${encryptText(originalPost)}`,
            ephemeral: true,
        });
    }

    if (customId.startsWith('sale_contact:')) {
        const sellerId = customId.split(':')[1];
        const seller = await client.users.fetch(sellerId).catch(() => null);
        const member = await interaction.guild.members.fetch(sellerId).catch(() => null);
        const displayName = member?.displayName || seller?.username || 'بائع';
        const avatar = seller?.displayAvatarURL({ dynamic: true, size: 512 });
        const joinedAt = member?.joinedTimestamp;
        const createdAt = seller?.createdTimestamp;
        const profile = new MessageEmbed()
            .setColor(settings.لون_الامبيد || '#5865F2')
            .setTitle(`# - ${displayName}`)
            .setThumbnail(avatar || interaction.guild.iconURL({ dynamic: true }))
            .addField('الاسم', seller ? `${seller}` : displayName, true)
            .addField('الآيدي', `\`${sellerId}\``, true)
            .addField('اسم المستخدم', `\`${seller?.tag || 'غير متاح'}\``, true)
            .addField('انضم للسيرفر', joinedAt ? `<t:${Math.floor(joinedAt / 1000)}:R>` : 'غير موجود في السيرفر', true)
            .addField('تاريخ الحساب', createdAt ? `<t:${Math.floor(createdAt / 1000)}:R>` : 'غير متاح', true)
            .addField('غرفة البيع', `${interaction.channel}`, true)
            .setFooter({ text: `${interaction.guild.name} • بيانات البائع` })
            .setTimestamp();
        const links = new MessageActionRow().addComponents(
            new MessageButton()
                .setLabel('فتح ملف البائع')
                .setStyle('LINK')
                .setURL(`https://discord.com/users/${sellerId}`),
            new MessageButton()
                .setLabel('فتح المنشور')
                .setStyle('LINK')
                .setURL(interaction.message.url)
        );
        return interaction.reply({ embeds: [profile], components: [links], ephemeral: true });
    }

    if (customId.startsWith('sale_edit:')) {
        const sellerId = customId.split(':')[1];
        if (interaction.user.id !== sellerId) {
            return interaction.reply({ content: 'صاحب المنشور فقط يقدر يعدله.', ephemeral: true });
        }
        const choiceRow = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`sale_edit_text:${sellerId}:${interaction.message.id}`)
                .setLabel('تعديل النص')
                .setEmoji('📝')
                .setStyle('SUCCESS'),
            new MessageButton()
                .setCustomId(`sale_delete:${sellerId}:${interaction.message.id}`)
                .setLabel('حذف المنشور')
                .setEmoji('🚫')
                .setStyle('DANGER')
        );
        return interaction.reply({
            content: 'اختر ماذا تريد أن تفعل بطلبك:',
            components: [choiceRow],
            ephemeral: true,
        });
    }

    if (customId.startsWith('sale_edit_text:')) {
        const [, sellerId, postId] = customId.split(':');
        if (interaction.user.id !== sellerId) {
            return interaction.reply({ content: 'صاحب المنشور فقط يقدر يعدله.', ephemeral: true });
        }
        const original = await interaction.channel.messages.fetch(postId).catch(() => null);
        const modal = new Modal()
            .setCustomId(`sale_edit_submit:${sellerId}:${interaction.channel.id}:${postId}`)
            .setTitle('تعديل منشور البيع');
        const postInput = new TextInputComponent()
            .setCustomId('edited_post')
            .setLabel('نص المنشور')
            .setStyle('PARAGRAPH')
            .setMaxLength(2000);
        if (original?.content) {
            postInput.setValue(original.content.slice(0, 2000));
        }
        modal.addComponents(new MessageActionRow().addComponents(postInput));
        return interaction.showModal(modal);
    }

    if (customId.startsWith('sale_delete:')) {
        const [, sellerId, postId] = customId.split(':');
        if (interaction.user.id !== sellerId) {
            return interaction.reply({ content: 'صاحب المنشور فقط يقدر يحذفه.', ephemeral: true });
        }
        try {
            const webhook = await getPublisherWebhook(interaction.channel);
            await webhook.deleteMessage(postId);
            return interaction.update({ content: 'تم حذف المنشور.', components: [] });
        } catch (error) {
            console.error('تعذر حذف منشور البيع:', error.message);
            return interaction.reply({ content: 'تعذر حذف المنشور. ربما انحذف مسبقًا أو ينقص البوت صلاحية Webhook.', ephemeral: true });
        }
    }

    if (customId.startsWith('sale_edit_submit:')) {
        const [, sellerId, channelId, postId] = customId.split(':');
        if (interaction.user.id !== sellerId) {
            return interaction.reply({ content: 'صاحب المنشور فقط يقدر يعدله.', ephemeral: true });
        }
        const editedText = interaction.fields.getTextInputValue('edited_post');
        if (!editedText.trim()) {
            return interaction.reply({ content: 'اكتب نصًا قبل حفظ التعديل.', ephemeral: true });
        }
        const channel = interaction.guild.channels.cache.get(channelId);
        if (!channel) return interaction.reply({ content: 'تعذر العثور على غرفة البيع.', ephemeral: true });
        try {
            const webhook = await getPublisherWebhook(channel);
            await webhook.editMessage(postId, { content: encryptText(editedText) });
            return interaction.reply({ content: 'تم تحديث المنشور وتشفيره.', ephemeral: true });
        } catch (error) {
            console.error('تعذر تعديل منشور البيع:', error.message);
            return interaction.reply({ content: 'تعذر تعديل المنشور. تحقق من صلاحية إدارة Webhook.', ephemeral: true });
        }
    }

    if (customId.startsWith('sale_warn:')) {
        if (!isStaff(interaction)) {
            return interaction.reply({ content: 'زر التحذير مخصص للإدارة فقط.', ephemeral: true });
        }
        const sellerId = customId.split(':')[1];
        const reasons = [
            'منشن ايفري > سحب رتبه',
            'سحب رتبة بدون سبب > سحب رتبه',
            'بيع كريديت > سحب رتبه',
            'بيع طريقة عن طريق دخول سيرفر > سحب رتبه',
            'اشياء +18 > سحب رتبه',
            'طلب/الاستهبال برومات البيع > سحب رتبه',
            'ذكر اسماء سيرفرات > سحب رتبه',
            'نسخ منشور شخص اخر > سحب رتبه',
            'شراء سلعه واعادة بيعها بدون موافقه البائع > سحب رتبه',
            'نشر 3 مرات او اكثر دون انتظار ساعة > سحب رتبه',
            'طرق نيترو > سحب رتبه',
            'طرق كريديت > سحب رتبه',
            'ادوات اختراق/تهكير > سحب رتبه',
            'نشر بطاقة قوقل بسياسات > سحب رتبه',
            'نشر شي يخص الديس بروم غير الديس > تحذير',
            'عدم تشفير بشكل صحيح > تحذير',
            'مخالفه حد الصور > تحذير',
            'نشر بروم غلط > تحذير',
            'نشر مرتين دون انتظار ساعة > تحذير',
            'مخالفة قوانين الرتبه > تحذير',
        ];
        const reasonMenu = new MessageActionRow().addComponents(
            new MessageSelectMenu()
                .setCustomId(`sale_warn_reason:${sellerId}:${interaction.channel.id}:${interaction.message.id}`)
                .setPlaceholder('اختر سبب التحذير')
                .addOptions(reasons.map(reason => ({ label: reason, value: reason })))
        );
        const prompt = new MessageEmbed()
            .setColor('#ED4245')
            .setTitle('تحذير بائع')
            .setDescription(`اختر سبب الإجراء على <@${sellerId}>.\nسيتم تطبيق الإجراء بعد اختيار السبب.`);
        return interaction.reply({ embeds: [prompt], components: [reasonMenu], ephemeral: true });
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu() || !interaction.customId.startsWith('sale_warn_reason:')) return;
    if (!isStaff(interaction)) {
        return interaction.reply({ content: 'هذا الإجراء مخصص للإدارة فقط.', ephemeral: true });
    }

    const [, sellerId, channelId, postId] = interaction.customId.split(':');
    const reason = interaction.values[0];
    const member = await interaction.guild.members.fetch(sellerId).catch(() => null);
    if (!member) {
        return interaction.update({ content: 'البائع غير موجود في السيرفر.', embeds: [], components: [] });
    }

    const warnRoles = Roles.WarnsRole[0];
    const warnRoleIds = [warnRoles.Warn25, warnRoles.warn50, warnRoles.warn100];
    const currentLevel = member.roles.cache.has(warnRoles.warn100) ? 3 :
        member.roles.cache.has(warnRoles.warn50) ? 2 :
        member.roles.cache.has(warnRoles.Warn25) ? 1 : 0;
    const isWarnOnly = reason.includes('تحذير');
    const channel = interaction.guild.channels.cache.get(channelId);
    const webhookPost = channel ? await channel.messages.fetch(postId).catch(() => null) : null;
    const evidence = webhookPost?.content || '';
    const images = webhookPost ? webhookPost.attachments.map(attachment => attachment.url) : [];
    const webhook = channel ? await getPublisherWebhook(channel).catch(() => null) : null;

    try {
        if (isWarnOnly && currentLevel < 3) {
            await member.roles.add(warnRoleIds[currentLevel]);
        } else {
            await member.roles.remove(warnRoleIds);
            for (const sellerRole of Roles.RolesSellers) {
                if (member.roles.cache.has(sellerRole)) await member.roles.remove(sellerRole);
            }
        }

        const warnLog = new MessageEmbed()
            .setColor(settings.لون_الامبيد || '#ED4245')
            .setTitle('تحذير جديد للبائع')
            .addField('البائع', `${member}`, true)
            .addField('الإداري', `${interaction.user}`, true)
            .addField('السبب', reason)
            .addField('غرفة البيع', `<#${channelId}>`, true)
            .setTimestamp();
        if (evidence) warnLog.addField('محتوى المنشور', evidence.slice(0, 1024));
        const warnChannel = interaction.guild.channels.cache.get(settings.Rooms.Warns);
        if (warnChannel) await warnChannel.send({ embeds: [warnLog] });

        const dmEmbed = new MessageEmbed()
            .setColor(settings.لون_الامبيد || '#ED4245')
            .setTitle('تنبيه: تم اتخاذ إجراء على منشورك')
            .setDescription(`**السبب:** ${reason}\n**الغرفة:** <#${channelId}>\n**بواسطة:** ${interaction.user}`)
            .setTimestamp();
        await member.send({ embeds: [dmEmbed] }).catch(() => {});

        await db.push('Data_Warns', {
            userid: sellerId,
            staff: interaction.user.id,
            time: `<t:${Math.floor(Date.now() / 1000)}:R>`,
            reason,
            warn: isWarnOnly ? 'تحذير' : 'سحب رتبه',
            info: evidence,
            image: images,
        });

        const points = await dbpoint.get('Points_Staff') || [];
        const staffIndex = points.findIndex(item => item.userid === interaction.user.id);
        if (staffIndex !== -1) {
            points[staffIndex].Warn = (points[staffIndex].Warn || 0) + 1;
            await dbpoint.set('Points_Staff', points);
        } else {
            await dbpoint.push('Points_Staff', { userid: interaction.user.id, Warn: 1, point: 0 });
        }

        if (channel) {
            if (webhook) await webhook.deleteMessage(postId).catch(() => {});
            await channel.send({ files: [settings.ServerInfo.line] }).catch(() => {});
        }
        return interaction.update({ content: `تم تنفيذ الإجراء على <@${sellerId}> وتسجيل السبب.`, embeds: [], components: [] });
    } catch (error) {
        console.error('تعذر تنفيذ تحذير البائع:', error.message);
        return interaction.update({ content: 'تعذر تطبيق الإجراء. تحقق من صلاحيات البوت ورتب التحذير.', embeds: [], components: [] });
    }
});
