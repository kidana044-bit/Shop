const { MessageActionRow, MessageSelectMenu } = require('discord.js');
const { client, settings } = require('../../index');
const { createEmbed } = require('../../function/function/Embed');

// أقسام قائمة الأوامر: كل أمر = [الاسم، الوصف]
const buildCategories = (p) => [
    {
        id: 'admin', emoji: '🛡️', label: 'الإدارة', desc: 'استدعاء، بلاك ليست، فحص ونقاط الإداريين',
        cmds: [
            [`${p}come`, 'لاستدعاء عضو'],
            [`${p}helper`, 'مساعد الإدارة'],
            [`${p}helpe`, 'المساعد الإداري'],
            [`${p}blacklist`, 'لإعطاء أحد بلاك ليست'],
            [`${p}remove-blacklist`, 'لإزالة بلاك ليست من شخص'],
            [`${p}تصفير`, 'لتصفير جميع التحذيرات والتكتات'],
            [`${p}mr`, 'لفحص أعضاء رتبة معينة'],
            [`${p}نقاط`, 'لعرض بيانات الإداري (عدد تكتاته وتحذيراته)'],
            [`${p}فحص`, 'لفحص حالة الإداري'],
            [`${p}قضاة`, 'لعرض التكتات المستلمة من قبل القاضي'],
        ],
    },
    {
        id: 'tickets', emoji: '🎫', label: 'التذاكر والتقديمات', desc: 'لوحات التذاكر والطلبات والتشفير والتقديم',
        cmds: [
            [`${p}setup-ticket`, 'لإنشاء تذكرة الدعم الفني والقضاة'],
            ['/ticket-setup', 'لإعداد تصنيفات تذاكر الدعم والقضاة ورتب فرق العمل'],
            [`${p}apply`, 'لإرسال التقديم'],
            [`${p}setup-tashfer`, 'لإعداد نظام التشفير'],
            [`${p}setup-order`, 'لإعداد نظام الطلبات'],
        ],
    },
    {
        id: 'free', emoji: '🎁', label: 'المجاني والجوائز', desc: 'إعلانات ورومات ورتب مجانية وعجلة الحظ',
        cmds: [
            [`${p}rad`, 'تجهيز إعلان مجاني لعضو؛ أضف رمز الجائزة اختياريًا للتحقق'],
            [`${p}ad`, 'إعطاء العضو إعلان مجاني'],
            [`${p}room`, 'روم مجاني'],
            [`${p}role`, 'رول مجاني'],
            [`${p}نشر / ${p}show-prize / ${p}spin`, 'نقاط النشر والجوائز؛ عرض جوائز عجلة الحظ ولفها'],
        ],
    },
    {
        id: 'tools', emoji: '🧰', label: 'أدوات عامة', desc: 'إمبيد، كلام البوت، الخط والإيموجيات',
        cmds: [
            [`${p}embed`, 'لإنشاء إمبيد'],
            [`${p}say`, 'لإنشاء كلام من خلال البوت'],
            [`${p}خط`, 'لإرسال خط التنسيق'],
            [`${p}رفع_الايموجيات`, 'رفع الإيموجيات المرجعية للسيرفر'],
        ],
    },
    {
        id: 'setup', emoji: '⚙️', label: 'الإعدادات والمتجر', desc: 'فتح/قفل البيع وإعداد الرتب والقنوات',
        cmds: [
            ['/close-open', 'فتح/قفل البيع'],
            ['/role setup', 'إعداد رتب المتجر'],
            ['/setup-all', 'تغيير القنوات والتصنيفات والرتب والأعضاء عبر set-channel وset-category وset-role وset-user'],
            [`${p}invite-room #روم`, 'إعداد روم الدعوات (مالك السيرفر فقط)'],
        ],
    },
];

const lines = (cmds) => cmds.map(([n, d]) => `> \`${n}\`\n> ┕ ${d}`).join('\n');
const total = (cats) => cats.reduce((n, c) => n + c.cmds.length, 0);

function overviewEmbed(message, cats, p) {
    return createEmbed({
        interaction: message,
        title: '📖 قائمة أوامر Dexter Shop',
        description: `البريفكس: \`${p}\` ・ عدد الأوامر: **${total(cats)}**\nاختر قسمًا من القائمة بالأسفل لعرض تفاصيله، أو تصفّح الملخص هنا.`,
        fields: cats.map((c) => ({
            name: `${c.emoji} ${c.label}`,
            value: c.cmds.map(([n]) => `\`${n}\``).join(' ・ ').slice(0, 1024),
            inline: false,
        })),
    });
}

function categoryEmbed(message, c) {
    return createEmbed({
        interaction: message,
        title: `${c.emoji} ${c.label}`,
        description: `${c.desc}\n\n${lines(c.cmds)}`.slice(0, 4096),
    });
}

function menuRow(cats, disabled = false, current = 'all') {
    return new MessageActionRow().addComponents(
        new MessageSelectMenu()
            .setCustomId('help_category')
            .setPlaceholder('اختر قسم الأوامر')
            .setDisabled(disabled)
            .addOptions([
                { label: 'عرض الكل', description: 'ملخص بكل الأقسام', value: 'all', emoji: '📖', default: current === 'all' },
                ...cats.map((c) => ({ label: c.label, description: c.desc.slice(0, 100), value: c.id, emoji: c.emoji, default: current === c.id })),
            ])
    );
}

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild) return;
    if (message.content.trim() !== settings.prefix + 'help') return;

    const isGuildOwner = (message.guild.ownerId || message.guild.ownerID) === message.author.id;
    const hasLeaderRole = message.member?.roles?.cache?.has(settings.Admins.DiscordLeder);
    if (!isGuildOwner && !hasLeaderRole) {
        return message.reply('أمر `$help` متاح لمالك السيرفر أو لرتبة الإدارة العليا.').catch(() => {});
    }

    try {
        const cats = buildCategories(settings.prefix);
        const sent = await message.reply({ embeds: [overviewEmbed(message, cats, settings.prefix)], components: [menuRow(cats)] });

        const collector = sent.createMessageComponentCollector({ componentType: 'SELECT_MENU', time: 120000 });
        collector.on('collect', async (i) => {
            if (i.user.id !== message.author.id) {
                return i.reply({ content: 'هذه القائمة خاصة بمن طلب الأمر.', ephemeral: true }).catch(() => {});
            }
            const pick = i.values[0];
            const cat = cats.find((c) => c.id === pick);
            await i.update({
                embeds: [cat ? categoryEmbed(message, cat) : overviewEmbed(message, cats, settings.prefix)],
                components: [menuRow(cats, false, cat ? cat.id : 'all')],
            }).catch(() => {});
        });
        collector.on('end', () => {
            sent.edit({ components: [menuRow(cats, true)] }).catch(() => {});
        });
    } catch (error) {
        console.error('[Help] Failed to send command list:', error);
        return message.reply('تعذر إرسال قائمة الأوامر. تحقق من صلاحية إرسال الرسائل والروابط.').catch(() => {});
    }
});
