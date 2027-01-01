const axios = require('axios');
const { MessageEmbed } = require('discord.js');

const REFERENCED_EMOJIS = [
    { name: 'appel_1361277253299736799', id: '1507520702939398336' },
    { name: 'Dislike', id: '1208038718259335198' },
    { name: 'emoji_10', id: '1503404255006949486' },
    { name: 'emoji_19', id: '1503402493273440416' },
    { name: 'emoji_21', id: '1503404165596975257' },
    { name: 'emoji_3', id: '1503404044574785756' },
    { name: 'emoji_33', id: '1503404310355247295' },
    { name: 'emoji_41', id: '1503404110056132841' },
    { name: 'emoji_57', id: '1503404346929582162' },
    { name: 'emoji_59', id: '1503404414965121124' },
    { name: 'emoji_61', id: '1503402384943087786' },
    { name: 'emoji_6', id: '1503409260334284928' },
    { name: 'emoji_76', id: '1503402291007459418' },
    { name: 'emoji_88', id: '1503402332027752670' },
    { name: 'gg_0ec', id: '1488928917686456490' },
    { name: 'handshake_1364617100383096995', id: '1507524249726881913' },
    { name: 'hashtag_1364617097572782080', id: '1507524294677102804' },
    { name: 'internet_1361018549199442112', id: '1507520660895830056' },
    { name: 'Like', id: '1208038716539539456' },
    { name: 'More_1361326600297382110', id: '1507521370312146994' },
];

const APPLICATION_EMOJIS = new Map();
let applicationEmojisLoaded = false;

function getApplicationEmojiApi(client) {
    const applicationId = client?.application?.id || client?.user?.id;
    if (!applicationId || !client?.token) {
        throw new Error('تعذر تحديد تطبيق البوت أو مصادقته مع Discord.');
    }

    return {
        url: `https://discord.com/api/v10/applications/${applicationId}/emojis`,
        config: {
            headers: { Authorization: `Bot ${client.token}` },
            timeout: 15000,
        },
    };
}

function cacheApplicationEmojis(items) {
    APPLICATION_EMOJIS.clear();
    for (const emoji of items) {
        if (emoji?.name && emoji?.id) APPLICATION_EMOJIS.set(emoji.name, emoji);
    }
    applicationEmojisLoaded = true;
}

async function loadApplicationEmojis(client) {
    const { url, config } = getApplicationEmojiApi(client);
    const response = await axios.get(url, config);
    const items = Array.isArray(response.data?.items)
        ? response.data.items
        : Array.isArray(response.data)
            ? response.data
            : [];
    cacheApplicationEmojis(items);
    return items;
}

function emojiMarkup(emoji) {
    if (!emoji?.id || !emoji?.name) return undefined;
    return `${emoji.animated ? '<a:' : '<:'}${emoji.name}:${emoji.id}>`;
}

function formatError(error) {
    const status = error.response?.status;
    const message = error.response?.data?.message;
    if (status) return `${message || 'رفض Discord الطلب'} (HTTP ${status})`;
    return error.message || 'فشل غير معروف';
}

async function ensureApplicationEmoji(client, name, imageBuffer) {
    if (!applicationEmojisLoaded) await loadApplicationEmojis(client);

    const existing = APPLICATION_EMOJIS.get(name);
    if (existing) return existing;

    const { url, config } = getApplicationEmojiApi(client);
    const image = `data:image/png;base64,${Buffer.from(imageBuffer).toString('base64')}`;
    const response = await axios.post(url, { name, image }, config);
    const emoji = response.data;
    if (!emoji?.id || !emoji?.name) {
        throw new Error(`لم يُرجع Discord بيانات صالحة للإيموجي ${name}.`);
    }
    APPLICATION_EMOJIS.set(emoji.name, emoji);
    applicationEmojisLoaded = true;
    return emoji;
}

async function uploadReferencedEmojis(guildOrClient) {
    const client = guildOrClient?.client || guildOrClient;
    const uploaded = [];
    const existing = [];
    const failed = [];
    const { url, config } = getApplicationEmojiApi(client);
    const response = await axios.get(url, config);
    const items = Array.isArray(response.data?.items)
        ? response.data.items
        : Array.isArray(response.data)
            ? response.data
            : [];
    cacheApplicationEmojis(items);

    for (const sourceEmoji of REFERENCED_EMOJIS) {
        const alreadyAdded = APPLICATION_EMOJIS.get(sourceEmoji.name);
        if (alreadyAdded) {
            existing.push({ ...sourceEmoji, targetId: alreadyAdded.id });
            continue;
        }

        try {
            const response = await axios.get(
                `https://cdn.discordapp.com/emojis/${sourceEmoji.id}.png?size=128&quality=lossless`,
                {
                    responseType: 'arraybuffer',
                    timeout: 15000,
                    maxContentLength: 512 * 1024,
                }
            );
            const image = `data:image/png;base64,${Buffer.from(response.data).toString('base64')}`;
            const created = await axios.post(url, { name: sourceEmoji.name, image }, config);
            const emoji = created.data;
            if (!emoji?.id || !emoji?.name) {
                throw new Error('لم يُرجع Discord بيانات صالحة للإيموجي.');
            }
            APPLICATION_EMOJIS.set(emoji.name, emoji);
            uploaded.push({ ...sourceEmoji, targetId: emoji.id });
        } catch (error) {
            failed.push({
                ...sourceEmoji,
                reason: formatError(error),
            });
        }
    }

    return { uploaded, existing, failed };
}

function findUploadedEmoji(guild, sourceNameOrId) {
    const source = REFERENCED_EMOJIS.find(item =>
        item.name === sourceNameOrId || item.id === sourceNameOrId
    );
    const targetName = source?.name || sourceNameOrId;
    return APPLICATION_EMOJIS.get(targetName)
        || guild?.emojis?.cache?.find(emoji => emoji.name === targetName)
        || null;
}

function resolveGuildEmojiText(guild, text) {
    if (typeof text !== 'string') return text;
    return text.replace(/<a?:([A-Za-z0-9_]+):(\d{15,22})>/g, (markup, name, id) => {
        const uploadedEmoji = findUploadedEmoji(guild, id) || findUploadedEmoji(guild, name);
        return emojiMarkup(uploadedEmoji) || markup;
    });
}

function resolveGuildEmojiOption(guild, sourceNameOrId) {
    const emoji = findUploadedEmoji(guild, sourceNameOrId);
    if (!emoji) return undefined;
    return {
        id: emoji.id,
        name: emoji.name,
        animated: Boolean(emoji.animated),
    };
}

function mapEmbedValue(guild, value) {
    if (typeof value === 'string') return resolveGuildEmojiText(guild, value);
    if (Array.isArray(value)) return value.map(item => mapEmbedValue(guild, item));
    if (value && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value).map(([key, item]) => [key, mapEmbedValue(guild, item)])
        );
    }
    return value;
}

function remapEmbedEmojis(guild, embed) {
    if (!embed || typeof embed.toJSON !== 'function') return embed;
    return new MessageEmbed(mapEmbedValue(guild, embed.toJSON()));
}

module.exports = {
    REFERENCED_EMOJIS,
    uploadReferencedEmojis,
    loadApplicationEmojis,
    ensureApplicationEmoji,
    emojiMarkup,
    findUploadedEmoji,
    resolveGuildEmojiText,
    resolveGuildEmojiOption,
    remapEmbedEmojis,
    mapEmbedValue,
};
