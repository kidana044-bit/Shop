const { client, settings } = require('../../index');
const { uploadReferencedEmojis } = require('../../function/emojiManager');

const triggerAliases = new Set([
    `${settings.prefix}رفع_الايموجيات`,
    `${settings.prefix}رفع-الايموجيات`,
    `${settings.prefix}رفع الايموجيات`,
]);

function isBotOwner(userId) {
    return Array.isArray(settings.Owners)
        && settings.Owners.some(ownerId => String(ownerId) === String(userId));
}

function buildSummary(result) {
    const lines = [
        `تم رفع **${result.uploaded.length}** إيموجي إلى تطبيق البوت.`,
        `الموجود مسبقًا في التطبيق: **${result.existing.length}**.`,
        `تعذر رفع: **${result.failed.length}**.`,
    ];

    if (result.failed.length) {
        const groups = new Map();
        for (const item of result.failed) {
            const reason = item.reason || 'سبب غير معروف';
            if (!groups.has(reason)) groups.set(reason, []);
            groups.get(reason).push(item.name);
        }
        lines.push(
            '\nتفاصيل الفشل:',
            ...[...groups.entries()].map(([reason, names]) => `• ${reason}: ${names.join('، ')}`)
        );
    }

    const output = lines.join('\n');
    return output.length <= 1900
        ? output
        : `${output.slice(0, 1840)}\n… عُرض جزء من التفاصيل فقط.`;
}

function errorMessage(error) {
    return error.response?.data?.message || error.message || 'خطأ غير معروف';
}

client.on('messageCreate', async message => {
    if (!message.guild || message.author.bot) return;
    if (!triggerAliases.has(message.content.trim())) return;

    if (!isBotOwner(message.author.id)) {
        return message.reply('مزامنة إيموجيات التطبيق متاحة لمالكي البوت فقط.');
    }

    const statusMessage = await message.reply('جارٍ مزامنة الإيموجيات مع تطبيق البوت...');
    try {
        const result = await uploadReferencedEmojis(message.guild);
        if (result.failed.length) {
            console.warn('[app-emoji] تعذر إنشاء بعض إيموجيات التطبيق:', result.failed);
        }
        await statusMessage.edit(buildSummary(result));
    } catch (error) {
        console.error('تعذر مزامنة إيموجيات السيرفر:', error);
        await statusMessage.edit(`تعذر مزامنة إيموجيات التطبيق: ${errorMessage(error)}`);
    }
});


// /emojy-uplod — نفس الرفع لكن كأمر سلاش
client.on('interactionCreate', async interaction => {
    if (!interaction.isCommand() || interaction.commandName !== 'emojy-uplod') return;
    if (!interaction.guild) return interaction.reply({ content: 'الأمر يعمل داخل السيرفر فقط.', ephemeral: true });
    if (!isBotOwner(interaction.user.id)) {
        return interaction.reply({ content: 'مزامنة إيموجيات التطبيق متاحة لمالكي البوت فقط.', ephemeral: true });
    }
    await interaction.deferReply({ ephemeral: true });
    try {
        const result = await uploadReferencedEmojis(interaction.guild);
        if (result.failed.length) {
            console.warn('[app-emoji] تعذر إنشاء بعض إيموجيات التطبيق:', result.failed);
        }
        await interaction.editReply(buildSummary(result));
    } catch (error) {
        console.error('تعذر رفع الإيموجيات:', error);
        await interaction.editReply(`تعذر مزامنة إيموجيات التطبيق: ${errorMessage(error)}`);
    }
});
