const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient, MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed, MessageButton, MessageAttachment, Permissions, TextInputComponent } = require('discord.js');
const { client, db, dbTickets, settings } = require('../../index');
const { createEmbed } = require('../../function/function/Embed');
const { collectPayment } = require('../../function/paymentMethods');
const Config = require('../../config/prices');

function cleanContent(text) {
    return text
        .replace(/(https?:\/\/[^\s]+)/gi, '')
        .replace(/[a-zA-Z0-9-]+\.(com|gg|io)/gi, '')
        .replace(/http/gi, '')
        .replace(/@(everyone|here)/ig, '')
        .replace(/<@!?[0-9]+>/g, '')
        .replace(/<@&[0-9]+>/g, '')
        .replace(/<a?:[a-zA-Z0-9_]+:[0-9]+>/g, '')
        .trim();
}

client.on('messageCreate', async message => {
    if (message.content.startsWith('$mansh')) {
        if (!message.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) && !message.member.roles.cache.has(settings.Admins.DiscordLeder)) return;

        const target = message.mentions.members.first();
        if (!target) return message.reply('يرجى منشن العضو المستهدف.');

        const row = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`admin_choose_here_${target.id}_${message.author.id}`)
                .setLabel('منشور هير')
                .setStyle('PRIMARY'),
            new MessageButton()
                .setCustomId(`admin_choose_every_${target.id}_${message.author.id}`)
                .setLabel('منشور ايفري')
                .setStyle('DANGER')
        );

        await message.reply({
            content: `اختر نوع المنشور الذي تود منحه لـ ${target}:`,
            components: [row]
        });
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu()) return;

    if (interaction.customId === 'select_Buy') {
        const selectedValue = interaction.values[0];

        if (selectedValue == 'Buy_Post') {
            const but = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId('CancelButton')
                    .setLabel('الغاء العملية ؟')
                    .setStyle('DANGER')
            );

            const row = new MessageActionRow()
                .addComponents(
                    new MessageSelectMenu()
                        .setCustomId('PostsBuy')
                        .setPlaceholder(`اختار نوع المنشن الي عاوزة  ${interaction.user.displayName}`)
                        .addOptions([
                            { label: `منشن هير`, value: 'MentionHerePost' },
                            { label: `منشن ايفري`, value: 'MentionEveryPost' },
                        ]),
                );
            await interaction.update({ embeds: [interaction.message.embeds[0].setDescription(`اختار نوع المنشن الي عاوز تشتريه 😊`)], components: [row, but] });
        }
    } else if (interaction.customId == 'PostsBuy') {
        const selectedValue = interaction.values[0];
        const isEvery = selectedValue === 'MentionEveryPost';
        const price = isEvery ? Config.Posts.every : Config.Posts.here;
        const tax = Math.floor(price * (20 / 19) + 1);
        const payment = await collectPayment(interaction, {
            settings,
            productTitle: `عملية شراء منشور مميز منشن ${isEvery ? 'ايفري' : 'هير'}`,
            productDescription: `منشور مميز مع منشن ${isEvery ? 'ايفري' : 'هير'} — السعر: **${price.toLocaleString()} كريدت**`,
            price,
            tax,
            bankId: settings.BankID,
            color: settings.لون_الامبيد,
        });
        if (payment.ok) {
            const DataTicket = await dbTickets.get(`Tickets_Support`);
            const ExitData = DataTicket?.find((t) => t.Ticket === interaction.channel.id);
            if (ExitData) {
                ExitData.Buys = ExitData.Buys == null
                    ? `تم شراء منشور مميز ${isEvery ? 'ايفري' : 'هير'}`
                    : ExitData.Buys + `، تم شراء منشور مميز ${isEvery ? 'ايفري' : 'هير'}`;
                await dbTickets.set(`Tickets_Support`, DataTicket);
            }

            const button = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId(isEvery ? 'postevery' : 'posthere')
                    .setLabel(`اضغط هنا لنشر منشورك`)
                    .setStyle('PRIMARY')
            );

            await interaction.editReply({
                embeds: [createEmbed({
                    interaction,
                    title: 'تمت عملية الشراء بنجاح',
                    color: '#00ff00',
                    description: `تم شراء المنشور عبر **${payment.provider}** ✅\n\nاضغط على الزر بالأسفل واكتب منشورك ليتم نشره.`,
                })],
                components: [button],
            });

            const Log = interaction.guild.channels.cache.get(settings.Rooms.LogPosts);
            if (Log) {
                const logEmbed = createEmbed(interaction, `عملية شراء منشور ناجحة`, null, settings.لون_الامبيد, `
- تم عملية شراء منشور مميز منشن ${isEvery ? 'ايفري' : 'هير'} بنجاح، التفاصيل : 
- الشخص : ${interaction.user}
- السعر : ${price}
- طريقة الدفع : ${payment.provider}
- الوقت : <t:${Math.floor(Date.now() / 1000)}:R>
`);
                await Log.send({ embeds: [logEmbed] });
            }
        }
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;

    if (interaction.customId.startsWith('CopyTransfer_')) {
        const encoded = interaction.customId.slice('CopyTransfer_'.length);
        const transferCode = Buffer.from(encoded, 'base64').toString('utf8');
        await interaction.reply({ content: transferCode, ephemeral: true });
        return;
    }

    if (interaction.customId === 'CancelButton') {
        await interaction.update({ content: 'تم إلغاء العملية.', embeds: [], components: [] });
        return;
    }

    if (interaction.customId.startsWith('admin_choose_')) {
        const parts = interaction.customId.split('_');
        const type = parts[2];
        const targetId = parts[3];
        const adminId = parts[4];

        if (interaction.user.id !== adminId) {
            return interaction.reply({ content: 'هذا الزر مخصص للإداري الذي استخدم الأمر فقط.', ephemeral: true });
        }

        const target = await interaction.guild.members.fetch(targetId);
        const row = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`granted_post${type}_${targetId}`)
                .setLabel('اضغط هنا لنشر منشورك')
                .setStyle('SUCCESS')
        );

        await interaction.update({ content: `تم اختيار منشن ${type} للعضو ${target} بنجاح.`, components: [] });
        await interaction.channel.send({ content: `مرحباً ${target}، تم منحك منشور ${type} من قبل الإدارة. يرجى الضغط على الزر أدناه لكتابة منشورك:`, components: [row] });
        return;
    }

    const isRegularPost = interaction.customId === 'posthere' || interaction.customId === 'postevery';
    const isGrantedPost = interaction.customId.startsWith('granted_posthere_') || interaction.customId.startsWith('granted_postevery_');

    if (isRegularPost || isGrantedPost) {
        let type = '';

        if (isRegularPost) {
            type = interaction.customId === 'posthere' ? 'Here' : 'Every';
        } else {
            const parts = interaction.customId.split('_');
            const pType = parts[1];
            const tId = parts[2];

            if (interaction.user.id !== tId) {
                return interaction.reply({ content: 'هذا الزر غير مخصص لك.', ephemeral: true });
            }
            type = pType === 'posthere' ? 'Here' : 'Every';
        }

        const modal = new Modal()
            .setCustomId(`PostModal${type}`)
            .setTitle(`اتمام عملية نشر منشورك (${type})`);

        const input = new TextInputComponent()
            .setCustomId('ThePost')
            .setLabel("ما هو منشورك ؟")
            .setPlaceholder('ضع منشورك هنا (يمنع استخدام الروابط أو المنشن)')
            .setRequired(true)
            .setStyle('PARAGRAPH');

        modal.addComponents(new MessageActionRow().addComponents(input));
        await interaction.showModal(modal);
    }

    if (interaction.customId.startsWith('control_')) {
        const parts = interaction.customId.split('_');
        const action = parts[1];
        const userId = parts[2];
        const msgId = parts[3];

        if (action === 'del') {
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR)) return;
            const room = interaction.guild.channels.cache.get(settings.Rooms.RoomPosts);
            const msg = await room.messages.fetch(msgId).catch(() => null);
            if (msg) {
                await msg.delete();
                await interaction.reply({ content: 'تم حذف المنشور بنجاح من الروم.', ephemeral: true });
            } else {
                await interaction.reply({ content: 'المنشور محذوف بالفعل أو لم يتم العثور عليه.', ephemeral: true });
            }
        } else if (action === 'info') {
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR)) return;
            await interaction.reply({ content: `صاحب هذا المنشور هو: <@${userId}> (ID: ${userId})`, ephemeral: true });
        }
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isModalSubmit()) return;

    if (interaction.customId === 'PostModalHere' || interaction.customId === 'PostModalEvery') {
        const isEvery = interaction.customId === 'PostModalEvery';
        const rawPost = interaction.fields.getTextInputValue('ThePost');

        const cleanedPost = cleanContent(rawPost);

        if (cleanedPost.length === 0) {
            return await interaction.reply({ content: `منشورك فارغ بعد تصفية المحتوى الممنوع (روابط/منشن/إيموجيات خارجية)!`, ephemeral: true });
        }

        const RoomPost = interaction.guild.channels.cache.get(settings.Rooms.RoomPosts);
        if (!RoomPost) return;

        let webhook;
        try {
            const webhooks = await RoomPost.fetchWebhooks();
            webhook = webhooks.find(wh => wh.owner?.id === client.user.id);
            if (!webhook) {
                webhook = await RoomPost.createWebhook('Posts Webhook', {
                    avatar: client.user.displayAvatarURL({ dynamic: true })
                });
            }
        } catch (err) {
            console.error('خطأ في إنشاء الويبهوك:', err);
            return interaction.reply({ content: 'حدث خطأ أثناء إعداد قناة النشر.', ephemeral: true });
        }

        const memberAvatar = interaction.member.displayAvatarURL({ dynamic: true, size: 256 });
        const memberName = interaction.member.displayName;

        const mainMsg = await webhook.send({
            content: `${cleanedPost}\n\nتواصلوا مع : <@${interaction.user.id}>\n${isEvery ? '@everyone' : '@here'}`,
            username: memberName,
            avatarURL: memberAvatar,
        });

        await webhook.send({
            content: `**المنشور دا مدفوع ونخلي مسؤليتنا من يلي يصير بينكم**`,
            username: memberName,
            avatarURL: memberAvatar,
        });

        await webhook.send({
            files: [settings.ServerInfo.line],
            username: memberName,
            avatarURL: memberAvatar,
        });

        const Log = interaction.guild.channels.cache.get(settings.Rooms.LogPosts);
        if (Log) {
            const controlRow = new MessageActionRow().addComponents(
                new MessageButton().setCustomId(`control_del_${interaction.user.id}_${mainMsg.id}`).setLabel('حذف المنشور').setStyle('DANGER'),
                new MessageButton().setCustomId(`control_info_${interaction.user.id}`).setLabel('استعلام').setStyle('SECONDARY')
            );

            const logEmbed = new MessageEmbed()
                .setTitle('إشعار نشر منشور جديد')
                .setColor(settings.لون_الامبيد)
                .setDescription(`تم نشر منشور جديد بواسطة: ${interaction.user}\nنوع المنشن: ${isEvery ? 'Everyone' : 'Here'}\nرابط المنشور: [اضغط هنا](${mainMsg.url})`)
                .setTimestamp();

            await Log.send({ embeds: [logEmbed], components: [controlRow] });
        }

        const options3 = {
            TitleEm: `تم اكتمال عملية نشر منشورك`,
            ImageEm: null,
            colorEm: settings.لون_الامبيد,
            DesEm: `- تمت عملية النشر بنجاح\n- منشورك نزل في روم المنشورات المميزة ✅`
        };

        const embed3 = createEmbed({
            interaction: interaction,
            title: options3.TitleEm,
            image: options3.ImageEm,
            color: options3.colorEm,
            description: options3.DesEm
        });

        if (interaction.deferred || interaction.replied) {
            await interaction.followUp({ embeds: [embed3], components: [] });
        } else {
            await interaction.update({ embeds: [embed3], components: [] }).catch(async () => {
                await interaction.reply({ embeds: [embed3], ephemeral: true });
            });
        }
    }
});