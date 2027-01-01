const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient, MessagePayload, MessageSelectMenu, Modal, MessageEmbed, MessageButton, MessageAttachment, Permissions, TextInputComponent } = require('discord.js');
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

client.on('messageCreate', async msg => {
    if (msg.author.bot) return;
    if (msg.content == settings.prefix + `helpe`) {
        if (!msg.member.roles.cache.has(settings.Admins.DiscordStaff)) return;

        const isTkt = await isTicket(msg.channel, client);

        const embed = createEmbed({
            interaction: msg,
            title: 'مساعد الادارة الذكي',
            description: `ازيك ي ${msg.author} , ازاي اقدر اساعدك ؟\n\n**ملاحظة:** قائمة إدارة التذاكر ستعمل وتكون مفعلة فقط إذا كنت داخل تذكرة.`,
        });

        const row1 = new MessageActionRow().addComponents(
            new MessageSelectMenu()
                .setCustomId('Last_Helpe')
                .setPlaceholder(`${msg.author.displayName} محتاج مساعدة بالتذكرة ؟`)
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

        await msg.reply({ embeds: [embed], components: [row1, row2, row3] });
    }
});

client.on('interactionCreate', async interaction => {
    if (interaction.isButton()) {
        if (interaction.customId === 'CancelButton') {
            return await interaction.message.delete().catch(() => {});
        } 
        
        if (interaction.customId.startsWith('cancel_timeout_')) {
            const targetId = interaction.customId.split('_')[2];
            const member = await interaction.guild.members.fetch(targetId).catch(() => null);
            if (!member) return interaction.reply({ content: 'الشخص غير موجود بالسيرفر', ephemeral: true });
            
            if (interaction.member.roles.highest.position <= member.roles.highest.position && interaction.user.id !== interaction.guild.ownerId) {
                return interaction.reply({ content: 'لا يمكنك الغاء عقوبة هذا الشخص.', ephemeral: true });
            }

            await member.timeout(null, 'تم الغاء العقوبة بواسطة زر اللوق');
            return interaction.reply({ content: 'تم الغاء التايم اوت بنجاح.', ephemeral: true });
        } 
        
        if (interaction.customId.startsWith('query_')) {
            const targetId = interaction.customId.split('_')[1];
            const member = await interaction.guild.members.fetch(targetId).catch(() => null);
            if (!member) return interaction.reply({ content: 'الشخص غير موجود بالسيرفر', ephemeral: true });
            
            const isTimeout = member.isCommunicationDisabled();
            const timeInfo = isTimeout ? `ينتهي في <t:${Math.floor(member.communicationDisabledUntilTimestamp / 1000)}:R>` : 'لا يوجد عليه تايم اوت حاليا';
            return interaction.reply({ content: `حالة الشخص: ${timeInfo}`, ephemeral: true });
        }
    }

    if (interaction.isSelectMenu()) {
        if (interaction.customId === 'Last_Helpe') {
            const isTkt = await isTicket(interaction.channel, client);
            if (!isTkt) {
                return interaction.reply({ content: 'هذا الخيار مخصص للتذاكر فقط.', ephemeral: true });
            }

            const val = interaction.values[0];
            let modal, input;

            if (val === 'rename_ticket') {
                modal = new Modal().setCustomId('modal_rename').setTitle('تغيير اسم التذكرة');
                input = new TextInputComponent().setCustomId('new_name').setLabel('الاسم الجديد').setStyle('SHORT');
            } else if (val === 'add_user') {
                modal = new Modal().setCustomId('modal_add').setTitle('اضافة شخص');
                input = new TextInputComponent().setCustomId('target_id').setLabel('ايدي الشخص').setStyle('SHORT');
            } else if (val === 'remove_user') {
                modal = new Modal().setCustomId('modal_remove').setTitle('ازالة شخص');
                input = new TextInputComponent().setCustomId('target_id').setLabel('ايدي الشخص').setStyle('SHORT');
            }

            if (modal && input) {
                const row = new MessageActionRow().addComponents(input);
                modal.addComponents(row);
                return await interaction.showModal(modal);
            }
        }

        if (interaction.customId === 'Punish_Menu') {
            const modal = new Modal().setCustomId('modal_punish_id').setTitle('نظام العقوبات');
            const input = new TextInputComponent().setCustomId('target_id').setLabel('حط ايدي الشخص هنا').setStyle('SHORT');
            const row = new MessageActionRow().addComponents(input);
            modal.addComponents(row);
            return await interaction.showModal(modal);
        }

        if (interaction.customId.startsWith('select_reason_')) {
            const targetId = interaction.customId.split('_')[2];
            const reasonVal = interaction.values[0];
            const member = await interaction.guild.members.fetch(targetId).catch(() => null);

            if (!member) return interaction.reply({ content: 'لا يمكن العثور على العضو في السيرفر.', ephemeral: true });

            if (interaction.member.roles.highest.position <= member.roles.highest.position && interaction.user.id !== interaction.guild.ownerId) {
                return interaction.reply({ content: 'لا يمكنك اعطاء تايم اوت لشخص اعلى منك او في رتبتك.', ephemeral: true });
            }

            let duration = 0;
            let reasonText = '';

            switch(reasonVal) {
                case 'reason_1': duration = 30 * 60 * 1000; reasonText = 'استهبال'; break;
                case 'reason_2': duration = 2 * 60 * 60 * 1000; reasonText = 'سب ع الادارة او تخوث'; break;
                case 'reason_3': duration = 3 * 60 * 60 * 1000; reasonText = 'اسلوب سيء'; break;
                case 'reason_4': duration = 7 * 24 * 60 * 60 * 1000; reasonText = 'سب دين قذف'; break;
            }

            await member.timeout(duration, reasonText);
            await interaction.update({ content: `تم تطبيق العقوبة بنجاح على <@${targetId}>.`, components: [] });

            const logChannel = interaction.guild.channels.cache.get(settings.Rooms.LogAdminHelper);
            if (logChannel) {
                const logEmbed = new MessageEmbed()
                    .setTitle('عقوبة تايم اوت جديدة')
                    .addFields(
                        { name: 'المعاقب', value: `<@${targetId}> (${targetId})` },
                        { name: 'بواسطة', value: `<@${interaction.user.id}>` },
                        { name: 'السبب', value: reasonText }
                    )
                    .setColor('RED')
                    .setTimestamp();

                const logRow = new MessageActionRow().addComponents(
                    new MessageButton().setCustomId(`query_${targetId}`).setLabel('استعلام').setStyle('PRIMARY'),
                    new MessageButton().setCustomId(`cancel_timeout_${targetId}`).setLabel('الغاء التايم').setStyle('SUCCESS')
                );

                await logChannel.send({ embeds: [logEmbed], components: [logRow] });
            }
            return;
        }
    }

    if (interaction.isModalSubmit()) {
        if (['modal_rename', 'modal_add', 'modal_remove'].includes(interaction.customId)) {
            const isTkt = await isTicket(interaction.channel, client);
            if (!isTkt) {
                return interaction.reply({ content: 'غير مسموح باستخدام هذا الخيار خارج نطاق التذاكر المحددة.', ephemeral: true });
            }

            if (interaction.customId === 'modal_rename') {
                const newName = interaction.fields.getTextInputValue('new_name');
                await interaction.channel.setName(newName);
                return interaction.reply({ content: `تم تغيير اسم التذكرة الى ${newName}`, ephemeral: true });
            } 
            
            if (interaction.customId === 'modal_add') {
                const targetId = interaction.fields.getTextInputValue('target_id');
                await interaction.channel.permissionOverwrites.edit(targetId, { VIEW_CHANNEL: true, SEND_MESSAGES: true });
                return interaction.reply({ content: `تم اضافة <@${targetId}> للتذكرة.`, ephemeral: true });
            } 
            
            if (interaction.customId === 'modal_remove') {
                const targetId = interaction.fields.getTextInputValue('target_id');
                await interaction.channel.permissionOverwrites.edit(targetId, { VIEW_CHANNEL: false });
                return interaction.reply({ content: `تم ازالة <@${targetId}> من التذكرة.`, ephemeral: true });
            }
        }

        if (interaction.customId === 'modal_punish_id') {
            const targetId = interaction.fields.getTextInputValue('target_id');
            
            const member = await interaction.guild.members.fetch(targetId).catch(() => null);
            if (!member) return interaction.reply({ content: 'ايدي غير صحيح أو العضو غير موجود.', ephemeral: true });

            if (interaction.member.roles.highest.position <= member.roles.highest.position && interaction.user.id !== interaction.guild.ownerId) {
                return interaction.reply({ content: 'لا يمكنك معاقبة شخص اعلى منك او في نفس رتبتك.', ephemeral: true });
            }

            const row = new MessageActionRow().addComponents(
                new MessageSelectMenu()
                    .setCustomId(`select_reason_${targetId}`)
                    .setPlaceholder('اختار السبب من هنا')
                    .addOptions([
                        { label: 'استهبال (30 دقيقة)', value: 'reason_1' },
                        { label: 'سب ع الادارة او تخوث (ساعتين)', value: 'reason_2' },
                        { label: 'اسلوب سيء (3 ساعات)', value: 'reason_3' },
                        { label: 'سب دين قذف (7 ايام)', value: 'reason_4' }
                    ])
            );

            return interaction.reply({ content: `اختر العقوبة المناسبة للعضو <@${targetId}>:`, components: [row], ephemeral: true });
        }
    }
});
