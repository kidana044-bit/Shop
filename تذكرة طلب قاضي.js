const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient,MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed,MessageButton, MessageAttachment, Permissions, TextInputComponent} = require('discord.js');
const { client, db ,TC , dbTickets , settings} = require('../../index');
const { getTicketSetup, ticketSetupHint } = require('../../function/guildTicketConfig');

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu()) return
    if (interaction.customId == 'open_Ticket'){
        const selectedValue = interaction.values[0];
 if (selectedValue == 'TicketTashher'){

    await interaction.deferReply({ephemeral : true})
    const data = await db.get(`BlackList`)
    const ex = await data?.find((t) => t.userid == interaction.user.id && t.type == 'تكت')
    if (ex)return await interaction.editReply({content : `**لديك بلاك ليست تكت , لا يمكنك انشاء تذكره | ❌**`})

    
    const DataCount = await TC.get(`Tashher`)
    const DataTicket = await dbTickets.get(`Tickets_Tashher`)
    const ExitTicket = await DataTicket?.find((t) => t.userid == interaction.user.id)
    if (ExitTicket && ExitTicket.type == 'open') return await interaction.editReply({content : `**لديك تذكرة بالفعل يجب اغلاقها اولا <#${ExitTicket.Ticket}> | 😅**`})


    const { category, staffRole } = await getTicketSetup(interaction.guild, 'judge');
    if (!staffRole) return await interaction.editReply({ content: ticketSetupHint('judge') });

    const ticketMember = interaction.member?.roles?.add
        ? interaction.member
        : await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!ticketMember) {
        return await interaction.editReply({ content: 'تعذر التحقق من عضويتك في السيرفر. حاول مرة أخرى.' });
    }

    await interaction.editReply({content : `**جاري إنشاء تذكرة طلب القاضي الآن...**`})

    let Ticket;
    try {
        Ticket = await interaction.guild.channels.create(`قضاة-${DataCount?.count || 1}`, {
            type: 'GUILD_TEXT',
            parent: category?.id,
            permissionOverwrites: [
                {
                    id: interaction.guild.roles.everyone,
                    deny: ['VIEW_CHANNEL'],
                },
                {
                    id: ticketMember,
                    allow: ['VIEW_CHANNEL', 'SEND_MESSAGES', 'ATTACH_FILES', 'READ_MESSAGE_HISTORY']
                },
                {
                    id: staffRole,
                    allow: ['VIEW_CHANNEL', 'SEND_MESSAGES', 'ATTACH_FILES', 'READ_MESSAGE_HISTORY']
                }
            ]
        });
    } catch (error) {
        console.error('[Tickets] Failed to create judge ticket:', error);
        return await interaction.editReply({
            content: 'تعذر إنشاء تذكرة طلب القاضي. تأكد أن للبوت صلاحية Manage Channels وأن إعداد التصنيف والرتبة صحيح عبر /ticket-setup.'
        });
    }

    if (DataCount){
       DataCount.count ++
       await TC.set(`Tashher`,DataCount )
    }else {
       await TC.set(`Tashher`, {
           count : 1
       })
    }

    const Emmed = new MessageEmbed()
    .setColor(settings.لون_الامبيد)
    .setAuthor(interaction.guild.name , interaction.guild.iconURL({dynamic : true}))
    .setFooter(interaction.guild.name , interaction.guild.iconURL({dynamic : true}))
    .setThumbnail( interaction.guild.iconURL({dynamic : true}))
    .setImage('https://cdn.discordapp.com/attachments/1501893248086577262/1502612241399287848/cbd485b9ceed8d69.png?ex=6a005833&is=69ff06b3&hm=8ff643b5d8df916128d358e422bb12df488ef51b95696b030df956a9b14a7cc1&')
    .setDescription(`**- مرحبا عزيزي العضو , انت هنا في تذكرة طلب قاضي لأخذ حقك\n- يمكنك الضغط علي الزر بالاسفل (تقديم بلاغ) وقم بتعبئة البيانات المطلوبة منك لكي يتم استلام بلاغك\n- يجب عليك ملأ النموزج بشكل كامل وايضا ارسال الدلائل المطلوبه منك فقط لا غير !**`)

    const Buttons = new MessageActionRow().addComponents(     
        new MessageButton()
        .setCustomId('Apply_Blag')
        .setLabel('تقديم بلاغ لتشهير نصاب')
        .setStyle('SECONDARY'),

        new MessageButton()
        .setCustomId('ClaimTicket_Tashher')
        .setLabel('استلام التذكرة')
        .setStyle('SECONDARY'), 
        
        new MessageButton()
        .setCustomId('CloseTicket')
        .setLabel('احذف التذكرة')
        .setStyle('DANGER'),
    ); 


    await dbTickets.push(`Tickets_Tashher`, {
        userid : interaction.user.id , 
        time : `<t:${Math.floor(Date.now() / 1000)}:R>`, 
        claim : null , 
        transcrept : null , 
        NameTicket : Ticket.name,
        Ticket : Ticket.id , 
        type : 'open'
    })
    
    await Ticket.send({content : `${interaction.user} || ${staffRole}`, embeds : [Emmed], components : [Buttons]})

   
    const categoryNote = category
        ? ''
        : '\nملاحظة: لم يعد تصنيف التذاكر مضبوطًا؛ أُنشئت التذكرة خارج التصنيف. يمكن لمالك السيرفر تحديثه عبر /ticket-setup judge.';
    await interaction.editReply({content : `**تم إنشاء التذكرة بنجاح ${Ticket} | ✅**${categoryNote}`})

       
        }

    }
})