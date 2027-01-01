const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient,MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed,MessageButton, MessageAttachment, Permissions, TextInputComponent} = require('discord.js');
const { client, db , settings} = require('../../index');
const { createEmbed  } = require('../../function/function/Embed')

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild) return;

    const [command, mentionOrId] = message.content.trim().split(/\s+/, 2);
    if (command !== `${settings.prefix}come`) return;

    const isGuildOwner = (message.guild.ownerId || message.guild.ownerID) === message.author.id;
    const hasStaffRole = message.member?.roles?.cache?.has(settings.Admins.DiscordStaff);
    const hasAdministratorPermission = message.member?.permissions?.has('ADMINISTRATOR');
    if (!isGuildOwner && !hasStaffRole && !hasAdministratorPermission) {
        return message.reply('أمر `$come` متاح لمالك السيرفر أو لرتبة طاقم الإدارة.').catch(() => {});
    }

    const mentionedMember = message.mentions.members.first();
    const mentionMatch = String(mentionOrId || '').match(/^<@!?(\d{15,22})>$/);
    const targetId = mentionedMember?.id ||
        mentionMatch?.[1] ||
        (/^\d{15,22}$/.test(String(mentionOrId || '')) ? mentionOrId : null);

    if (!targetId) {
        return message.reply('استخدم الأمر بهذا الشكل: `$come @العضو` أو `$come ID العضو`.').catch(() => {});
    }

    try {
        const targetMember = mentionedMember ||
            message.guild.members.cache.get(targetId) ||
            await message.guild.members.fetch(targetId).catch(() => null);

        if (!targetMember) {
            return message.reply('لم أجد هذا العضو في السيرفر. تأكد من المنشن أو الـ ID.').catch(() => {});
        }

        const announcement = await message.reply({
            embeds: [createEmbed({
                interaction: message,
                title: 'استدعاء عضو',
                description: `تم استدعاء العضو ${targetMember}`,
            })],
        });

        const buttons = new MessageActionRow().addComponents(
            new MessageButton()
                .setLabel('اضغط هنا')
                .setURL(`https://discord.com/channels/${message.guild.id}/${message.channel.id}/${announcement.id}`)
                .setStyle('LINK'),
        );
        const directMessageEmbed = createEmbed({
            interaction: message,
            description: `**مرحبًا ${targetMember}، تم استدعاؤك من قبل ${message.author}. اضغط الزر للانتقال إلى رسالة الاستدعاء.**`,
        });

        try {
            await targetMember.send({ embeds: [directMessageEmbed], components: [buttons] });
        } catch (error) {
            console.warn(`[Come] Could not DM member ${targetId}:`, error.message);
            await announcement.delete().catch(() => {});
            return message.reply('تعذر إرسال الاستدعاء إلى الخاص؛ قد تكون الرسائل الخاصة مغلقة للعضو.').catch(() => {});
        }
    } catch (error) {
        console.error('[Come] Failed to process member summon:', error);
        return message.reply('تعذر تنفيذ الاستدعاء. تحقق من صلاحيات البوت وحاول مرة أخرى.').catch(() => {});
    }
});