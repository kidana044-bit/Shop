const { Intents, Collection, Client, GuildMember, MessageActionRow, WebhookClient, MessagePayload, GatewayIntentBits, MessageSelectMenu, Modal, MessageEmbed, MessageButton, MessageAttachment, Permissions, TextInputComponent } = require('discord.js');
const { client, db, settings } = require('../../index');
const fs = require('fs');
const { getConfiguredSalesRooms } = require('../../function/sellerRoomMaintenance');
const { getServerLine } = require('../../function/serverSetupConfig');
let savedChannelsCache = null;

function getSavedChannels() {
    if (savedChannelsCache) return savedChannelsCache;
    try {
        const parsed = JSON.parse(fs.readFileSync('./autoline_channels.json', 'utf-8'));
        savedChannelsCache = Array.isArray(parsed) ? parsed : [];
    } catch {
        savedChannelsCache = [];
    }
    return savedChannelsCache;
}

async function saveChannels(channels) {
    savedChannelsCache = channels;
    await fs.promises.writeFile('./autoline_channels.json', JSON.stringify(channels, null, 4));
}

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild) return;

    const autoLineCategory = settings.Rooms.CeatogryPrivteRooms;
    const isAdmin = message.member.permissions.has("ADMINISTRATOR");

    const savedChannels = getSavedChannels();

    if (message.content === 'حودا عمي' && isAdmin) {
        if (!savedChannels.includes(message.channel.id)) {
            await saveChannels([...savedChannels, message.channel.id]);
            await message.reply('تم تفعيل الخط التلقائي في هذه القناة وحفظها في الملف');
        } else {
            await saveChannels(savedChannels.filter(id => id !== message.channel.id));
            await message.reply('تم إلغاء تفعيل الخط التلقائي من هذه القناة وتحديث الملف');
        }
        return;
    }

    const isAutoLineChannel = settings.AutoLine.includes(message.channel.id) || message.channel.parentId === autoLineCategory || savedChannels.includes(message.channel.id);
    const isTriggerWord = message.content === '-' || message.content === 'خط';

    if (isAdmin && isTriggerWord) {
        await message.delete().catch(() => {});
        const lineImage = await getServerLine(message.guild.id);
        return await message.channel.send({ files: [lineImage] });
    }

    if (isAutoLineChannel) {
        const salesRoomIds = await getConfiguredSalesRooms(message.guild.id, message.guild);
        if (
            salesRoomIds.includes(message.channel.id) ||
            message.channel.parentId === settings.Rooms.CeatogryPrivteRooms
        ) return;
        const lineImage = await getServerLine(message.guild.id);
        await message.channel.send({ files: [lineImage] });
    }
});
