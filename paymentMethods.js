const { MessageActionRow, MessageButton, MessageEmbed } = require('discord.js');

const PAYMENT_METHODS = [
    { key: 'probot', label: 'ProBot', setting: 'Probot' },
    { key: 'rootbot', label: 'RootBot', setting: 'RootBot' },
    { key: 'adamc', label: 'AdamC', setting: 'AdamC' },
];

function getConfiguredMethods(settings) {
    return PAYMENT_METHODS.map(method => ({
        ...method,
        userId: String(settings[method.setting] || ''),
        configured: /^\d{15,22}$/.test(String(settings[method.setting] || '')),
    }));
}

function getMessageText(message) {
    const embedText = (message.embeds || []).flatMap(embed => [
        embed.title,
        embed.description,
        ...(embed.fields || []).flatMap(field => [field.name, field.value]),
    ]);
    return [message.content, ...embedText].filter(Boolean).join('\n');
}

function isVerifiedTransfer(message, interaction, providerId, bankId, price, tax) {
    if (message.author.id !== providerId) return false;

    const text = getMessageText(message);
    const lower = text.toLowerCase();
    const hasTransferKeyword = [
        'transferred',
        'transfer',
        'قام بتحويل',
        'تحويل',
        'حول',
        'moneybag',
        '💰',
        '💵',
        'sent',
    ].some(keyword => lower.includes(keyword.toLowerCase()));

    const bankText = String(bankId);
    const hasBank = text.includes(bankText) ||
        text.includes(`<@${bankText}>`) ||
        text.includes(`<@!${bankText}>`);

    const userId = interaction.user.id;
    const userChecks = [
        userId,
        `<@${userId}>`,
        `<@!${userId}>`,
        interaction.user.username,
        interaction.member?.displayName,
    ].filter(Boolean);
    const hasUser = userChecks.some(value => text.includes(String(value)));

    const numbers = text.replace(/[,\u060C]/g, '').match(/\d+/g) || [];
    const hasAmount = numbers.some(value => {
        const amount = Number(value);
        return amount === Number(price) || amount === Number(tax);
    });

    return hasTransferKeyword && hasBank && hasUser && hasAmount;
}

function failureEmbed(color, title, description) {
    return new MessageEmbed()
        .setColor(color || '#ff0000')
        .setTitle(title)
        .setDescription(description);
}

async function collectPayment(interaction, {
    settings,
    productTitle,
    productDescription,
    price,
    tax,
    bankId,
    color,
    methodTimeoutMs = 120000,
    paymentTimeoutMs = 120000,
}) {
    const availableMethods = getConfiguredMethods(settings || {});
    const methodIdPrefix = `paymentMethod:${interaction.id}:`;
    const cancelId = `paymentCancel:${interaction.id}`;

    if (!/^\d{15,22}$/.test(String(bankId || ''))) {
        await interaction.reply({
            content: 'حساب الاستلام غير مضبوط لهذا السيرفر. يضبطه المالك عبر `/setup-all set-user`.',
            ephemeral: true,
        }).catch(() => {});
        return { ok: false, reason: 'bank-not-configured' };
    }
    if (!Number.isFinite(Number(price)) || Number(price) <= 0 || !Number.isFinite(Number(tax)) || Number(tax) <= 0) {
        await interaction.reply({ content: 'سعر هذا المنتج غير مضبوط؛ لم يتم بدء الدفع.', ephemeral: true }).catch(() => {});
        return { ok: false, reason: 'price-not-configured' };
    }

    const methodRow = new MessageActionRow();
    for (const method of availableMethods) {
        const button = new MessageButton()
            .setCustomId(`${methodIdPrefix}${method.key}`)
            .setLabel(method.label)
            .setStyle(method.key === 'probot' ? 'PRIMARY' : 'SECONDARY')
            .setDisabled(!method.configured);
        methodRow.addComponents(button);
    }

    const cancelRow = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(cancelId)
            .setLabel('إلغاء العملية')
            .setStyle('DANGER')
    );

    const disabledNote = availableMethods.some(method => !method.configured)
        ? '\n\nالطرق غير المضبوطة معطلة حتى يضيف المالك حساب البوت من `/setup-all set-user`.'
        : '';
    const selectionEmbed = new MessageEmbed()
        .setColor(color || '#5865F2')
        .setTitle('اختيار طريقة الدفع')
        .setDescription(`${productDescription || productTitle}\n\nاختر طريقة الدفع المناسبة:${disabledNote}`);

    await interaction.update({ embeds: [selectionEmbed], components: [methodRow, cancelRow] });
    const responseMessage = await interaction.fetchReply().catch(() => null);
    if (!responseMessage) return { ok: false, reason: 'missing-response' };

    let methodInteraction;
    try {
        methodInteraction = await responseMessage.awaitMessageComponent({
            filter: component =>
                component.user.id === interaction.user.id &&
                (component.customId === cancelId || component.customId.startsWith(methodIdPrefix)),
            time: methodTimeoutMs,
        });
    } catch {
        await interaction.editReply({
            embeds: [failureEmbed(color, 'انتهى الوقت', 'لم يتم اختيار طريقة دفع خلال المهلة، تم إلغاء العملية.')],
            components: [],
        }).catch(() => {});
        return { ok: false, reason: 'method-timeout' };
    }

    if (methodInteraction.customId === cancelId) {
        await methodInteraction.deferUpdate().catch(() => {});
        await interaction.editReply({
            embeds: [failureEmbed(color, 'تم إلغاء العملية', 'أُلغيت عملية الشراء بناءً على طلبك.')],
            components: [],
        }).catch(() => {});
        return { ok: false, reason: 'cancelled' };
    }

    const selectedKey = methodInteraction.customId.slice(methodIdPrefix.length);
    const provider = availableMethods.find(method => method.key === selectedKey && method.configured);
    if (!provider) {
        await methodInteraction.reply({ content: 'طريقة الدفع هذه غير مضبوطة بعد.', ephemeral: true }).catch(() => {});
        return { ok: false, reason: 'provider-not-configured' };
    }
    await methodInteraction.deferUpdate().catch(() => {});

    const transferCode = `#credit ${bankId} ${tax}`;
    const paymentEmbed = new MessageEmbed()
        .setColor(color || '#5865F2')
        .setTitle(productTitle)
        .setDescription(
            `${productDescription || ''}\n\nطريقة الدفع: **${provider.label}**\n` +
            `لإكمال العملية، حوّل المبلغ خلال دقيقتين باستخدام:\n\n\`\`\`${transferCode}\`\`\``
        );
    await interaction.editReply({ embeds: [paymentEmbed], components: [cancelRow] });

    const paymentMessage = await interaction.fetchReply().catch(() => null);
    if (!paymentMessage) return { ok: false, reason: 'missing-response' };

    const transferFilter = message =>
        isVerifiedTransfer(message, interaction, provider.userId, bankId, price, tax);

    const outcome = await new Promise(resolve => {
        let settled = false;
        const finish = result => {
            if (settled) return;
            settled = true;
            transferCollector.stop('settled');
            cancelCollector.stop('settled');
            resolve(result);
        };

        const transferCollector = interaction.channel.createMessageCollector({
            filter: transferFilter,
            max: 1,
            time: paymentTimeoutMs,
        });
        const cancelCollector = paymentMessage.createMessageComponentCollector({
            filter: component =>
                component.user.id === interaction.user.id && component.customId === cancelId,
            max: 1,
            time: paymentTimeoutMs,
        });

        transferCollector.on('collect', message => finish({ type: 'transfer', message }));
        transferCollector.on('end', (collected, reason) => {
            if (reason === 'time') finish({ type: 'timeout' });
        });
        cancelCollector.on('collect', async component => {
            await component.deferUpdate().catch(() => {});
            finish({ type: 'cancel' });
        });
        cancelCollector.on('end', (collected, reason) => {
            if (reason === 'time') finish({ type: 'timeout' });
        });
    });

    if (outcome.type === 'cancel') {
        await interaction.editReply({
            embeds: [failureEmbed(color, 'تم إلغاء العملية', 'أُلغيت عملية الشراء بناءً على طلبك.')],
            components: [],
        }).catch(() => {});
        return { ok: false, reason: 'cancelled' };
    }
    if (outcome.type !== 'transfer') {
        await interaction.editReply({
            embeds: [failureEmbed(color, 'انتهى الوقت', 'لم يصل تحويل مطابق خلال دقيقتين، لم يتم تنفيذ الشراء.')],
            components: [],
        }).catch(() => {});
        return { ok: false, reason: 'payment-timeout' };
    }

    return { ok: true, provider: provider.label, message: outcome.message };
}

module.exports = {
    collectPayment,
    getConfiguredMethods,
    isVerifiedTransfer,
};
