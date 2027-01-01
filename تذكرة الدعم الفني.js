const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient,MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed,MessageButton, MessageAttachment, Permissions, TextInputComponent} = require('discord.js');
const { client, db ,TC , dbTickets , settings} = require('../../index');
const { getTicketSetup, ticketSetupHint } = require('../../function/guildTicketConfig');

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu()) return
    if (interaction.customId == 'open_Ticket'){
        const selectedValue = interaction.values[0];
        if (selectedValue === 'TicketReset') {
            await interaction.update({ components: interaction.message.components });
            return interaction.followUp({
                content: 'تمت إعادة ضبط القائمة. اختر نوع التذكرة من القائمة مرة أخرى.',
                ephemeral: true,
            });
        }
        const isAdminComplaint = selectedValue === 'TicketAdminComplaint';
        if (selectedValue == 'TicketSupport' || isAdminComplaint){

    await interaction.deferReply({ephemeral : true})
    const data = await db.get(`BlackList`)
    const ex = await data?.find((t) => t.userid == interaction.user.id && t.type == 'تكت')
    if (ex)return await interaction.editReply({content : `**لديك بلاك ليست تكت , لا يمكنك انشاء تذكره | ❌**`})




    const countKey = isAdminComplaint ? 'AdminComplaint' : 'Supp';
    const DataCount = await TC.get(countKey)
    const DataTicket = await dbTickets.get(`Tickets_Support`);
    const ExitTicket = DataTicket?.find((t) => t.userid == interaction.user.id);
    
    if (ExitTicket && ExitTicket.type == 'open') {
        return await interaction.editReply({content: `**لديك تذكرة بالفعل يجب إغلاقها أولا <#${ExitTicket.Ticket}> | 😅**`});
    }
    


    const { category, staffRole } = await getTicketSetup(interaction.guild, 'support');
    if (!staffRole) return await interaction.editReply({ content: ticketSetupHint('support') });

    const ticketMember = interaction.member?.roles?.add
        ? interaction.member
        : await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!ticketMember) {
        return await interaction.editReply({ content: 'تعذر التحقق من عضويتك في السيرفر. حاول مرة أخرى.' });
    }

    await interaction.editReply({
        content: isAdminComplaint
            ? '**جاري إنشاء تذكرة الشكوى الإدارية الآن...**'
            : '**جاري إنشاء تذكرة الدعم الفني الآن...**'
    });

    let Ticket;
    try {
        Ticket = await interaction.guild.channels.create(
            `${isAdminComplaint ? 'complaint-admin' : 'support'}-${DataCount?.count || 1}`,
            {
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
            }
        );
    } catch (error) {
        console.error('[Tickets] Failed to create support or admin-complaint ticket:', error);
        return await interaction.editReply({
            content: 'تعذر إنشاء التذكرة. تأكد أن للبوت صلاحية Manage Channels وأن إعداد تصنيف الدعم ورتبة الفريق صحيح عبر /ticket-setup.'
        });
    }

    if (DataCount){
       DataCount.count ++
       await TC.set(countKey,DataCount )
    }else {
       await TC.set(countKey, {
           count : 1
       })
    }

    const Emmed = new MessageEmbed()
    .setColor(settings.لون_الامبيد)
    .setAuthor(interaction.guild.name , interaction.guild.iconURL({dynamic : true}))
    .setFooter(interaction.guild.name , interaction.guild.iconURL({dynamic : true}))
    .setThumbnail( interaction.guild.iconURL({dynamic : true}))
    .setImage('https://media.discordapp.net/attachments/1207553954515255327/1207598850710183936/18.png?ex=65e03b12&is=65cdc612&hm=6e8f4bf5c803316aa65173a5e118f19496dfcf35e0e5f57bd597e1d57d9e6be0&=&format=webp&quality=lossless&width=1919&height=599')
    .setDescription(isAdminComplaint
        ? `**أهلًا بك في تذكرة الشكوى الإدارية. اكتب اسم الإداري وتفاصيل الشكوى، وأرفق الأدلة المتاحة. يتولى فريق الدعم مراجعتها.**`
        : `**- اهلا وسهلا في تكت الدعم الفني الجديدة\n\n- يمكنك شراء شي معين اذا كنت عضو من خلال الازرار بالاسفل**`)

    const Buttons = new MessageActionRow();
    if (!isAdminComplaint) {
        Buttons.addComponents(
            new MessageButton()
        .setCustomId('BuyShop')
        .setLabel('الشراء')
        .setStyle('SUCCESS'), 
        
        new MessageButton()
        .setCustomId('AdminsHelp')
        .setLabel('مساعد الادارة')        .setStyle('SECONDARY'),
        );
    }

    Buttons.addComponents(
        new MessageButton()
        .setCustomId('ClaimTicket')
        .setLabel('استلام التذكرة')
        .setStyle('SECONDARY'), 
        
        new MessageButton()
        .setCustomId('CloseTicket')
        .setLabel('احذف التذكرة')
        .setStyle('DANGER'),
    ); 


    const row = new MessageActionRow()
    .addComponents(
      new MessageSelectMenu()
      .setCustomId('select_Ticket')
      .setPlaceholder('اقدر اساعدك ف حاجه يباشا ؟')
      .addOptions([
        {
        label: 'ازاي ابيع منتجات ف ديكستر ؟',
        value: 'ازاي ابيع منتجات ف ديكستر ؟',
        }, 
        {
         label: 'في حد نصب عليا',
         value: 'في حد نصب عليا',
        }, 
        {
            label: 'في حد زاود ومشتراش مني !',
            value: 'في حد زاود ومشتراش مني !',
        }, 
        {
            label: 'لي المنشور بتاعي بيتحذف ؟',
            value: 'لي المنشور بتاعي بيتحذف ؟',
        }, 
        {
            label: 'اي سبب سحب الرتبة ؟',
            value: 'اي سبب سحب الرتبة ؟',
        }, 
        {
            label: 'لي مقدرش اكتب فالشات العام ؟',
            value: 'لي مقدرش اكتب فالشات العام ؟',
        },   
      ]),
    );
     
    await dbTickets.push(`Tickets_Support`, {
        userid : interaction.user.id , 
        time : `<t:${Math.floor(Date.now() / 1000)}:R>`, 
        claim : null , 
        transcrept : null , 
        Buys : null , 
        NameTicket : Ticket.name,
        Ticket : Ticket.id , 
        TicketKind: isAdminComplaint ? 'admin_complaint' : 'support',
        type : 'open'
    })
    
    const ticketComponents = isAdminComplaint ? [Buttons] : [Buttons, row];
    await Ticket.send({content : `${interaction.user} || ${staffRole}`, embeds : [Emmed], components : ticketComponents})

   

    const categoryNote = category
        ? ''
        : '\nملاحظة: لم يعد تصنيف التذاكر مضبوطًا؛ أُنشئت التذكرة خارج التصنيف. يمكن لمالك السيرفر تحديثه عبر /ticket-setup support.';
    await interaction.editReply({content : `**تم إنشاء التذكرة بنجاح ${Ticket} | ✅**${categoryNote}`})

       
        }

    }
})