const {
    Intents,
    Collection,
    Client,
    GuildMember,
    MessageActionRow,
    WebhookClient,
    MessagePayload,
    GatewayIntentBits,
    MessageSelectMenu,
    Modal,
    MessageEmbed,
    MessageButton,
    MessageAttachment,
    Permissions,
    TextInputComponent
} = require('discord.js');
const { client, db, dbTickets, settings } = require('../../index');
const { getStoreRoles } = require('../../function/guildStoreRoles');
const { createEmbed } = require('../../function/function/Embed');
const { collectPayment } = require('../../function/paymentMethods');
const Roles = require('../../config/Roles');

function normalizeRoleName(name) {
    return String(name || '')
        .normalize('NFKC')
        .toLocaleLowerCase()
        .replace(/[\s_-]+/g, '');
}

function canManageStoreRoles(member, guild) {
    if (!member) return false;
    if (member.permissions?.has(Permissions.FLAGS.ADMINISTRATOR)) return true;
    if (settings.Admins?.DiscordLeder && member.roles.cache.has(settings.Admins.DiscordLeder)) return true;

    const staffRole = settings.Admins?.DiscordStaff && guild.roles.cache.get(settings.Admins.DiscordStaff);
    return Boolean(staffRole && member.roles.highest.position >= staffRole.position);
}

function findRoleByAliases(guild, aliases) {
    const names = new Set(aliases.map(normalizeRoleName));
    return guild.roles.cache.find(role => names.has(normalizeRoleName(role.name))) || null;
}

function uniqueRoleOptions(options) {
    const seen = new Set();
    return options.filter(option => {
        if (seen.has(option.value)) return false;
        seen.add(option.value);
        return true;
    });
}

async function getGrantRoleOptions(guild, category) {
    await guild.roles.fetch().catch(() => null);

    if (category === 'normal') {
        const configuredRoles = await getStoreRoles(guild.id);
        const options = [];
        for (const item of configuredRoles) {
            const role = await guild.roles.fetch(item.roleID).catch(() => null);
            if (!role || role.managed || role.id === guild.id) continue;
            options.push({
                label: role.name.slice(0, 100),
                value: role.id,
                description: `السعر: ${Number(item.price).toLocaleString()} كريدت`.slice(0, 100),
            });
        }
        return uniqueRoleOptions(options).slice(0, 25);
    }

    if (category === 'premium') {
        const premiumRoles = Roles.PremiumRoles || {};
        const definitions = [
            { key: 'DexterS', label: 'dexter S', aliases: ['Dexter S'] },
            { key: 'VipS', label: 'VIP S', aliases: ['VIP S', 'Vip S'] },
        ];
        const options = [];
        for (const definition of definitions) {
            const configuredId = String(premiumRoles[definition.key] || '');
            const role = /^\d{15,22}$/.test(configuredId)
                ? await guild.roles.fetch(configuredId).catch(() => null)
                : findRoleByAliases(guild, definition.aliases);
            if (!role || role.managed || role.id === guild.id) continue;
            options.push({ label: definition.label, value: role.id });
        }
        return uniqueRoleOptions(options);
    }

    if (category === 'extras') {
        const warnRoles = Roles.WarnsRole?.[0] || {};
        const extraRoles = Roles.RoleExtras || {};
        const definitions = [
            { label: 'Warn 100%', roleID: warnRoles.warn100 },
            { label: 'Warn 50%', roleID: warnRoles.warn50 },
            { label: 'Warn 25%', roleID: warnRoles.Warn25 },
            {
                label: 'بائع موثوق',
                roleID: extraRoles.TrustedSeller,
                aliases: ['بائع موثوق', 'بائع معتمد', 'Trusted Seller'],
            },
            {
                label: 'يسمح لهذا الشخص أخذ منشور مجانا',
                roleID: extraRoles.FreePost,
                aliases: ['يسمح لهذا الشخص أخذ منشور مجانا', 'منشور مجاني', 'Free Post', 'FreePost'],
            },
        ];
        const options = [];
        for (const definition of definitions) {
            let role = null;
            if (/^\d{15,22}$/.test(String(definition.roleID || ''))) {
                role = await guild.roles.fetch(definition.roleID).catch(() => null);
            } else if (definition.aliases) {
                role = findRoleByAliases(guild, definition.aliases);
            }
            if (!role || role.managed || role.id === guild.id) continue;
            options.push({
                label: definition.label.slice(0, 100),
                value: role.id,
            });
        }
        return uniqueRoleOptions(options);
    }

    return [];
}

function roleCategoryMenu(targetId, adminId) {
    const row = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`roleGrant:normal:${targetId}:${adminId}`)
            .setLabel('اختر رتبة عادية')
            .setStyle('PRIMARY'),
        new MessageButton()
            .setCustomId(`roleGrant:premium:${targetId}:${adminId}`)
            .setLabel('اختر رتبة مميزة')
            .setStyle('PRIMARY'),
        new MessageButton()
            .setCustomId(`roleGrant:extras:${targetId}:${adminId}`)
            .setLabel('اختر إضافات')
            .setStyle('SECONDARY')
    );
    return [row];
}

function roleGrantEmbed(interaction, targetId, description) {
    return createEmbed({
        interaction,
        title: 'Dexter $ | Roles',
        color: settings.لون_الامبيد,
        description: description || `قم باختيار رتبة أو أكثر لإعطائها إلى <@${targetId}>`,
    });
}

client.on('messageCreate', async (message) => {
    if (message.content.startsWith('$role')) {
        if (!canManageStoreRoles(message.member, message.guild)) return;

        const member = message.mentions.members.first();
        if (!member) return message.reply('**الرجاء منشن العضو المراد إعطاؤه رتبة.**');

        const embed = roleGrantEmbed(message, member.id);
        await message.reply({ embeds: [embed], components: roleCategoryMenu(member.id, message.author.id) });
    }
});

client.on('interactionCreate', async (interaction) => {
    if (interaction.isButton()) {
        const menuMatch = interaction.customId.match(/^roleGrantMenu:(\d{15,22}):(\d{15,22})$/);
        if (menuMatch) {
            const [, targetId, adminId] = menuMatch;
            if (interaction.user.id !== adminId || !canManageStoreRoles(interaction.member, interaction.guild)) {
                return interaction.reply({ content: 'هذه القائمة مخصصة للإداري الذي أنشأها.', ephemeral: true });
            }
            return interaction.update({
                embeds: [roleGrantEmbed(interaction, targetId)],
                components: roleCategoryMenu(targetId, adminId),
            });
        }

        const categoryMatch = interaction.customId.match(/^roleGrant:(normal|premium|extras):(\d{15,22}):(\d{15,22})$/);
        if (categoryMatch) {
            const [, category, targetId, adminId] = categoryMatch;
            if (interaction.user.id !== adminId || !canManageStoreRoles(interaction.member, interaction.guild)) {
                return interaction.reply({ content: 'هذه القائمة مخصصة للإداري الذي أنشأها.', ephemeral: true });
            }

            const options = await getGrantRoleOptions(interaction.guild, category);
            if (!options.length) {
                const hint = category === 'normal'
                    ? 'اضبط الرتب العادية عبر `/role setup`.'
                    : 'اضبط الرتب الإضافية عبر `/setup-all set-role` أو تأكد من وجود الرتب بأسمائها في السيرفر.';
                return interaction.reply({ content: `لا توجد رتب متاحة في هذا القسم. ${hint}`, ephemeral: true });
            }

            const categoryLabels = { normal: 'الرتب العادية', premium: 'الرتب المميزة', extras: 'الإضافات' };
            const select = new MessageSelectMenu()
                .setCustomId(`roleGrantSelect:${category}:${targetId}:${adminId}`)
                .setPlaceholder(`اختر من ${categoryLabels[category]}`)
                .setMinValues(1)
                .setMaxValues(options.length)
                .addOptions(options);
            const back = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId(`roleGrantMenu:${targetId}:${adminId}`)
                    .setLabel('العودة للفئات')
                    .setStyle('SECONDARY')
            );
            return interaction.update({
                embeds: [roleGrantEmbed(interaction, targetId, `اختر رتبة أو أكثر من **${categoryLabels[category]}** لإعطائها إلى <@${targetId}>`)],
                components: [new MessageActionRow().addComponents(select), back],
            });
        }
    }

    if (interaction.isSelectMenu()) {
        const grantMatch = interaction.customId.match(/^roleGrantSelect:(normal|premium|extras):(\d{15,22}):(\d{15,22})$/);
        if (grantMatch) {
            const [, category, targetId, adminId] = grantMatch;
            if (interaction.user.id !== adminId || !canManageStoreRoles(interaction.member, interaction.guild)) {
                return interaction.reply({ content: 'هذه القائمة مخصصة للإداري الذي أنشأها.', ephemeral: true });
            }

            const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
            if (!targetMember) {
                return interaction.reply({ content: 'لم أتمكن من العثور على العضو المستهدف.', ephemeral: true });
            }

            const options = await getGrantRoleOptions(interaction.guild, category);
            const allowedIds = new Set(options.map(option => option.value));
            const selectedIds = [...new Set(interaction.values)];
            if (!selectedIds.length || selectedIds.some(roleId => !allowedIds.has(roleId))) {
                return interaction.reply({ content: 'تعذر التحقق من الرتب المختارة. افتح القائمة من جديد.', ephemeral: true });
            }

            const botMember = interaction.guild.me || await interaction.guild.members.fetch(client.user.id).catch(() => null);
            const blockedRoles = selectedIds
                .map(roleId => interaction.guild.roles.cache.get(roleId))
                .filter(role => !role || role.managed || !botMember || role.position >= botMember.roles.highest.position);
            if (blockedRoles.length) {
                return interaction.reply({
                    content: 'رتبة البوت يجب أن تكون أعلى من كل الرتب المختارة، وأن تكون الرتب غير مُدارة.',
                    ephemeral: true,
                });
            }

            await interaction.deferUpdate();
            try {
                await targetMember.roles.add(selectedIds, `Role assignment by ${interaction.user.tag}`);
            } catch (error) {
                console.error('[RoleGrant] Failed to assign selected roles:', error);
                return interaction.editReply({
                    embeds: [roleGrantEmbed(interaction, targetId, 'تعذر منح بعض الرتب. تحقق من ترتيب الرتب وصلاحية Manage Roles.')],
                    components: roleCategoryMenu(targetId, adminId),
                });
            }

            const selectedRoles = selectedIds
                .map(roleId => interaction.guild.roles.cache.get(roleId))
                .filter(Boolean);
            const logChannel = settings.Rooms.LogRoles && interaction.guild.channels.cache.get(settings.Rooms.LogRoles);
            if (logChannel) {
                const logEmbed = createEmbed({
                    interaction,
                    title: 'منح رتب بواسطة الإدارة',
                    color: '#00ff00',
                    description: `**الإداري:** ${interaction.user}\n**العضو:** ${targetMember}\n**الرتب:** ${selectedRoles.map(role => role.name).join('، ')}`,
                });
                await logChannel.send({ embeds: [logEmbed] }).catch(error => {
                    console.error('[RoleGrant] Failed to send role assignment log:', error);
                });
            }

            const back = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId(`roleGrantMenu:${targetId}:${adminId}`)
                    .setLabel('العودة للفئات')
                    .setStyle('SUCCESS')
            );
            return interaction.editReply({
                embeds: [roleGrantEmbed(interaction, targetId, `تم منح ${selectedRoles.map(role => `<@&${role.id}>`).join('، ')} إلى <@${targetId}> بنجاح.`)],
                components: [back],
            });
        }
    }

    if (interaction.isSelectMenu()) {
        
        if (interaction.customId === 'select_Buy') {
            const selectedValue = interaction.values[0];
            if (selectedValue === 'Buy_Role') {
                const rolesData = await getStoreRoles(interaction.guild.id);
                if (!rolesData.length) {
                    return interaction.reply({
                        content: 'رتب المتجر غير مضبوطة لهذا السيرفر. اطلب من مالك السيرفر استخدام `/role setup`.',
                        ephemeral: true,
                    });
                }
                const roleOptions = await Promise.all(rolesData.map(async role => {
                    const discordRole = await interaction.guild.roles.fetch(role.roleID).catch(() => null);
                    return {
                        label: discordRole ? discordRole.name : 'Unknown Role',
                        value: role.roleID,
                        description: `سعرها : ${role.price}`,
                    };
                }));
                const but = new MessageActionRow().addComponents(
                    new MessageButton().setCustomId('CancelButton').setLabel('الغاء العملية ؟').setStyle('DANGER')
                );
                const row = new MessageActionRow().addComponents(
                    new MessageSelectMenu().setCustomId('RolesBuy').setPlaceholder(`اختار الرتبة`).addOptions(roleOptions)
                );
                await interaction.update({ embeds: [interaction.message.embeds[0].setDescription(`اختار الرتبة الي محتاج تشتريها 😊`)], components: [row, but] });
            }
        }

        else if (interaction.customId === 'admin_give_role') {
            const [roleID, memberID] = interaction.values[0].split('_');
            const targetMember = await interaction.guild.members.fetch(memberID).catch(() => null);
            const role = await interaction.guild.roles.fetch(roleID).catch(() => null);

            if (!targetMember || !role) return interaction.reply({ content: 'حدث خطأ في العثور على العضو أو الرتبة', ephemeral: true });

            await targetMember.roles.add(roleID);

            const logChannel = interaction.guild.channels.cache.get(settings.Rooms.LogRoles);
            const logEmbed = createEmbed({
                interaction: interaction,
                title: `منح رتبة بواسطة الإدارة`,
                color: '#00ff00',
                description: `**تم منح رتبة بواسطة:** ${interaction.user}\n**للعضو:** ${targetMember}\n**الرتبة:** ${role}\n**التوقيت:** <t:${Math.floor(Date.now() / 1000)}:R>`
            });

            const logButtons = new MessageActionRow().addComponents(
                new MessageButton().setCustomId(`info_${memberID}`).setLabel('استعلام عن العضو').setStyle('SECONDARY'),
                new MessageButton().setCustomId(`remove_${roleID}_${memberID}`).setLabel('سحب الرتبة').setStyle('DANGER')
            );

            if (logChannel) await logChannel.send({ embeds: [logEmbed], components: [logButtons] });
            await interaction.update({ content: `✅ تم منح الرتبة لـ ${targetMember} بنجاح.`, embeds: [], components: [] });
        }

        else if (interaction.customId === 'RolesBuy') {
            const selectedRoleID = interaction.values[0];
            const rolesData = await getStoreRoles(interaction.guild.id);
            const selectedRole = rolesData.find(role => role.roleID === selectedRoleID);
            
            if (selectedRole) {
                const price = selectedRole.price;
                const tax = Math.floor(price * (20 / 19) + 1);
                const RoleInfo = await interaction.guild.roles.fetch(selectedRole.roleID).catch(() => null);
                if (!RoleInfo) {
                    return interaction.reply({
                        content: 'هذه الرتبة لم تعد موجودة. على مالك السيرفر تحديث الإعداد عبر `/role setup`.',
                        ephemeral: true,
                    });
                }
                const payment = await collectPayment(interaction, {
                    settings,
                    productTitle: `عملية شراء رتبة ${RoleInfo.name}`,
                    productDescription: `الرتبة: **${RoleInfo.name}** — السعر: **${price.toLocaleString()} كريدت**`,
                    price,
                    tax,
                    bankId: settings.BankID,
                    color: settings.لون_الامبيد,
                });
                if (!payment.ok) return;

                try {
                    await interaction.member.roles.add(selectedRole.roleID);
                } catch (error) {
                    console.error('[RolePurchase] Payment verified but role assignment failed:', error);
                    return interaction.editReply({
                        embeds: [createEmbed({
                            interaction,
                            title: 'تم استلام الدفع',
                            color: '#ff9900',
                            description: `تم التحقق من الدفع عبر ${payment.provider} لكن تعذر منح رتبة ${RoleInfo.name}. تواصل مع الإدارة لإكمال الطلب.`,
                        })],
                        components: [],
                    });
                }

                const DataTicket = await dbTickets.get(`Tickets_Support`);
                const ExitData = DataTicket?.find((t) => t.Ticket === interaction.channel.id);
                if (ExitData) {
                    ExitData.Buys = ExitData.Buys == null ? `شراء رتبة ${RoleInfo.name}` : ExitData.Buys + `، شراء رتبة ${RoleInfo.name}`;
                    await dbTickets.set(`Tickets_Support`, DataTicket);
                }

                await interaction.editReply({
                    embeds: [createEmbed({
                        interaction,
                        title: 'عملية شراء رتبة ناجحة',
                        color: '#00ff00',
                        description: `تم شراء رتبة **${RoleInfo.name}** بنجاح عبر **${payment.provider}** ✅`,
                    })],
                    components: [],
                });

                const Log = interaction.guild.channels.cache.get(settings.Rooms.LogRoles);
                if (Log) {
                    const logEmbed = createEmbed({
                        interaction,
                        title: 'عملية شراء رتبة ناجحة',
                        color: '#00ff00',
                        description: `- الشخص : ${interaction.user}\n- الرتبة : ${RoleInfo.name}\n- السعر : ${price}\n- طريقة الدفع : ${payment.provider}\n- الوقت : <t:${Math.floor(Date.now() / 1000)}:R>`
                    });
                    const logButtons = new MessageActionRow().addComponents(
                        new MessageButton().setCustomId(`info_${interaction.user.id}`).setLabel('استعلام').setStyle('SECONDARY'),
                        new MessageButton().setCustomId(`remove_${selectedRoleID}_${interaction.user.id}`).setLabel('سحب الرتبة').setStyle('DANGER')
                    );
                    await Log.send({ embeds: [logEmbed], components: [logButtons] });
                }
            }
        }
    }

    if (interaction.isButton()) {
        const [action, data1, data2] = interaction.customId.split('_');

        if (action === 'remove') {
            const roleID = data1;
            const memberID = data2;
            const member = await interaction.guild.members.fetch(memberID).catch(() => null);
            if (member) {
                await member.roles.remove(roleID);
                await interaction.reply({ content: `تم سحب الرتبة من ${member} بنجاح.`, ephemeral: true });
            }
        }

        if (action === 'info') {
            const memberID = data1;
            const member = await interaction.guild.members.fetch(memberID).catch(() => null);
            if (member) {
                await interaction.reply({
                    content: `**معلومات العضو:**\nالأسم: ${member.user.tag}\nالأيدي: ${member.id}\nتاريخ الدخول: <t:${Math.floor(member.joinedTimestamp / 1000)}:R>`,
                    ephemeral: true
                });
            }
        }
        
        if (interaction.customId === 'CancelButton') {
            await interaction.update({ content: 'تم إلغاء العملية.', embeds: [], components: [] });
        }

        if (interaction.customId.startsWith('CopyTransfer_')) {
            const encoded = interaction.customId.slice('CopyTransfer_'.length);
            const transferCode = Buffer.from(encoded, 'base64').toString('utf8');
            await interaction.reply({ content: transferCode, ephemeral: true });
        }
    }
});
