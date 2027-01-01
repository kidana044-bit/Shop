const { MessageActionRow, MessageEmbed, Modal, TextInputComponent } = require('discord.js');
const { client } = require('../../index');
const {
    CONFIG_FIELDS,
    parseAndValidateValue,
    saveServerConfig,
} = require('../../function/serverSetupConfig');
const isGuildOwner = require('../../function/isGuildOwner');

const FIELD_BY_KEY = new Map(CONFIG_FIELDS.map(field => [field.key, field]));
const FIELD_KIND_BY_ACTION = {
    'set-channel': 'channel',
    'set-category': 'category',
    'set-role': 'role',
    'set-user': 'user',
    'set-channel-list': 'channelList',
    'set-category-list': 'categoryList',
    'set-role-list': 'roleList',
};

function splitIntoChunks(items, size) {
    const chunks = [];
    for (let index = 0; index < items.length; index += size) {
        chunks.push(items.slice(index, index + size));
    }
    return chunks;
}

client.on('interactionCreate', async interaction => {
    if (interaction.isAutocomplete?.() && interaction.commandName === 'setup-all') {
        const action = interaction.options.getSubcommand();
        const kind = FIELD_KIND_BY_ACTION[action];
        const focused = interaction.options.getFocused(true);
        if (!kind || focused.name !== 'setting') return interaction.respond([]);

        const query = String(focused.value || '').trim().toLocaleLowerCase();
        const choices = CONFIG_FIELDS
            .filter(field => field.kind === kind)
            .filter(field => !query ||
                field.key.toLocaleLowerCase().includes(query) ||
                field.label.toLocaleLowerCase().includes(query))
            .slice(0, 25)
            .map(field => ({
                name: `${field.label} — ${field.key}`.slice(0, 100),
                value: field.key,
            }));
        return interaction.respond(choices).catch(error => {
            console.error('[SetupAll] Failed to respond to setting autocomplete:', error);
        });
    }

    if (interaction.isCommand() && interaction.commandName === 'setup-all') {
        if (!await isGuildOwner(interaction.guild, interaction.user.id)) {
            return interaction.reply({ content: 'أمر إعداد المعرفات متاح لمالك السيرفر فقط.', ephemeral: true });
        }

        const subcommand = interaction.options.getSubcommand();
        if (FIELD_KIND_BY_ACTION[subcommand]) {
            const kind = FIELD_KIND_BY_ACTION[subcommand];
            const key = interaction.options.getString('setting', true);
            const field = FIELD_BY_KEY.get(key);
            if (!field || field.kind !== kind) {
                return interaction.reply({
                    content: 'الإعداد غير معروف لهذا النوع. اختره من قائمة الاقتراحات ثم حاول مرة أخرى.',
                    ephemeral: true,
                });
            }

            let rawValue;
            if (kind === 'channel') {
                const channel = interaction.options.getChannel('value');
                if (!channel || !['GUILD_TEXT', 'GUILD_NEWS'].includes(channel.type)) {
                    return interaction.reply({ content: 'اختر رومًا نصيًا أو للإعلانات من السيرفر.', ephemeral: true });
                }
                rawValue = channel.id;
            } else if (kind === 'category') {
                const category = interaction.options.getChannel('value');
                if (!category || category.type !== 'GUILD_CATEGORY') {
                    return interaction.reply({ content: 'اختر تصنيفًا من السيرفر.', ephemeral: true });
                }
                rawValue = category.id;
            } else if (kind === 'role') {
                const role = interaction.options.getRole('value');
                if (!role || role.id === interaction.guild.id) {
                    return interaction.reply({ content: 'اختر رتبة من السيرفر.', ephemeral: true });
                }
                rawValue = role.id;
            } else if (kind === 'user') {
                const user = interaction.options.getUser('value');
                if (!user) return interaction.reply({ content: 'اختر عضوًا من السيرفر.', ephemeral: true });
                rawValue = user.id;
            } else {
                rawValue = interaction.options.getString('values', true);
            }

            await interaction.deferReply({ ephemeral: true });
            const parsed = await parseAndValidateValue(interaction.guild, field, rawValue);
            if (parsed.error) return interaction.editReply(`تعذر حفظ الإعداد: ${parsed.error}`);

            try {
                await saveServerConfig(interaction.guild.id, { [field.key]: parsed.value });
                const displayValue = Array.isArray(parsed.value)
                    ? `${parsed.value.length} عناصر`
                    : kind === 'role'
                        ? `<@&${parsed.value}>`
                        : kind === 'user'
                            ? `<@${parsed.value}>`
                        : kind === 'category'
                            ? `تصنيف: ${interaction.guild.channels.cache.get(parsed.value)?.name || 'تم اختياره'}`
                            : kind === 'channel'
                                ? `<#${parsed.value}>`
                                : 'تم التحقق من القيم';
                return interaction.editReply(`تم تحديث **${field.label}** إلى ${displayValue}. الإعداد محفوظ لهذا السيرفر.`);
            } catch (error) {
                console.error('[SetupAll] Failed to save selected server resource:', error);
                return interaction.editReply('تعذر حفظ الإعداد. تحقق من قاعدة البيانات وحاول مرة أخرى.');
            }
        }

        if (subcommand === 'list') {
            const chunks = splitIntoChunks(CONFIG_FIELDS, 13);
            const embed = new MessageEmbed()
                .setColor('#5865F2')
                .setTitle('معرفات السيرفر التي يمكن تغييرها')
                .setDescription(
                    'لتغيير قيمة واحدة اختر `/setup-all set-channel` أو `set-category` أو `set-role` أو `set-user` ثم حدد الإعداد والقيمة من القوائم.\n' +
                    'للقوائم استخدم `set-channel-list` أو `set-category-list` أو `set-role-list` واكتب المنشنات مفصولة بفواصل.\n' +
                    'للتعديل الجماعي، استخدم `/setup-all set` بصيغة `المفتاح=المنشن أو ID`. إعداد رتب أسعار المتجر عبر `/role setup`.'
                );
            chunks.forEach((chunk, index) => {
                embed.addField(
                    `المعرفات ${index + 1}`,
                    chunk.map(field => `\`${field.key}\` — ${field.label}`).join('\n')
                );
            });
            embed.addField(
                'معرفات لا تتغير هنا',
                '`Owners` وإيموجيات البوت؛ `Owners` يحدد مالكي البوت عالميًا، ومعرف السيرفر يتحدث تلقائيًا عند الإعداد.'
            );
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (subcommand === 'set') {
            const modal = new Modal()
                .setCustomId(`setup_all_modal:${interaction.user.id}`)
                .setTitle('إعداد معرفات السيرفر');
            const configInput = new TextInputComponent()
                .setCustomId('config_lines')
                .setLabel('سطر لكل إعداد: KEY=ID')
                .setPlaceholder('Rooms.CeatogryPrivteRooms=<#ID>\nAdmins.DiscordStaff=<@&ID>')
                .setStyle('PARAGRAPH')
                .setMaxLength(4000)
                .setRequired(true);
            modal.addComponents(new MessageActionRow().addComponents(configInput));
            return interaction.showModal(modal);
        }
    }

    if (!interaction.isModalSubmit() || !interaction.customId.startsWith('setup_all_modal:')) return;
    const expectedOwnerId = interaction.customId.split(':')[1];
    if (interaction.user.id !== expectedOwnerId ||
        !await isGuildOwner(interaction.guild, interaction.user.id)) {
        return interaction.reply({ content: 'هذا الإعداد متاح لمالك السيرفر فقط.', ephemeral: true });
    }

    const lines = interaction.fields.getTextInputValue('config_lines').split(/\r?\n/);
    const requested = [];
    const errors = [];
    const seenKeys = new Set();

    lines.forEach((line, index) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const separator = trimmed.indexOf('=');
        if (separator < 1) {
            errors.push(`السطر ${index + 1}: استخدم KEY=ID.`);
            return;
        }

        const key = trimmed.slice(0, separator).trim();
        const value = trimmed.slice(separator + 1).trim();
        const field = FIELD_BY_KEY.get(key);
        if (!field) {
            errors.push(`السطر ${index + 1}: المفتاح \`${key}\` غير موجود؛ استخدم /setup-all list.`);
            return;
        }
        if (seenKeys.has(key)) {
            errors.push(`السطر ${index + 1}: المفتاح \`${key}\` مكرر.`);
            return;
        }
        if (!value) {
            errors.push(`السطر ${index + 1}: قيمة \`${key}\` فارغة.`);
            return;
        }
        seenKeys.add(key);
        requested.push({ field, value, line: index + 1 });
    });

    await interaction.deferReply({ ephemeral: true });
    const updates = {};
    for (const entry of requested) {
        const parsed = await parseAndValidateValue(interaction.guild, entry.field, entry.value);
        if (parsed.error) {
            errors.push(`السطر ${entry.line} — \`${entry.field.key}\`: ${parsed.error}`);
        } else {
            updates[entry.field.key] = parsed.value;
        }
    }

    if (errors.length) {
        return interaction.editReply({
            content: `لم تُحفظ الإعدادات بسبب الأخطاء التالية:\n${errors.slice(0, 12).join('\n')}`.slice(0, 1900),
        });
    }
    if (!Object.keys(updates).length) {
        return interaction.editReply('لم أجد أي إعدادات صحيحة لتحديثها.');
    }

    try {
        await saveServerConfig(interaction.guild.id, updates);
        return interaction.editReply(
            `تم حفظ **${Object.keys(updates).length}** إعدادًا لهذا السيرفر. التغييرات تعمل الآن وتبقى محفوظة بعد إعادة تشغيل البوت.`
        );
    } catch (error) {
        console.error('[SetupAll] Failed to save server IDs:', error);
        return interaction.editReply('تعذر حفظ الإعدادات. تحقق من قاعدة البيانات وحاول مرة أخرى.');
    }
});
