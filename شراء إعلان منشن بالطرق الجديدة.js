const { client, settings } = require('../../index');
const Config = require('../../config/prices');
const { startMentionAdPurchase } = require('./شراء اعلان منشن');

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu() || interaction.customId !== 'AdsBuyV2') return;

    const selectedType = interaction.values[0];
    const options = {
        MentionHereAds: { type: 'here', price: Config.ads.here },
        MentionEveryAds: { type: 'every', price: Config.ads.every },
        MentionNoAds: { type: 'none', price: Config.ads.noMention },
    };
    const selected = options[selectedType];
    if (!selected) {
        return interaction.reply({ content: 'نوع الإعلان غير معروف. افتح القائمة من جديد.', ephemeral: true });
    }
    if (!Number.isFinite(Number(selected.price)) || Number(selected.price) <= 0) {
        return interaction.reply({
            content: 'سعر الإعلان بدون منشن غير مضبوط بعد. أضف سعرًا صحيحًا أكبر من صفر إلى `config/prices.js`.',
            ephemeral: true,
        });
    }

    return startMentionAdPurchase(interaction, selected.type, selected.price);
});
