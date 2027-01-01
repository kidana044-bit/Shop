const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient,MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed,MessageButton, MessageAttachment, Permissions, TextInputComponent} = require('discord.js');
const { client, db , settings} = require('../../index');
const isGuildOwner = require('../../function/isGuildOwner');
const { getConfiguredSalesRooms } = require('../../function/sellerRoomMaintenance');

client.on('interactionCreate', async interaction => {
    if (!interaction.isCommand() || interaction.commandName !== 'close-open') return;
    if (!await isGuildOwner(interaction.guild, interaction.user.id)) {
        return interaction.reply({ content: 'هذا الأمر متاح لمالك السيرفر فقط.', ephemeral: true });
    }

    const action = interaction.options.getString('role');
    if (action !== 'open' && action !== 'close') {
        return interaction.reply({ content: 'اختر فتح أو قفل.', ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });
    const roomIds = await getConfiguredSalesRooms(interaction.guild.id, interaction.guild);
    const failed = [];
    let updated = 0;

    for (const roomId of roomIds) {
        const channel = interaction.guild.channels.cache.get(roomId) ||
            await interaction.guild.channels.fetch(roomId).catch(() => null);
        if (!channel?.permissionOverwrites) {
            failed.push(roomId);
            continue;
        }

        try {
            await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
                SEND_MESSAGES: action === 'open',
            });
            updated++;
        } catch (error) {
            failed.push(roomId);
        }
    }

    const actionLabel = action === 'open' ? 'فتح' : 'قفل';
    const failureText = failed.length
        ? `\nتعذر تعديل: ${failed.map(id => `<#${id}>`).join('، ')}`
        : '';
    return interaction.editReply({
        content: `تم ${actionLabel} **${updated}** من أصل **${roomIds.length}** غرفة بيع.${failureText}`,
    });
});