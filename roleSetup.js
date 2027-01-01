const { client, db } = require('../../index');
const {
    STORE_ROLES_KEY,
    STORE_ROLE_TIERS,
    parseRoleId,
} = require('../../function/guildStoreRoles');
const isGuildOwner = require('../../function/isGuildOwner');

client.on('interactionCreate', async interaction => {
    if (!interaction.isCommand() || interaction.commandName !== 'role') return;
    if (interaction.options.getSubcommand() !== 'setup') return;

    if (!interaction.guild) {
        return interaction.reply({ content: 'استخدم الأمر داخل السيرفر.', ephemeral: true });
    }
    if (!await isGuildOwner(interaction.guild, interaction.user.id)) {
        return interaction.reply({ content: 'أمر إعداد الرتب متاح لمالك السيرفر فقط.', ephemeral: true });
    }

    const botMember = interaction.guild.me;
    if (!botMember?.permissions.has('MANAGE_ROLES')) {
        return interaction.reply({ content: 'يحتاج البوت صلاحية Manage Roles لإعداد الرتب.', ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });
    const configuredRoles = [];
    const seenRoleIds = new Set();

    for (const tier of STORE_ROLE_TIERS) {
        const input = interaction.options.getString(`role_${tier.price}`);
        const roleId = parseRoleId(input);
        if (!roleId) {
            return interaction.editReply(`أدخل منشن رتبة صحيحًا أو ID صحيحًا لخانة سعر ${tier.price.toLocaleString()}.`);
        }

        if (seenRoleIds.has(roleId)) {
            return interaction.editReply('لا يمكن استخدام الرتبة نفسها لأكثر من سعر.');
        }
        seenRoleIds.add(roleId);

        const role = await interaction.guild.roles.fetch(roleId).catch(() => null);
        if (!role) {
            return interaction.editReply(`لم أجد رتبة سعر ${tier.price.toLocaleString()} في هذا السيرفر.`);
        }
        if (role.id === interaction.guild.id || role.managed) {
            return interaction.editReply(`لا يمكن استخدام رتبة ${role.name} لهذه العملية.`);
        }
        if (role.position >= botMember.roles.highest.position) {
            return interaction.editReply(
                `رتبة البوت يجب أن تكون أعلى من رتبة ${role.name} حتى يستطيع منحها.`
            );
        }

        configuredRoles.push({ roleID: role.id, price: tier.price });
    }

    try {
        await db.set(STORE_ROLES_KEY(interaction.guild.id), configuredRoles);
        return interaction.editReply(
            `تم إعداد **${configuredRoles.length}** رتب لهذا السيرفر. ستظهر أسماؤها في قائمة شراء الرتب.`
        );
    } catch (error) {
        console.error('[RoleSetup] Failed to save guild role configuration:', error);
        return interaction.editReply('تعذر حفظ إعداد الرتب. حاول مرة أخرى.');
    }
});
