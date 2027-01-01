const { MessageEmbed } = require('discord.js');
const { client, settings } = require('../../index');
const { getSalesPostPoints } = require('../../function/sellerRoomMaintenance');

const rewards = [
    { points: 5, description: 'رتبة 5 نقاط (تلقائية بعد ربط الرتبة)' },
    { points: 10, description: 'رتبة 10 نقاط (تلقائية بعد ربط الرتبة)' },
    { points: 15, description: 'رتبة 15 نقطة (تلقائية بعد ربط الرتبة)' },
    { points: 20, description: 'إعلان منشور هدية (كود يسلمه الإداري)' },
    { points: 30, description: 'إعلان روم هدية (كود يسلمه الإداري)' },
    { points: 50, description: 'رتبة 50 نقطة (تلقائية بعد ربط الرتبة)' },
    { points: 85, description: '5 مليون كريدت (كود يسلمه الإداري)' },
    { points: 100, description: 'إعلان خارج الكاتيجوري (كود يسلمه الإداري)' },
    { points: 120, description: '10 مليون كريدت (كود يسلمه الإداري)' },
];

client.on('messageCreate', async message => {
    if (!message.guild || message.author.bot) return;
    if (message.content.trim() !== `${settings.prefix}نشر`) return;

    try {
        const points = await getSalesPostPoints(message.guild.id, message.author.id);
        const progress = rewards.map(reward => {
            const status = points >= reward.points
                ? '✅ حققت الشرط'
                : `❗ باقي لك ${reward.points - points} نشر`;
            return `**${reward.points} نقطة** — ${reward.description}\n${status}`;
        }).join('\n\n');

        const embed = new MessageEmbed()
            .setColor(settings.لون_الامبيد || '#5865F2')
            .setTitle(`نقاط النشر — ${message.member?.displayName || message.author.username}`)
            .setDescription(`عدد نقاطك الحالية: **${points} نقطة**\n\n${progress}`)
            .setFooter({ text: 'نقطة لكل منشور ناجح؛ منح الرتب يتطلب ضبط معرّفاتها في الإعدادات.' })
            .setTimestamp();

        return message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } });
    } catch (error) {
        console.error('تعذر عرض نقاط النشر:', error);
        return message.reply('تعذر قراءة نقاط النشر الآن، حاول مرة ثانية بعد قليل.');
    }
});
