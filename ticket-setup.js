const { client } = require('../../index');
const { saveServerConfig } = require('../../function/serverSetupConfig');
const isGuildOwner = require('../../function/isGuildOwner');

const SETUP_OPTIONS = {
    support: {
        categoryKey: 'CetagryTicket.support',
        roleKey: 'Admins.DiscordStaff',
        label: 'الدعم الفني',
        roleLabel: 'طاقم الإدارة',
    },
    judge: {
        categoryKey: 'CetagryTicket.Tasher',
        roleKey: 'Admins.Kdaa',
        label: 'طلب القاضي',
        roleLabel: 'القضاة',
    },
};

client.on('interactionCreate', async interaction => {
    if (!interaction.isCommand() || interaction.commandName !== 'ticket-setup') return;
    if (!interaction.guild) {
        return interaction.reply({ content: 'استخدم الأمر داخل السيرفر.', ephemeral: true });
    }

    let action = 'unknown';
    try {
        // Acknowledge immediately so any owner check or database latency cannot
        // make Discord report that the application did not respond.
        await interaction.deferReply({ ephemeral: true });

        if (!await isGuildOwner(interaction.guild, interaction.user.id)) {
            return interaction.editReply('إعداد التذاكر متاح لمالك السيرفر فقط.');
        }

        action = interaction.options.getSubcommand();
        if (action === 'private-room') {
            const category = interaction.options.getChannel('category');
            if (!category || category.type !== 'GUILD_CATEGORY') {
                return interaction.editReply('اختر تصنيفًا صحيحًا للرومات الخاصة.');
            }

            await saveServerConfig(interaction.guild.id, {
                'Rooms.CeatogryPrivteRooms': category.id,
            });
            return interaction.editReply(`تم حفظ تصنيف الرومات الخاصة: <#${category.id}>. إذا حُذف لاحقًا سينشئ البوت الروم خارج تصنيف بدل توقف الشراء.`);
        }

        const setup = SETUP_OPTIONS[action];
        if (!setup) {
            return interaction.editReply('خيار إعداد غير معروف.');
        }

        const category = interaction.options.getChannel('category');
        const staffRole = interaction.options.getRole('staff');
        if (!category || category.type !== 'GUILD_CATEGORY' || !staffRole || staffRole.id === interaction.guild.id) {
            return interaction.editReply('اختر تصنيفًا ورتبة صحيحين من هذا السيرفر.');
        }

        await saveServerConfig(interaction.guild.id, {
            [setup.categoryKey]: category.id,
            [setup.roleKey]: staffRole.id,
        });
        return interaction.editReply(
            `تم تحديث إعداد **${setup.label}**:\nالتصنيف: <#${category.id}>\nرتبة الفريق: <@&${staffRole.id}>.\nيمكنك تغييرهما في أي وقت باستخدام /ticket-setup.`
        );
    } catch (error) {
        console.error(`[TicketSetup] Failed to handle ${action} settings:`, error);
        const message = action === 'private-room'
            ? 'تعذر حفظ التصنيف. تحقق من قاعدة البيانات وحاول مرة أخرى.'
            : 'تعذر حفظ إعداد التذكرة. تحقق من قاعدة البيانات وحاول مرة أخرى.';

        if (interaction.deferred || interaction.replied) {
            return interaction.editReply(message).catch(() => {});
        }
        return interaction.reply({ content: message, ephemeral: true }).catch(() => {});
    }
});
