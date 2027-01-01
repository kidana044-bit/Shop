const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient, MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed, MessageButton, MessageAttachment, Permissions, TextInputComponent } = require('discord.js');
const { client, db, settings } = require('../../index');
const { createEmbed } = require('../../function/function/Embed');

async function isTicket(channel, client) {
    if (!channel.parentId) return false;
    const allowedCategories = settings.SupportTool.allowedCategories || [];
    if (!allowedCategories.includes(channel.parentId)) return false;
    try {
        const messages = await channel.messages.fetch({ limit: 1, after: '1' });
        const firstMessage = messages.first();
        if (firstMessage && firstMessage.author.id === client.user.id) {
            return true;
        }
        return false;
    } catch (error) {
        console.error("Error fetching first message:", error);
        return false;
    }
}

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    if (interaction.customId == 'AdminsHelp') {
        if (!interaction.member.roles.cache.has(settings.Admins.DiscordStaff)) return interaction.reply({ content: 'ليس لديك صلاحية استخدام هذا الامر', ephemeral: true });
        const isTkt = await isTicket(interaction.channel, client);
        const embed = createEmbed({
            interaction: interaction,
            title: 'مساعد الادارة الذكي',
            description: `ازيك ي ${interaction.user} , ازاي اقدر اساعدك ؟\n\n**ملاحظة:** قائمة إدارة التذاكر ستعمل وتكون مفعلة فقط إذا كنت داخل تذكرة.`,
        });
        const row1 = new MessageActionRow().addComponents(
            new MessageSelectMenu()
                .setCustomId('Last_Helpe')
                .setPlaceholder(`${interaction.user.displayName} محتاج مساعدة بالتذكرة ؟`)
                .addOptions([
                    { label: 'اضافه شخص للتذكرة', value: 'add_user' },
                    { label: 'ازاله شخص من التذكرة', value: 'remove_user' },
                    { label: 'تغيير اسم التذكره', value: 'rename_ticket' },
                ])
                .setDisabled(!isTkt)
        );
        const row2 = new MessageActionRow().addComponents(
            new MessageSelectMenu()
                .setCustomId('Punish_Menu')
                .setPlaceholder('قائمة العقوبات')
                .addOptions([
                    { label: 'عقوبة', value: 'punish_action' }
                ]),
        );
        const row3 = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId('CancelButton')
                .setLabel('الغاء العملية ؟')
                .setStyle('DANGER')
        );
        await interaction.reply({ embeds: [embed], components: [row1, row2, row3], ephemeral: true });
    }
})