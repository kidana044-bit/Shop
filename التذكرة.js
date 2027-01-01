const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient,MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed,MessageButton, MessageAttachment, Permissions, TextInputComponent} = require('discord.js');
const { client, db , settings} = require('../../index');
const isGuildOwner = require('../../function/isGuildOwner');

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild) return;
    if (message.content.trim() !== `${settings.prefix}setup-ticket`) return;

    if (!await isGuildOwner(message.guild, message.author.id)) {
        return message.reply('إعداد لوحة التذاكر متاح لمالك السيرفر فقط.');
    }

    const botPermissions = message.channel.permissionsFor(client.user);
    if (!botPermissions?.has(['VIEW_CHANNEL', 'SEND_MESSAGES'])) {
        console.error(`[Tickets] Missing permission to post setup panel in channel ${message.channel.id}`);
        return;
    }
    if (!botPermissions.has('EMBED_LINKS')) {
        return message.reply('البوت يحتاج صلاحية Embed Links لإرسال لوحة التذاكر.');
    }

    try {
        const Emmed = new MessageEmbed()
        .setColor(settings.لون_الامبيد)
        .setAuthor(message.guild.name , message.guild.iconURL({dynamic : true}))
        .setFooter(message.guild.name , message.guild.iconURL({dynamic : true}))
        .setThumbnail( message.guild.iconURL({dynamic : true}))
        .setImage('https://i.postimg.cc/L4f4PjfD/New-Project-45.png')
        .setDescription(`**اذا عندك سؤال , عايز تشتري رتبة / اعلان / منشور مميز الخ.. اختار الدعم الفني
اذا حد نصبك اختار طلب مشهر
اذا عندك شكوى على حد من طاقم الادارة اختار شكاوي على طاقم الادارة
        
ملاحظات :
        
تفتح شكوى و تكون على حد مش من طاقم الادارة = مخالفة
استهبال بالتكتات = مخالفة
تفتح تكت ملهاش علاقة بالي عايزه , مثال : تفتح شكوى و عايز تشتري رتبة = مخالفة
        
المخالفة تختلف حسب الغلطة الي سويتها**`)

const row = new MessageActionRow()
.addComponents(
  new MessageSelectMenu()
  .setCustomId('open_Ticket')
  .setPlaceholder('حابب تفتح تكت ؟')
  .addOptions([
    {
    label: 'الدعم الفني',
    value: 'TicketSupport',
    }, 
    {
     label: 'طلب قاضي',
     value: 'TicketTashher',
    }, 
     {
      label: 'شكوى على إداري',
      value: 'TicketAdminComplaint',
     },
     {
      label: 'Reset Menu',
      value: 'TicketReset',
     },
    
  ]),
);

await message.channel.send({embeds : [Emmed], components : [row]});

    } catch (error) {
        console.error('[Tickets] Failed to post setup panel:', error);
        return message.reply('تعذر إرسال لوحة التذاكر. تأكد من صلاحيات إرسال الرسائل والروابط.');
    }
})

