const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient, MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed, MessageButton, MessageAttachment, Permissions, TextInputComponent } = require('discord.js');
const { client, db, dbTickets, settings } = require('../../index');
const Config = require('../../config/prices');
const { collectPayment } = require('../../function/paymentMethods');

function cleanAdContent(text) {
    return text
        .replace(/@(everyone|here)/ig, '')
        .replace(/<@!?[0-9]+>/g, '')
        .replace(/<@&[0-9]+>/g, '')
        .replace(/<a?:[a-zA-Z0-9_]+:[0-9]+>/g, '')
        .trim();
}

async function startMentionAdPurchase(interaction, type, configuredPrice) {
    const price = Number(configuredPrice);
    if (!Number.isFinite(price) || price <= 0) {
        return interaction.reply({
            content: 'سعر الإعلان بدون منشن غير مضبوط بعد. أضف سعرًا صحيحًا أكبر من صفر إلى `config/prices.js`.',
            ephemeral: true,
        });
    }

    const tax = Math.floor(price * (20 / 19) + 1);
    const mentionLabel = type === 'here' ? 'منشن هير' : type === 'every' ? 'منشن ايفري' : 'بدون منشن';
    const payment = await collectPayment(interaction, {
        settings,
        productTitle: `عملية شراء إعلان ${mentionLabel}`,
        productDescription: `إعلان ${mentionLabel} — السعر: **${price.toLocaleString()} كريدت**`,
        price,
        tax,
        bankId: settings.BankID,
        color: settings.لون_الامبيد,
    });
    if (!payment.ok) return;

    const ticketData = await dbTickets.get('Tickets_Support');
    const ticket = ticketData?.find(item => item.Ticket === interaction.channel.id);
    if (ticket) {
        const purchaseText = `تم شراء إعلان ${mentionLabel}`;
        ticket.Buys = ticket.Buys ? `${ticket.Buys}، ${purchaseText}` : purchaseText;
        await dbTickets.set('Tickets_Support', ticketData);
    }

    const publishButton = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(type === 'here' ? 'adshere' : type === 'every' ? 'adsevery' : 'adsnone')
            .setLabel('اضغط هنا لنشر اعلانك')
            .setStyle('PRIMARY')
    );
    const successEmbed = new MessageEmbed()
        .setColor('#00aa66')
        .setDescription(`تم التحقق من الدفع عبر **${payment.provider}** ✅\n\nاضغط على الزر بالأسفل واكتب إعلانك ليتم نشره.`);
    await interaction.editReply({ embeds: [successEmbed], components: [publishButton] });

    const logChannel = interaction.guild.channels.cache.get(settings.Rooms.LogPosts);
    if (logChannel) {
        const logEmbed = new MessageEmbed()
            .setTitle('عملية شراء إعلان ناجحة')
            .setColor(settings.لون_الامبيد || '#0099ff')
            .setDescription(
                `- النوع: ${mentionLabel}\n- الشخص: ${interaction.user}\n` +
                `- السعر: ${price.toLocaleString()}\n- طريقة الدفع: ${payment.provider}\n` +
                `- الوقت: <t:${Math.floor(Date.now() / 1000)}:R>`
            );
        await logChannel.send({ embeds: [logEmbed] });
    }
}

client.on('messageCreate', async message => {
    if (
        message.author.bot ||
        !message.guild ||
        message.content.trim() !== `${settings.prefix}اعلان -منشن`
    ) return;

    const isAdmin = message.member?.permissions.has(Permissions.FLAGS.ADMINISTRATOR);
    const isAdsLead = message.member?.roles.cache.has(settings.Admins.DiscordLeder);
    if (!isAdmin && !isAdsLead) {
        return message.reply('هذا الأمر متاح للإدارة فقط.');
    }

    const adsRoom = await message.guild.channels.fetch(settings.Rooms.RoomAds).catch(() => null);
    if (!adsRoom || !adsRoom.isText()) {
        return message.reply('روم إعلانات المنشن غير مضبوط أو غير متاح.');
    }

    const menu = new MessageActionRow().addComponents(
        new MessageSelectMenu()
            .setCustomId('mention_ads_panel_select')
            .setPlaceholder('اختر نوع الإعلان')
            .addOptions([
                {
                    label: 'إعلان منشن @here',
                    description: 'مجاني',
                    value: 'here',
                },
                {
                    label: 'إعلان منشن @everyone',
                    description: 'مجاني',
                    value: 'every',
                },
                {
                    label: 'إعلان بدون منشن',
                    description: 'مجاني',
                    value: 'none',
                },
            ])
    );
    const panelEmbed = new MessageEmbed()
        .setColor('#5865F2')
        .setTitle('إعلانات المنشن')
        .setDescription(
            'اختر نوع الإعلان المجاني من القائمة، ثم اكتب إعلانك في النموذج ليُنشر في هذا الروم.'
        );

    try {
        await adsRoom.send({
            embeds: [panelEmbed],
            components: [menu],
            allowedMentions: { parse: [] },
        });
        return message.reply(`تم نشر لوحة الإعلانات في ${adsRoom}.`);
    } catch (error) {
        console.error('تعذر نشر لوحة إعلانات المنشن:', error.message);
        return message.reply('ما قدرت أنشر لوحة الإعلانات. تأكد من صلاحيات البوت في روم الإعلانات.');
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu() || interaction.customId !== 'mention_ads_panel_select') return;

    const typeSuffix = {
        here: 'Here',
        every: 'Every',
        none: 'None',
    }[interaction.values[0]];

    if (!typeSuffix) {
        return interaction.reply({
            content: 'نوع الإعلان غير معروف. اختره من اللوحة مرة ثانية.',
            ephemeral: true,
        });
    }

    const modal = new Modal()
        .setCustomId(`adsModalFree${typeSuffix}`)
        .setTitle('كتابة الإعلان المجاني');
    const post = new TextInputComponent()
        .setCustomId('ThePost')
        .setLabel('ما هو إعلانك؟')
        .setPlaceholder('اكتب إعلانك؛ ستزال المنشنات والروابط من النص')
        .setRequired(true)
        .setStyle('PARAGRAPH');
    modal.addComponents(new MessageActionRow().addComponents(post));
    return interaction.showModal(modal);
});

client.on('messageCreate', async message => {
    if (!message.content.startsWith('$ad')) return;
if (!message.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) && !message.member.roles.cache.has(settings.Admins.DiscordLeder)) return;

    const target = message.mentions.members.first();
    if (!target) return message.reply('يرجى منشن الشخص المستهدف.');

    const row = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`admin_ad_here_${target.id}_${message.author.id}`)
            .setLabel('منشن هير')
            .setStyle('SUCCESS'),
        new MessageButton()
            .setCustomId(`admin_ad_every_${target.id}_${message.author.id}`)
            .setLabel('منشن ايفري')
            .setStyle('DANGER'),
        new MessageButton()
            .setCustomId(`admin_ad_none_${target.id}_${message.author.id}`)
            .setLabel('بدون منشن')
            .setStyle('SECONDARY')
    );

    await message.reply({
        content: `اختر نوع الاعلان الذي تود منحه لـ ${target}:`,
        components: [row]
    });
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
    
    if (interaction.customId.startsWith('admin_ad_')) {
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
                .setCustomId(`gift_ad_${type}_${targetId}`)
                .setLabel('اضغط هنا لكتابة اعلانك')
                .setStyle('PRIMARY')
        );

        await interaction.update({
            content: `تم تحديد نوع الاعلان بنجاح.`,
            components: []
        });

        await interaction.channel.send({
            content: `مرحباً ${target}، تم منحك اعلان ${type} من قبل الإدارة. يرجى الضغط على الزر أدناه لكتابة اعلانك:`,
            components: [row]
        });
        return;
    }
    
    if (interaction.customId.startsWith('gift_ad_')) {
        const parts = interaction.customId.split('_');
        const type = parts[2]; 
        const targetId = parts[3];

        if (interaction.user.id !== targetId) {
            return interaction.reply({ content: 'هذا الزر مخصص للشخص الممنشن فقط!', ephemeral: true });
        }

        const modalCustomId = type === 'here'
            ? 'adsModalFreeHere'
            : type === 'every'
                ? 'adsModalFreeEvery'
                : 'adsModalFreeNone';
        const PostModal = new Modal()
            .setCustomId(modalCustomId)
            .setTitle('اتمام عملية نشر اعلانك');
        
        const ThePost = new TextInputComponent()
            .setCustomId('ThePost')
            .setLabel("ما هو اعلانك ؟")
            .setPlaceholder('قم بوضع اعلانك سيتم حذف المنشنات والاموجيات والروابط تلقائيا')
            .setRequired(true)
            .setStyle('PARAGRAPH'); 
        
        const firstActionRow = new MessageActionRow().addComponents(ThePost);
        PostModal.addComponents(firstActionRow);

        await interaction.showModal(PostModal);
        return;
    }

    if (interaction.customId.startsWith('del_ad_')) {
        if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR)) return interaction.reply({ content: 'لا تمتلك صلاحية.', ephemeral: true });
        const parts = interaction.customId.split('_');
        const msgId = parts[2];
        
        const RoomAds = await interaction.guild.channels.cache.get(settings.Rooms.RoomAds);
        if (RoomAds) {
            const adMessage = await RoomAds.messages.fetch(msgId).catch(() => null);
            if (adMessage) {
                await adMessage.delete().catch(() => {});
                return interaction.reply({ content: 'تم حذف الاعلان بنجاح.', ephemeral: true });
            }
        }
        return interaction.reply({ content: 'لم اتمكن من العثور على الاعلان او تم حذفه مسبقا.', ephemeral: true });
    }
    
    if (interaction.customId.startsWith('info_ad_')) {
        if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR)) return interaction.reply({ content: 'لا تمتلك صلاحية.', ephemeral: true });
        const parts = interaction.customId.split('_');
        const userId = parts[2];
        return interaction.reply({ content: `هذا الاعلان يتبع للمستخدم: <@${userId}> (ID: ${userId})`, ephemeral: true });
    }

    if (interaction.customId === 'adshere') {
        const PostModal = new Modal()
            .setCustomId('adsModalHere')
            .setTitle('اتمام عملية نشر اعلانك');
        const ThePost = new TextInputComponent()
            .setCustomId('ThePost')
            .setLabel("ما هو اعلانك ؟")
            .setPlaceholder('قم بوضع اعلانك سيتم حذف المنشنات والاموجيات تلقائيا')
            .setRequired(true)
            .setStyle('PARAGRAPH'); 
        const firstActionRow = new MessageActionRow().addComponents(ThePost);
        PostModal.addComponents(firstActionRow);
        await interaction.showModal(PostModal);
    } else if (interaction.customId === 'adsevery') {
        const PostModal = new Modal()
            .setCustomId('adsModalEvery')
            .setTitle('اتمام عملية نشر اعلانك');
        const ThePost = new TextInputComponent()
            .setCustomId('ThePost')
            .setLabel("ما هو اعلانك ؟")
            .setPlaceholder('قم بوضع اعلانك سيتم حذف المنشنات والاموجيات تلقائيا')
            .setRequired(true)
            .setStyle('PARAGRAPH'); 
        const firstActionRow = new MessageActionRow().addComponents(ThePost);
        PostModal.addComponents(firstActionRow);
        await interaction.showModal(PostModal);
    } else if (interaction.customId === 'adsnone') {
        const PostModal = new Modal()
            .setCustomId('adsModalNone')
            .setTitle('اتمام عملية نشر اعلانك');
        const ThePost = new TextInputComponent()
            .setCustomId('ThePost')
            .setLabel('ما هو اعلانك ؟')
            .setPlaceholder('ضع الإعلان هنا بدون منشن')
            .setRequired(true)
            .setStyle('PARAGRAPH');
        PostModal.addComponents(new MessageActionRow().addComponents(ThePost));
        await interaction.showModal(PostModal);
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu()) return;
  
    if (interaction.customId === 'select_Buy') {
        const selectedValue = interaction.values[0];
  
        if (selectedValue == 'Buy_Ads_Mention') {
            const but = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId('CancelButton')
                    .setLabel('الغاء العملية ؟')
                    .setStyle('DANGER')
            );

            const row = new MessageActionRow()
                .addComponents(
                    new MessageSelectMenu()
                        .setCustomId('AdsBuyV2')
                        .setPlaceholder(`اختار نوع المنشن الي عاوزة  ${interaction.user.displayName}`)
                        .addOptions([
                            {
                                label: `منشن هير`,
                                value: 'MentionHereAds',
                            },
                            {
                                label: `منشن ايفري`,
                                value: 'MentionEveryAds',
                            },
                            {
                                label: 'إعلان بدون منشن',
                                description: Number(Config.ads.noMention) > 0
                                    ? `السعر: ${Number(Config.ads.noMention).toLocaleString()} كريدت`
                                    : 'السعر غير مضبوط بعد',
                                value: 'MentionNoAds',
                            },
                        ]),
                );

            const embedMsg = new MessageEmbed()
                .setColor(settings.لون_الامبيد || '#0099ff')
                .setDescription(`اختار نوع المنشن الي عاوز تشتريه 😊`);

            await interaction.update({ embeds: [embedMsg], components: [row, but] });
        }
    } else if (interaction.customId == 'AdsBuy') {
        const selectedValue = interaction.values[0];

        if (selectedValue === 'MentionHereAds') {
            const price = Config.ads.here;
            const tax = Math.floor(price * (20 / 19) + 1);
            const transferCode = `#credit ${settings.BankID} ${tax}`;

            const embed = new MessageEmbed()
                .setTitle(`عملية شراء اعلان منشن هير`)
                .setColor(settings.لون_الامبيد || '#0099ff')
                .setDescription(`لأكمال عملية شراء الاعلان , يرجي نسخ الكود بالاسفل واتمام عملية التحويل (لديك دقيقتين للتحويل)\n\n \`\`\`${transferCode}\`\`\``);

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
                const ExitData = DataTicket?.find((t) => t.Ticket == interaction.channel.id);
                if (ExitData) {
                    if (ExitData.Buys == null) {
                        ExitData.Buys = ["تم شراء اعلان هير"];
                    } else {
                        ExitData.Buys += "تم شراء اعلان هير";
                    }
                    await dbTickets.set(`Tickets_Support`, DataTicket);
                }

                const button = new MessageActionRow().addComponents(
                    new MessageButton()
                    .setCustomId('adshere')
                    .setLabel(`اضغط هنا لنشر اعلانك`)
                    .setStyle('PRIMARY')
                );

                const successEmbed = new MessageEmbed()
                    .setColor(settings.لون_الامبيد || '#0099ff')
                    .setDescription(`**- تمت عملية الشراء بنجاح ✅\n\n اضغط علي الزر بالاسفل وضع اعلانك لكي يتم نشره**`);

                await interaction.editReply({
                    embeds: [successEmbed],
                    components: [button],
                });

                const Log = await interaction.guild.channels.cache.get(settings.Rooms.LogPosts);
                if (Log) {
                    const logEmbed = new MessageEmbed()
                        .setTitle(`عملية شراء اعلان ناجحة`)
                        .setColor(settings.لون_الامبيد || '#0099ff')
                        .setDescription(`\n- تم عملية شراء اعلان  منشن هير بنجاح , التفاصيل :\n- الشخص : ${interaction.user}\n- السعر : ${price}\n- الوقت : <t:${Math.floor(Date.now() / 1000)}:R>`);
                    await Log.send({ embeds: [logEmbed] });
                }

            } catch (error) {
                const failEmbed = new MessageEmbed()
                    .setColor(settings.لون_الامبيد || '#ff0000')
                    .setDescription(`لقد انتهى الوقت (دقيقتين)، أو عملية التحويل غير صحيحة، تم الغاء العملية ${interaction.user}`);
                await interaction.editReply({
                    embeds: [failEmbed],
                    components: [],
                });
            }

        } else if (selectedValue === 'MentionEveryAds') {
            const price = Config.ads.every;
            const tax = Math.floor(price * (20 / 19) + 1);
            const transferCode = `#credit ${settings.BankID} ${tax}`;

            const embed = new MessageEmbed()
                .setTitle('عملية شراء اعلان منشن ايفري')
                .setColor(settings.لون_الامبيد || '#0099ff')
                .setDescription(`لأكمال عملية شراء الاعلان , يرجي نسخ الكود بالاسفل واتمام عملية التحويل (لديك دقيقتين للتحويل)\n\n \`\`\`${transferCode}\`\`\``);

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
                const isMoneyBag = m.content.includes(':moneybag:') || m.content.includes('💵');
                const hasBank = m.content.includes(settings.BankID);
                const hasUser = m.content.includes(interaction.user.username) || m.content.includes(interaction.user.id);
                const hasPrice = m.content.includes(String(price));
                return isMoneyBag && hasBank && hasUser && hasPrice;
            };

            try {
                await interaction.channel.awaitMessages({ filter, max: 1, time: 120000, errors: ['time'] });

                const DataTicket = await dbTickets.get(`Tickets_Support`);
                const ExitData = DataTicket?.find((t) => t.Ticket == interaction.channel.id);
                if (ExitData) {
                    if (ExitData.Buys == null) {
                        ExitData.Buys = "تم شراء اعلان ايفري";
                    }
                    await dbTickets.set(`Tickets_Support`, DataTicket);
                }

                const button = new MessageActionRow().addComponents(
                    new MessageButton()
                    .setCustomId('adsevery')
                    .setLabel(`اضغط هنا لنشر اعلانك`)
                    .setStyle('PRIMARY')
                );

                const successEmbed = new MessageEmbed()
                    .setColor(settings.لون_الامبيد || '#0099ff')
                    .setDescription(`**- تمت عملية الشراء بنجاح ✅\n\n اضغط علي الزر بالاسفل وضع اعلانك لكي يتم نشره**`);

                await interaction.editReply({
                    embeds: [successEmbed],
                    components: [button],
                });

                const Log = await interaction.guild.channels.cache.get(settings.Rooms.LogPosts);
                if (Log) {
                    const logEmbed = new MessageEmbed()
                        .setTitle(`عملية شراء اعلان ناجحة`)
                        .setColor(settings.لون_الامبيد || '#0099ff')
                        .setDescription(`\n- تم عملية شراء اعلان منشن ايفري بنجاح , التفاصيل :\n- الشخص : ${interaction.user}\n- السعر : ${price}\n- الوقت : <t:${Math.floor(Date.now() / 1000)}:R>`);
                    await Log.send({ embeds: [logEmbed] });
                }

            } catch (error) {
                const failEmbed = new MessageEmbed()
                    .setColor(settings.لون_الامبيد || '#ff0000')
                    .setDescription(`لقد انتهى الوقت (دقيقتين)، أو عملية التحويل غير صحيحة، تم الغاء العملية ${interaction.user}`);
                await interaction.editReply({
                    embeds: [failEmbed],
                    components: [],
                });
            }
        }
    }
});

module.exports = { startMentionAdPurchase };

client.on('interactionCreate', async interaction => {
    if (!interaction.isModalSubmit()) return;
    
    if ([
        'adsModalHere',
        'adsModalEvery',
        'adsModalNone',
        'adsModalFreeHere',
        'adsModalFreeEvery',
        'adsModalFreeNone',
    ].includes(interaction.customId)) {
        const isFree = interaction.customId.startsWith('adsModalFree');
        const type = interaction.customId.endsWith('Here')
            ? 'Here'
            : interaction.customId.endsWith('Every')
                ? 'Every'
                : 'None';
        const mention = type === 'Here' ? '@here' : type === 'Every' ? '@everyone' : '';
        const mentionLabel = type === 'Here' ? 'منشن هير' : type === 'Every' ? 'منشن ايفري' : 'بدون منشن';
        const RoomAds = interaction.guild.channels.cache.get(settings.Rooms.RoomAds);
        if (!RoomAds) {
            return interaction.reply({ content: 'لم أجد روم الإعلانات المضبوط.', ephemeral: true });
        }
        let ThePost = interaction.fields.getTextInputValue('ThePost');
        
        ThePost = cleanAdContent(ThePost);
        if (ThePost === '') return await interaction.reply({ content: `لا يمكن نشر اعلان فارغ.`, ephemeral: true });

        const adMsg = await RoomAds.send({
            content: `${ThePost}${mention ? `\n${mention}` : ''}`,
            allowedMentions: { parse: mention ? ['everyone'] : [] },
        });
        await RoomAds.send({
            content: isFree
                ? '**هذا الإعلان مجاني ومقدم من الإدارة.**'
                : '**الاعلان دا مدفوع ونخلي مسؤليتنا من اي شي يصير بينكم**',
        });
        await RoomAds.send({ files: [settings.ServerInfo.line] });
        
        const embed = new MessageEmbed()
            .setTitle(isFree ? 'تم نشر إعلانك المجاني' : 'تم اكتمال عملية شراء اعلانك')
            .setColor(settings.لون_الامبيد || '#0099ff')
            .setDescription(isFree
                ? `- تم نشر إعلانك المجاني (${mentionLabel}) بنجاح\n- اعلانك نزل في روم اعلانات المنشن ✅`
                : `- تمت عملية شرائك لإعلان ${mentionLabel} بنجاح\n- اعلانك نزل في روم اعلانات المنشن ✅`);
        
        if (interaction.deferred || interaction.replied) {
            await interaction.followUp({ embeds: [embed], components: [] });
        } else {
            await interaction.update({ embeds: [embed], components: [] }).catch(async () => {
                await interaction.reply({ embeds: [embed], ephemeral: true });
            });
        }

        const Log = await interaction.guild.channels.cache.get(settings.Rooms.LogPosts);
        if (Log) {
            const rowLog = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId(`del_ad_${adMsg.id}`)
                    .setLabel('حذف الاعلان')
                    .setStyle('DANGER'),
                new MessageButton()
                    .setCustomId(`info_ad_${interaction.user.id}`)
                    .setLabel('استعلام')
                    .setStyle('SECONDARY')
            );
            
            const logEmbed = new MessageEmbed()
                .setTitle(isFree ? 'إعلان مجاني تم نشره' : `إعلان ${mentionLabel} تم نشره`)
                .setDescription(`صاحب الاعلان: ${interaction.user}\nالنوع: ${mentionLabel}`)
                .setColor(settings.لون_الامبيد || '#0099ff');
            
            await Log.send({ embeds: [logEmbed], components: [rowLog] });
        }
    }
});
