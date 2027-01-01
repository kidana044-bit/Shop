const { Collection, Client, GuildMember, MessageActionRow, GatewayIntentBits, MessageSelectMenu, MessageEmbed, MessageButton, MessageAttachment, Permissions } = require('discord.js');
const { client, settings, dbpoint, db } = require('../../index');
const { createEmbed } = require('../../function/function/Embed');
const Roles = require('../../config/Roles');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const RolesSellers = Roles.RolesSellers;
const RoleWarns = Roles.WarnsRole;
const warn25 = RoleWarns[0].Warn25;
const warn50 = RoleWarns[0].warn50;
const warn100 = RoleWarns[0].warn100;

const Info = {
    reasons: [
        'منشن ايفري > سحب رتبه',
        'سحب رتبة بدون سبب > سحب رتبه',
        'بيع كريديت > سحب رتبه',
        'بيع طريقة عن طريق دخول سيرفر > سحب رتبه',
        'اشياء +18 > سحب رتبه',
        'طلب/الاستهبال برومات البيع > سحب رتبه',
        'ذكر اسماء سيرفرات > سحب رتبه',
        'نسخ منشور شخص اخر > سحب رتبه',
        'شراء سلعه واعادة بيعها بدون موافقه البائع > سحب رتبه',
        'نشر 3 مرات او اكثر دون انتظار ساعة > سحب رتبه',
        'طرق نيترو > سحب رتبه',
        'طرق كريديت > سحب رتبه',
        'ادوات اختراق/تهكير > سحب رتبه',
        'نشر بطاقة قوقل بسياسات > سحب رتبه',
        'نشر شي يخص الديس بروم غير الديس > تحذير',
        'عدم تشفير بشكل صحيح > تحذير',
        'مخالفه حد الصور > تحذير',
        'نشر بروم غلط > تحذير',
        'نشر مرتين دون انتظار ساعة > تحذير',
        'مخالفة قوانين الرتبه > تحذير',
    ],
    forbiddenWords: ['http', 'https', '.gg'],
    extremeWords: ['كسي', 'صدري', 'زبي', 'kسي', 'كsي', 'صدrي', 'sدري']
};

function getWarnLevelFromRoles(guildMember) {
    if (guildMember.roles.cache.has(warn100)) return 3;
    if (guildMember.roles.cache.has(warn50)) return 2;
    if (guildMember.roles.cache.has(warn25)) return 1;
    return 0;
}

async function generateWarnCanvas(targetUser, staffUser, reason, punishment, warnLevel) {
    const width = 900;
    const height = 380;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');

    const radius = 24;
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(width - radius, 0);
    ctx.quadraticCurveTo(width, 0, width, radius);
    ctx.lineTo(width, height - radius);
    ctx.quadraticCurveTo(width, height, width - radius, height);
    ctx.lineTo(radius, height);
    ctx.quadraticCurveTo(0, height, 0, height - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.closePath();

    const bgGrd = ctx.createLinearGradient(0, 0, width, height);
    bgGrd.addColorStop(0, '#0a0e1a');
    bgGrd.addColorStop(0.5, '#0d1526');
    bgGrd.addColorStop(1, '#080c16');
    ctx.fillStyle = bgGrd;
    ctx.fill();

    ctx.save();
    ctx.clip();

    const glowLeft = ctx.createRadialGradient(0, height / 2, 0, 0, height / 2, 350);
    glowLeft.addColorStop(0, 'rgba(30, 90, 200, 0.18)');
    glowLeft.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowLeft;
    ctx.fillRect(0, 0, width, height);

    const glowRight = ctx.createRadialGradient(width, height / 2, 0, width, height / 2, 300);
    glowRight.addColorStop(0, 'rgba(20, 60, 160, 0.12)');
    glowRight.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowRight;
    ctx.fillRect(0, 0, width, height);

    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(width - radius, 0);
    ctx.quadraticCurveTo(width, 0, width, radius);
    ctx.lineTo(width, height - radius);
    ctx.quadraticCurveTo(width, height, width - radius, height);
    ctx.lineTo(radius, height);
    ctx.quadraticCurveTo(0, height, 0, height - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.closePath();
    ctx.clip();

    const accentGrd = ctx.createLinearGradient(0, 0, width, 0);
    accentGrd.addColorStop(0, '#1a4fd6');
    accentGrd.addColorStop(0.5, '#2d7bff');
    accentGrd.addColorStop(1, '#1a4fd6');
    ctx.fillStyle = accentGrd;
    ctx.fillRect(0, 0, width, 4);

    ctx.restore();

    const borderGrd = ctx.createLinearGradient(0, 0, width, height);
    borderGrd.addColorStop(0, 'rgba(45, 123, 255, 0.4)');
    borderGrd.addColorStop(0.5, 'rgba(45, 123, 255, 0.15)');
    borderGrd.addColorStop(1, 'rgba(45, 123, 255, 0.4)');
    ctx.strokeStyle = borderGrd;
    ctx.lineWidth = 1.5;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(width - radius, 0);
    ctx.quadraticCurveTo(width, 0, width, radius);
    ctx.lineTo(width, height - radius);
    ctx.quadraticCurveTo(width, height, width - radius, height);
    ctx.lineTo(radius, height);
    ctx.quadraticCurveTo(0, height, 0, height - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    const leftSectionWidth = 260;

    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(leftSectionWidth, 0);
    ctx.lineTo(leftSectionWidth, height);
    ctx.lineTo(radius, height);
    ctx.quadraticCurveTo(0, height, 0, height - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(45, 123, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftSectionWidth, 20);
    ctx.lineTo(leftSectionWidth, height - 20);
    ctx.stroke();
    ctx.restore();

    let targetAvatar = null;
    try {
        const avatarURL = targetUser.displayAvatarURL({ format: 'png', size: 256 });
        targetAvatar = await loadImage(avatarURL);
    } catch (e) {}

    const avatarX = leftSectionWidth / 2;
    const avatarY = 100;
    const avatarR = 52;

    if (targetAvatar) {
        ctx.save();
        const glowGrd = ctx.createRadialGradient(avatarX, avatarY, avatarR - 5, avatarX, avatarY, avatarR + 20);
        glowGrd.addColorStop(0, 'rgba(45, 123, 255, 0.3)');
        glowGrd.addColorStop(1, 'rgba(45, 123, 255, 0)');
        ctx.fillStyle = glowGrd;
        ctx.beginPath();
        ctx.arc(avatarX, avatarY, avatarR + 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(targetAvatar, avatarX - avatarR, avatarY - avatarR, avatarR * 2, avatarR * 2);
        ctx.restore();

        ctx.save();
        const ringGrd = ctx.createLinearGradient(avatarX - avatarR, avatarY - avatarR, avatarX + avatarR, avatarY + avatarR);
        ringGrd.addColorStop(0, '#2d7bff');
        ringGrd.addColorStop(1, '#1a4fd6');
        ctx.strokeStyle = ringGrd;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(avatarX, avatarY, avatarR + 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = 'rgba(45, 123, 255, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(avatarX, avatarY, avatarR + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const uname = targetUser.username || 'Unknown';
    ctx.fillText(uname.length > 14 ? uname.slice(0, 14) + '..' : uname, avatarX, avatarY + avatarR + 14);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = '12px Arial';
    ctx.fillText(`ID: ${targetUser.id}`, avatarX, avatarY + avatarR + 36);
    ctx.restore();

    const isPunishRemove = punishment === 'سحب رتبه';
    const badgeColor = isPunishRemove ? '#ef4444' : '#f59e0b';
    const badgeBg = isPunishRemove ? 'rgba(239,68,68,0.15)' : 'rgba(245,158,11,0.15)';
    const badgeBorder = isPunishRemove ? 'rgba(239,68,68,0.5)' : 'rgba(245,158,11,0.5)';
    const badgeText = isPunishRemove ? 'ROLE REMOVED' : 'WARNING';

    ctx.save();
    ctx.fillStyle = badgeBg;
    const badgeW = 130;
    const badgeH = 28;
    const badgeX = avatarX - badgeW / 2;
    const badgeY = avatarY + avatarR + 60;
    const br = 14;
    ctx.beginPath();
    ctx.moveTo(badgeX + br, badgeY);
    ctx.lineTo(badgeX + badgeW - br, badgeY);
    ctx.quadraticCurveTo(badgeX + badgeW, badgeY, badgeX + badgeW, badgeY + br);
    ctx.lineTo(badgeX + badgeW, badgeY + badgeH - br);
    ctx.quadraticCurveTo(badgeX + badgeW, badgeY + badgeH, badgeX + badgeW - br, badgeY + badgeH);
    ctx.lineTo(badgeX + br, badgeY + badgeH);
    ctx.quadraticCurveTo(badgeX, badgeY + badgeH, badgeX, badgeY + badgeH - br);
    ctx.lineTo(badgeX, badgeY + br);
    ctx.quadraticCurveTo(badgeX, badgeY, badgeX + br, badgeY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = badgeBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = badgeColor;
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, avatarX, badgeY + badgeH / 2);
    ctx.restore();

    const infoX = leftSectionWidth + 32;
    const infoW = width - leftSectionWidth - 64;

    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.font = 'bold 11px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('REASON', infoX, 28);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(45, 123, 255, 0.5)';
    ctx.fillRect(infoX, 28 + 16, 30, 1.5);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const maxW = infoW - 20;
    let reasonLine1 = '';
    let reasonLine2 = '';
    const words = reason.split(' ');
    let first = true;
    let line1Done = false;
    for (const word of words) {
        if (!line1Done) {
            const test = reasonLine1 + (first ? '' : ' ') + word;
            if (ctx.measureText(test).width > maxW && reasonLine1 !== '') {
                line1Done = true;
                reasonLine2 = word;
            } else {
                reasonLine1 = test;
                first = false;
            }
        } else {
            reasonLine2 += ' ' + word;
        }
    }
    ctx.fillText(reasonLine1, infoX, 56);
    if (reasonLine2) {
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.font = '15px Arial';
        ctx.fillText(reasonLine2, infoX, 82);
    }
    ctx.restore();

    const divY = reasonLine2 ? 118 : 100;

    ctx.save();
    ctx.strokeStyle = 'rgba(45, 123, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(infoX, divY);
    ctx.lineTo(width - 30, divY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const modY = divY + 20;

    let staffAvatar = null;
    try {
        const staffAvatarURL = staffUser.displayAvatarURL({ format: 'png', size: 64 });
        staffAvatar = await loadImage(staffAvatarURL);
    } catch (e) {}

    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.font = 'bold 10px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('MODERATOR', infoX, modY);
    ctx.restore();

    if (staffAvatar) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(infoX + 18, modY + 36, 18, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(staffAvatar, infoX, modY + 18, 36, 36);
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = 'rgba(45,123,255,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(infoX + 18, modY + 36, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(staffUser.username || 'Admin', infoX + 46, modY + 33);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.font = '11px Arial';
        ctx.fillText(staffUser.tag || staffUser.username, infoX + 46, modY + 50);
        ctx.restore();
    }

    const barSectionY = modY + 80;

    ctx.save();
    ctx.strokeStyle = 'rgba(45, 123, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(infoX, barSectionY - 10);
    ctx.lineTo(width - 30, barSectionY - 10);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.font = 'bold 10px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('WARNING LEVEL', infoX, barSectionY);
    ctx.restore();

    const barW = infoW - 20;
    const barH = 10;
    const barY = barSectionY + 20;
    const barRadius = 5;

    const segmentColors = ['#2d7bff', '#f59e0b', '#ef4444'];
    const segmentLabels = ['25%', '50%', '100%'];
    const segmentCount = 3;
    const gap = 6;
    const segW = (barW - gap * (segmentCount - 1)) / segmentCount;

    for (let idx = 0; idx < segmentCount; idx++) {
        const sx = infoX + idx * (segW + gap);
        const filled = warnLevel > idx;
        const color = segmentColors[idx];

        ctx.save();
        ctx.fillStyle = filled ? color + '33' : 'rgba(255,255,255,0.05)';
        ctx.beginPath();
        ctx.moveTo(sx + barRadius, barY);
        ctx.lineTo(sx + segW - barRadius, barY);
        ctx.quadraticCurveTo(sx + segW, barY, sx + segW, barY + barRadius);
        ctx.lineTo(sx + segW, barY + barH - barRadius);
        ctx.quadraticCurveTo(sx + segW, barY + barH, sx + segW - barRadius, barY + barH);
        ctx.lineTo(sx + barRadius, barY + barH);
        ctx.quadraticCurveTo(sx, barY + barH, sx, barY + barH - barRadius);
        ctx.lineTo(sx, barY + barRadius);
        ctx.quadraticCurveTo(sx, barY, sx + barRadius, barY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (filled) {
            const fillGrd = ctx.createLinearGradient(sx, barY, sx + segW, barY);
            fillGrd.addColorStop(0, color);
            fillGrd.addColorStop(1, color + 'cc');
            ctx.save();
            ctx.fillStyle = fillGrd;
            ctx.shadowColor = color;
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.moveTo(sx + barRadius, barY);
            ctx.lineTo(sx + segW - barRadius, barY);
            ctx.quadraticCurveTo(sx + segW, barY, sx + segW, barY + barRadius);
            ctx.lineTo(sx + segW, barY + barH - barRadius);
            ctx.quadraticCurveTo(sx + segW, barY + barH, sx + segW - barRadius, barY + barH);
            ctx.lineTo(sx + barRadius, barY + barH);
            ctx.quadraticCurveTo(sx, barY + barH, sx, barY + barH - barRadius);
            ctx.lineTo(sx, barY + barRadius);
            ctx.quadraticCurveTo(sx, barY, sx + barRadius, barY);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        ctx.save();
        ctx.fillStyle = filled ? color : 'rgba(255,255,255,0.25)';
        ctx.font = filled ? 'bold 11px Arial' : '11px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(segmentLabels[idx], sx + segW / 2, barY + barH + 6);
        ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.font = '11px Arial';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    const dateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    ctx.fillText(dateStr, width - 30, height - 14);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(45,123,255,0.25)';
    ctx.font = 'bold 10px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('DEXTER MODERATION', infoX, height - 14);
    ctx.restore();

    const buffer = canvas.toBuffer('image/png');
    return buffer;
}

async function buildAndSendWarnBanner(channel, targetUser, staffUser, reason, punishment, guildMember) {
    try {
        const warnLevel = getWarnLevelFromRoles(guildMember);
        const buffer = await generateWarnCanvas(targetUser, staffUser, reason, punishment, warnLevel);
        const attachment = new MessageAttachment(buffer, 'warning.png');
        await channel.send({ files: [attachment] });
    } catch (err) {
        console.error('Canvas error:', err);
    }
}

async function applyWarningRoles(guildMember) {
    if (!guildMember) return;
    if (!guildMember.roles.cache.has(warn25)) {
        await guildMember.roles.add(warn25).catch(() => {});
    } else if (!guildMember.roles.cache.has(warn50)) {
        await guildMember.roles.add(warn50).catch(() => {});
    } else if (!guildMember.roles.cache.has(warn100)) {
        await guildMember.roles.add(warn100).catch(() => {});
    } else {
        await guildMember.roles.remove([warn25, warn50, warn100]).catch(() => {});
        for (const roleId of RolesSellers) {
            if (guildMember.roles.cache.has(roleId)) await guildMember.roles.remove(roleId).catch(() => {});
        }
    }
}

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild) return;
    const content = message.content.toLowerCase();

    const hasExtremeWord = Info.extremeWords.some(word => content.includes(word));
    if (hasExtremeWord) {
        await message.delete().catch(() => {});
        const duration = 28 * 24 * 60 * 60 * 1000;
        await message.member.timeout(duration, 'استخدام كلمات نابية').catch(console.error);
        return;
    }

    if (settings.AutoLine.includes(message.channel.id)) {
        const hasForbiddenWord = Info.forbiddenWords.some(word => content.includes(word));
        if (hasForbiddenWord) {
            const member = message.member;
            const reason = 'مخالفه للقوانين العامه (تحذير تلقائي)';

            await applyWarningRoles(member);

            const dmEmbed = createEmbed({
                interaction: message,
                title: 'تنبيه: لقد تم تحذيرك',
                fields: [
                    { name: 'السبب', value: reason, inline: true },
                    { name: 'الروم', value: `${message.channel.name}`, inline: true },
                    { name: 'السيرفر', value: `${message.guild.name}`, inline: true }
                ]
            });

            await member.send({ embeds: [dmEmbed] }).catch(() => {});
            await member.send({ files: [settings.ServerInfo.line] }).catch(() => {});

            const warnRoom = message.guild.channels.cache.get(settings.Rooms.Warns);
            if (warnRoom) {
                const logEmbed = createEmbed({
                    interaction: message,
                    title: 'تحذير تلقائي جديد',
                    fields: [
                        { name: 'البائع', value: `${message.author}`, inline: true },
                        { name: 'الاداري', value: 'نظام الحماية التلقائي', inline: true },
                        { name: 'السبب', value: reason, inline: true },
                        { name: 'الروم', value: `${message.channel}`, inline: true },
                        { name: 'محتوى المنشور', value: `\`\`\`${message.content.slice(0, 1000)}\`\`\``, inline: false },
                    ],
                });

                const removePunishBtn = new MessageActionRow().addComponents(
                    new MessageButton()
                        .setCustomId(`remove_punishment_${message.author.id}`)
                        .setLabel('الغاء العقوبه')
                        .setStyle('DANGER')
                        .setEmoji('🔓')
                );

                await warnRoom.send({ embeds: [logEmbed], components: [removePunishBtn] });
                await buildAndSendWarnBanner(warnRoom, message.author, client.user, reason, 'تحذير', member);
                await warnRoom.send({ files: [settings.ServerInfo.line] });
            }

            await db.push('Data_Warns', {
                userid: message.author.id,
                staff: client.user.id,
                time: `<t:${Math.floor(Date.now() / 1000)}:R>`,
                reason,
                warn: 'تحذير',
                info: message.content
            });

            await message.delete().catch(() => {});
            await message.channel.send({ files: [settings.ServerInfo.line] });
        }
    }
});

client.on('interactionCreate', async interaction => {
    if (interaction.isButton()) {
        if (interaction.customId.startsWith('remove_punishment_')) {
            const targetUserId = interaction.customId.replace('remove_punishment_', '');
            if (!interaction.member.roles.cache.has(settings.Admins.DiscordStaff)) {
                await interaction.reply({ content: 'ليس لديك صلاحية', ephemeral: true });
                return;
            }
            await interaction.deferReply({ ephemeral: true });

            const guildMember = interaction.guild.members.cache.get(targetUserId);
            if (!guildMember) {
                await interaction.editReply({ content: 'العضو غير موجود في السيرفر' });
                return;
            }

            await guildMember.roles.remove([warn25, warn50, warn100]).catch(() => {});

            const dmEmbed = createEmbed({
                interaction,
                title: 'تم الغاء عقوبتك',
                fields: [
                    { name: 'بواسطة', value: `${interaction.user.tag}`, inline: true },
                    { name: 'السيرفر', value: `${interaction.guild.name}`, inline: true }
                ]
            });
            await guildMember.send({ embeds: [dmEmbed] }).catch(() => {});
            await guildMember.send({ files: [settings.ServerInfo.line] }).catch(() => {});

            const Room = interaction.guild.channels.cache.get(settings.Rooms.Warns);
            if (Room) {
                const logEmbed = createEmbed({
                    interaction,
                    title: 'الغاء عقوبة',
                    fields: [
                        { name: 'العضو', value: `<@${targetUserId}>`, inline: true },
                        { name: 'الاداري', value: `${interaction.user}`, inline: true },
                    ],
                });
                await Room.send({ embeds: [logEmbed] });
                await Room.send({ files: [settings.ServerInfo.line] });
            }

            await db.push('Data_Warns', {
                userid: targetUserId,
                staff: interaction.user.id,
                time: `<t:${Math.floor(Date.now() / 1000)}:R>`,
                reason: 'الغاء العقوبه',
                warn: 'الغاء',
                info: ''
            });

            const DataPoints = await dbpoint.get('Points_Staff') || [];
            const staffIndex = DataPoints.findIndex(t => t.userid == interaction.user.id);
            if (staffIndex !== -1) {
                DataPoints[staffIndex].point = (DataPoints[staffIndex].point || 0) + 1;
                await dbpoint.set('Points_Staff', DataPoints);
            } else {
                await dbpoint.push('Points_Staff', { userid: interaction.user.id, Warn: 0, point: 1 });
            }

            await interaction.editReply({ content: `تم الغاء عقوبة <@${targetUserId}> بنجاح` });

            try {
                const disabledRow = new MessageActionRow().addComponents(
                    new MessageButton()
                        .setCustomId(`done_${targetUserId}`)
                        .setLabel('تم الغاء العقوبه')
                        .setStyle('SUCCESS')
                        .setDisabled(true)
                );
                await interaction.message.edit({ components: [disabledRow] });
            } catch (e) {}

            return;
        }
    }

    if (!interaction.isMessageContextMenu()) return;

    if (interaction.commandName == 'تحذير البائع') {
        await interaction.deferReply({ ephemeral: true });
        if (!interaction.member.roles.cache.has(settings.Admins.DiscordStaff)) return;

        const embed = createEmbed({
            interaction,
            title: 'تحذير بائع جديد',
            description: `انت على وشك تحذير ${interaction.targetMessage.author} يرجى اختيار سبب التحذير`,
        });

        const row = new MessageActionRow().addComponents(
            new MessageSelectMenu()
                .setCustomId('selectReason')
                .setPlaceholder('اختر سبب التحذير')
                .addOptions(Info.reasons.map(reason => ({ label: reason, value: reason })))
        );

        const replyMessage = await interaction.editReply({ embeds: [embed], components: [row] });
        const filter = i => i.customId === 'selectReason' && i.user.id === interaction.user.id;
        const collector = replyMessage.createMessageComponentCollector({ filter, time: 15000 });

        collector.on('collect', async i => {
            const selectedReason = i.values[0];
            const warningType = selectedReason.includes('تحذير') ? 'تحذير' : 'سحب رتبه';
            const guildMember = interaction.guild.members.cache.get(interaction.targetMessage.author.id);

            if (warningType === 'تحذير') {
                const currentLevel = getWarnLevelFromRoles(guildMember);
                if (currentLevel >= 3) {
                    await guildMember.roles.remove([warn25, warn50, warn100]).catch(() => {});
                    for (const roleId of RolesSellers) {
                        if (guildMember.roles.cache.has(roleId)) await guildMember.roles.remove(roleId).catch(() => {});
                    }
                } else {
                    await applyWarningRoles(guildMember);
                }
            } else {
                await guildMember.roles.remove([warn25, warn50, warn100]).catch(() => {});
                for (const roleId of RolesSellers) {
                    if (guildMember.roles.cache.has(roleId)) await guildMember.roles.remove(roleId).catch(() => {});
                }
            }

            const dmEmbed = createEmbed({
                interaction,
                title: 'تنبيه: لقد تم تحذيرك بواسطة إداري',
                fields: [
                    { name: 'السبب', value: selectedReason, inline: true },
                    { name: 'الروم', value: `${interaction.channel.name}`, inline: true },
                    { name: 'بواسطة', value: `${interaction.user.tag}`, inline: true }
                ]
            });

            await guildMember.send({ embeds: [dmEmbed] }).catch(() => {});
            await guildMember.send({ files: [settings.ServerInfo.line] }).catch(() => {});

            const Room = interaction.guild.channels.cache.get(settings.Rooms.Warns);
            const images = interaction.targetMessage.attachments.map(a => a.url) || [];

            const logEmbed = createEmbed({
                interaction,
                title: 'تحذير جديد',
                fields: [
                    { name: 'البائع', value: `${interaction.targetMessage.author}`, inline: true },
                    { name: 'الاداري', value: `${interaction.user}`, inline: true },
                    { name: 'التحذير', value: `${selectedReason}`, inline: true },
                    { name: 'الروم', value: `${interaction.channel}`, inline: true },
                    { name: 'الدلائل', value: `\`\`\`${interaction.targetMessage.content}\`\`\``, inline: false },
                ],
            });

            const removePunishBtn = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId(`remove_punishment_${interaction.targetMessage.author.id}`)
                    .setLabel('الغاء العقوبه')
                    .setStyle('DANGER')
                    .setEmoji('🔓')
            );

            await Room.send({ embeds: [logEmbed], components: [removePunishBtn] });
            await buildAndSendWarnBanner(Room, interaction.targetMessage.author, interaction.user, selectedReason, warningType, guildMember);
            if (images.length > 0) await Room.send({ files: images.map(img => new MessageAttachment(img)) });
            await Room.send({ files: [settings.ServerInfo.line] });

            const DataPoints = await dbpoint.get('Points_Staff') || [];
            const staffIndex = DataPoints.findIndex(t => t.userid == interaction.user.id);
            if (staffIndex !== -1) {
                DataPoints[staffIndex].Warn++;
                await dbpoint.set('Points_Staff', DataPoints);
            } else {
                await dbpoint.push('Points_Staff', { userid: interaction.user.id, Warn: 1, point: 0 });
            }

            await db.push('Data_Warns', {
                userid: interaction.targetMessage.author.id,
                staff: interaction.user.id,
                time: `<t:${Math.floor(Date.now() / 1000)}:R>`,
                reason: selectedReason,
                warn: warningType,
                info: interaction.targetMessage.content
            });

            await interaction.editReply({ content: 'تم تحذير البائع بنجاح', embeds: [], components: [] });
            await interaction.targetMessage.delete().catch(() => {});
            await interaction.channel.send({ files: [settings.ServerInfo.line] });

            collector.stop();
        });
    }
});