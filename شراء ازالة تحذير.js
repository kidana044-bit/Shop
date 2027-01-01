const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient, MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed, MessageButton, MessageAttachment, Permissions, TextInputComponent } = require('discord.js');
const { client, db, dbTickets, settings } = require('../../index');
const Roles = require('../../config/Roles');
const config = require('../../config/prices');
const { createEmbed } = require('../../function/function/Embed');

function generateInvoiceId() {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `INV-${timestamp}-${random}`;
}

async function sendInvoice(interaction, invoiceData) {
    const {
        invoiceId,
        buyerUser,
        buyerMember,
        bankId,
        bankUser,
        productName,
        price,
        tax,
        purchaseTime,
        executed
    } = invoiceData;

    const invoiceEmbed = new MessageEmbed()
        .setTitle(`🧾 فاتورة شراء | Invoice`)
        .setColor('#2b2d31')
        .setThumbnail(buyerUser.displayAvatarURL({ dynamic: true }))
        .addField('📋 معلومات الفاتورة', [
            `> 🆔 **رقم الفاتورة:** \`${invoiceId}\``,
            `> 📅 **تاريخ الفاتورة:** <t:${purchaseTime}:F>`,
            `> ⏱️ **منذ:** <t:${purchaseTime}:R>`,
        ].join('\n'), false)
        .addField('🛒 تفاصيل المنتج', [
            `> 📦 **المنتج:** ${productName}`,
            `> 💰 **السعر الأصلي:** \`${price}\` كريدت`,
            `> 🧾 **مع الضريبة:** \`${tax}\` كريدت`,
            `> ✅ **تم التنفيذ:** ${executed ? 'نعم ✅' : 'لا ❌'}`,
        ].join('\n'), false)
        .addField('👤 معلومات المشتري', [
            `> 🆔 **الأيدي:** \`${buyerUser.id}\``,
            `> 👤 **اليوزر:** \`${buyerUser.username}\``,
            `> 🏷️ **الذكر:** ${buyerUser}`,
        ].join('\n'), true)
        .addField('🏦 معلومات البنك', [
            `> 🆔 **أيدي البنك:** \`${bankId}\``,
            `> 🤖 **بوت البنك:** <@${bankId}>`,
        ].join('\n'), true)
        .setFooter({ text: `رقم الفاتورة: ${invoiceId}` })
        .setTimestamp();

    const purchaseChannel = interaction.channel;
    const invoiceChannel = interaction.guild.channels.cache.get(settings.Rooms.LogAdminHelper);

    try {
        await buyerUser.send({ embeds: [invoiceEmbed] }).catch(() => {});
    } catch {}

    try {
        await purchaseChannel.send({ embeds: [invoiceEmbed] });
    } catch {}

    if (invoiceChannel) {
        try {
            await invoiceChannel.send({ embeds: [invoiceEmbed] });
        } catch {}
    }
}

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu()) return;

    if (interaction.customId === 'select_Buy') {
        const selectedValue = interaction.values[0];
        if (selectedValue == 'Buy_Remove_Warn') {
            const user = interaction.member;
            const userWarnRoles = Roles.WarnsRole[0];

            const hasWarn25 = user.roles.cache.has(userWarnRoles.Warn25);
            const hasWarn50 = user.roles.cache.has(userWarnRoles.warn50);
            const hasWarn100 = user.roles.cache.has(userWarnRoles.warn100);

            const but = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId('CancelButton')
                    .setLabel('الغاء العملية ؟')
                    .setStyle('DANGER')
            );

            if (hasWarn100) {
                return await interaction.update({ embeds: [interaction.message.embeds[0].setDescription(`للأسف انت معاك وارن 100 متقدرش تشيله 😥`)], components: [but] });
            }

            if (hasWarn50) {
                const row = new MessageActionRow().addComponents(
                    new MessageButton()
                        .setCustomId('remove_warn_50')
                        .setLabel('حذف وارن 50')
                        .setStyle('SECONDARY')
                );
                await interaction.update({ embeds: [interaction.message.embeds[0].setDescription(`اختار التحذير الي عاوز تشيله 😊`)], components: [row, but] });
            } else if (hasWarn25) {
                const row = new MessageActionRow().addComponents(
                    new MessageButton()
                        .setCustomId('remove_warn_25')
                        .setLabel('حذف وارن 25')
                        .setStyle('SECONDARY')
                );
                await interaction.update({ embeds: [interaction.message.embeds[0].setDescription(`اختار التحذير الي عاوز تشيله 😊`)], components: [row, but] });
            } else {
                await interaction.update({ embeds: [interaction.message.embeds[0].setDescription(`مش معاك تحذيرات عشان تشيلها 😶`)], components: [but] });
            }
        }
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;

    if (interaction.customId == 'remove_warn_25' || interaction.customId == 'remove_warn_50') {
        const isW50 = interaction.customId == 'remove_warn_50';
        const price = isW50 ? config.RemoveWarns.W50 : config.RemoveWarns.W25;
        const tax = Math.floor(price * (20 / 19) + 1);
        const warnRoleID = isW50 ? Roles.WarnsRole[0].warn50 : Roles.WarnsRole[0].Warn25;
        const transferCode = `#credit ${settings.BankID} ${tax}`;

        const options = {
            TitleEm: `عملية ازالة وارن ${isW50 ? '50' : '25'}`,
            colorEm: settings.لون_الامبيد,
            DesEm: `لأكمال العملية ، يرجى تحويل المبلغ المطلوب خلال دقيقتين:\n\n \`${transferCode}\``
        };

        const embedData = {
            interaction: interaction,
            title: options.TitleEm,
            image: null,
            color: options.colorEm,
            description: options.DesEm,
        };

        const embed = createEmbed(embedData);

        const actionRow = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`CopyTransfer_${Buffer.from(transferCode).toString('base64')}`)
                .setLabel('نسخ التحويل')
                .setStyle('SUCCESS'),
            new MessageButton()
                .setCustomId('CancelButton')
                .setLabel('الغاء العملية ؟')
                .setStyle('DANGER')
        );

        await interaction.update({ embeds: [embed], components: [actionRow] });

        const filter = m => {
            if (m.author.id !== settings.Probot) return false;
            const isMoneyBag = m.content.includes(':moneybag:') || m.content.includes('تحويل');
            const hasBank = m.content.includes(settings.BankID);
            const hasUser = m.content.includes(interaction.user.username) || m.content.includes(interaction.user.id);
            const hasPrice = m.content.includes(String(price));
            return isMoneyBag && hasBank && hasUser && hasPrice;
        };

        try {
            await interaction.channel.awaitMessages({ filter, max: 1, time: 120000, errors: ['time'] });

            const DataTicket = await dbTickets.get(`Tickets_Support`);
            const ExitData = DataTicket?.find((t) => t.Ticket === interaction.channel.id);
            if (ExitData) {
                const buyText = `تم شراء ازالة وارن ${isW50 ? '50' : '25'}`;
                if (ExitData.Buys == null) {
                    ExitData.Buys = buyText;
                } else {
                    ExitData.Buys += `، ` + buyText;
                }
                await dbTickets.set(`Tickets_Support`, DataTicket);
            }

            await interaction.member.roles.remove(warnRoleID);
            await interaction.editReply({
                embeds: [interaction.message.embeds[0].setDescription(`- عملية ازالة وارن ${isW50 ? '50' : '25'} ناجحه ✅\n- تمت العملية بنجاح ، دلوقتي اتشال منك الوارن`)],
                components: [],
            });

            const invoiceId = generateInvoiceId();
            const purchaseTime = Math.floor(Date.now() / 1000);

            await sendInvoice(interaction, {
                invoiceId,
                buyerUser: interaction.user,
                buyerMember: interaction.member,
                bankId: settings.BankID,
                productName: `إزالة وارن ${isW50 ? '50' : '25'}`,
                price,
                tax,
                purchaseTime,
                executed: true
            });

            const Log = interaction.guild.channels.cache.get(settings.Rooms.LogRoles);
            if (Log) {
                const logEmbed = createEmbed({
                    interaction: interaction,
                    title: `عملية إزالة تحذير ناجحة`,
                    color: '#00ff00',
                    description: `- الشخص : ${interaction.user}\n- نوع التحذير : ${isW50 ? '50' : '25'}\n- السعر : ${price}\n- رقم الفاتورة : \`${invoiceId}\`\n- الوقت : <t:${Math.floor(Date.now() / 1000)}:R>`
                });
                await Log.send({ embeds: [logEmbed] });
            }

        } catch (error) {
            await interaction.editReply({
                embeds: [interaction.message.embeds[0].setDescription(`لقد انتهى الوقت (دقيقتين)، لا تقم بالتحويل الآن ${interaction.user}`)],
                components: [],
            });
        }
    }

    if (interaction.customId === 'CancelButton') {
        await interaction.update({ content: 'تم إلغاء العملية.', embeds: [], components: [] });
    }

    if (interaction.customId.startsWith('CopyTransfer_')) {
        const encoded = interaction.customId.slice('CopyTransfer_'.length);
        const transferCode = Buffer.from(encoded, 'base64').toString('utf8');
        await interaction.reply({ content: transferCode, ephemeral: true });
    }
});