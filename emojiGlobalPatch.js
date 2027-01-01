// يحمّل إيموجيات التطبيق ويحوّل مراجعها في رسائل البوت إلى النسخ التابعة للتطبيق.
const { MessagePayload } = require('discord.js');
const { resolveGuildEmojiText, mapEmbedValue, uploadReferencedEmojis } = require('./emojiManager');

module.exports = function patchEmojis(client, settings) {
  if (!MessagePayload || typeof MessagePayload.prototype.resolveData !== 'function') return;
  client.once('ready', async () => {
    try {
      const result = await uploadReferencedEmojis(client);
      console.log(
        `[emoji] تمت المزامنة مع تطبيق البوت: ${result.uploaded.length} جديد، ` +
        `${result.existing.length} موجود، ${result.failed.length} فشل.`
      );
      for (const item of result.failed) {
        console.warn(`[emoji] ${item.name}: ${item.reason}`);
      }
    } catch (error) {
      console.warn(
        '[emoji] تعذرت مزامنة إيموجيات التطبيق:',
        error.response?.data?.message || error.message
      );
    }
  });

  const original = MessagePayload.prototype.resolveData;
  MessagePayload.prototype.resolveData = function patchedResolveData(...args) {
    const out = original.apply(this, args);
    try {
      const t = this.target;
      const guild = t?.guild || t?.channel?.guild || client.guilds.cache.get(settings.ServerInfo?.serverID);
      if (guild && this.data) {
        if (typeof this.data.content === 'string') this.data.content = resolveGuildEmojiText(guild, this.data.content);
        if (Array.isArray(this.data.embeds)) this.data.embeds = this.data.embeds.map((e) => mapEmbedValue(guild, e));
      }
    } catch (e) { /* لا نكسر الإرسال */ }
    return out;
  };
};
