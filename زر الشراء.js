const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient,MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed,MessageButton, MessageAttachment, Permissions, TextInputComponent} = require('discord.js');
const { client, db , settings} = require('../../index');

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return
    if (interaction.customId == 'BuyShop'){

        const row = new MessageActionRow()
        .addComponents(
          new MessageSelectMenu()
          .setCustomId('select_Buy')
          .setPlaceholder(`حابب تشتري اي ؟ ${interaction.user.displayName}`)
          .addOptions([
            {
            label: 'شراء رتبة',
            value: 'Buy_Role',
            emoji: '1503404255006949486'
            }, 
            {
             label: 'شراء منشور مميز',
             value: 'Buy_Post',
                
                             emoji: '1503402332027752670'

            }, 
            {
             label: 'شراء روم خاص',
             value: 'Buy_Privte_Room',
             emoji: '1503402332027752670'
            }, 
            {
                label: 'ازالة تحذيرات',
                value: 'Buy_Remove_Warn',
                emoji: '1503402332027752670'
            },     
            {
                label: 'شراء اعلان منشن',
                value: 'Buy_Ads_Mention',
                emoji: '1503402332027752670'
            },
            {
                label: 'شراء اعلان روم خاص',
                value: 'Buy_Ads_Room',
                emoji: '1503402332027752670'
            },

          ]),
        );
        const but = new MessageActionRow().addComponents(
            new MessageButton()
            .setCustomId('CancelButton')
            .setLabel('الغاء العملية ؟')
            .setStyle('DANGER')
        )

        const Emmed = new MessageEmbed()
        .setColor(settings.لون_الامبيد)
        .setAuthor(interaction.guild.name , interaction.guild.iconURL({dynamic : true}))
        .setFooter(interaction.guild.name , interaction.guild.iconURL({dynamic : true}))
        .setDescription(`**تقدر تختار من هنا انت حابب تشتري اي 🥰.**`)

        await interaction.reply({embeds : [Emmed], components : [row,but]})


    }
})
