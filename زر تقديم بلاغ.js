const {
    Client,
    GatewayIntentBits,
    Partials,
    Modal,
    MessageActionRow,
    MessageButton,
    MessageSelectMenu,
    MessageEmbed,
    TextInputComponent,
    Permissions,
    Collection
} = require('discord.js');

const { client, db, settings } = require('../../index');
const { createEmbed } = require('../../function/function/Embed');
const fs = require('fs');
const path = require('path');
const https = require('https');

const EMOJIS = {
    SUCCESS: '✅',
    ERROR: '❌',
    WARNING: '⚠️',
    PENDING: '⏳',
    JUDGE: '⚖️',
    EVIDENCE: '📎',
    CASE: '📋',
    SCAMMER: '🚫',
    VICTIM: '👤',
    TRANSFER: '🔄',
    REVIEW: '🔍',
    APPEAL: '📢',
    ARCHIVE: '📦',
    STATS: '📊',
    TIME: '⏰',
    SHIELD: '🛡️'
};

const CONFIG = {
    get SCAMMERS_ROOM() { return settings.Rooms.Scammers; },
    get JUDGE_ROLE() { return settings.Admins.Kdaa; },
    get VERDICT_ROOM() { return settings.Rooms.Verdicts; },
    get CASE_ARCHIVE() { return settings.Rooms.CaseArchive; },
    EVIDENCE_TIME:     300000,
    APPEAL_TIME:       86400000,
    AUTO_ARCHIVE:      604800000,
    EMBED_COLOR:       '#2B2D31',
    SUCCESS_COLOR:     '#57F287',
    DANGER_COLOR:      '#ED4245',    WARNING_COLOR:     '#FEE75C',
    GOLD_COLOR:        '#FFD700',
    JUDGE_COLOR:       '#5865F2',
    SHAME_IMAGE:       'https://i.postimg.cc/59zftHkb/New-Project-36-1.png',
    SHAME_EXTRA_IMG:   'https://timg.eu.cc/8OIh4OFChb.png',
    BACKUP_DIR:        path.join(__dirname, '../../data/backups'),
    EVIDENCE_DIR:      path.join(__dirname, '../../data/evidence'),
    TRANSFER_COOLDOWN: 300000,
    EXTENSION_TIME:    60000,
};

const activeCases        = new Collection();
const judgeTimers        = new Collection();
const evidenceCollectors = new Collection();
const appealCooldowns    = new Collection();
const transferCooldowns  = new Collection();

if (!fs.existsSync(CONFIG.BACKUP_DIR))   fs.mkdirSync(CONFIG.BACKUP_DIR,   { recursive: true });
if (!fs.existsSync(CONFIG.EVIDENCE_DIR)) fs.mkdirSync(CONFIG.EVIDENCE_DIR, { recursive: true });

function downloadFile(url, dest) {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(dest);
        https.get(url, res => {
            res.pipe(file);
            file.on('finish', () => { file.close(); resolve(dest); });
        }).on('error', err => {
            fs.unlink(dest, () => {});
            reject(err);
        });
    });
}

async function saveEvidenceFiles(caseId, evidenceUrls) {
    const caseEvidenceDir = path.join(CONFIG.EVIDENCE_DIR, caseId);
    if (!fs.existsSync(caseEvidenceDir)) fs.mkdirSync(caseEvidenceDir, { recursive: true });

    const savedPaths = [];
    for (let i = 0; i < evidenceUrls.length; i++) {
        const url      = evidenceUrls[i];
        const ext      = url.split('?')[0].split('.').pop().split('/').pop() || 'png';
        const fileName = `evidence_${i + 1}.${ext}`;
        const dest     = path.join(caseEvidenceDir, fileName);
        try {
            await downloadFile(url, dest);
            savedPaths.push(dest);
        } catch (e) {
            console.error(`[EVIDENCE] فشل تحميل الدليل ${i + 1}:`, e.message);
        }
    }    return savedPaths;
}

function saveFullBackup(caseId, caseData) {
    try {
        const backupPath = path.join(CONFIG.BACKUP_DIR, `${caseId}.json`);
        const dataToSave = {
            caseId:          caseData.caseId          || caseId,
            scammerId:       caseData.scammerId        || null,
            victimId:        caseData.victimId         || null,
            reporterId:      caseData.reporterId       || null,
            story:           caseData.story            || '',
            amount:          caseData.amount           || '',
            item:            caseData.item             || '',
            evidence:        Array.isArray(caseData.evidence)        ? [...caseData.evidence]        : [],
            extraNotes:      caseData.extraNotes       || '',
            additionalNotes: Array.isArray(caseData.additionalNotes) ? [...caseData.additionalNotes] : [],
            status:          caseData.status           || 'pending',
            judgeId:         caseData.judgeId          || null,
            verdict:         caseData.verdict          || null,
            cleared:         caseData.cleared          || false,
            clearedBy:       caseData.clearedBy        || null,
            clearedAt:       caseData.clearedAt        || null,
            createdAt:       caseData.createdAt        || Date.now(),
            updatedAt:       Date.now(),
            receivedAt:      caseData.receivedAt       || null,
            closedAt:        caseData.closedAt         || null,
            archivedAt:      caseData.archivedAt       || null,
            savedAt:         Date.now(),
            guildId:         caseData.guildId          || null,
            channelId:       caseData.channelId        || null,
            messageId:       caseData.messageId        || null,
            applyMessageId:  caseData.applyMessageId   || null,
            scammerInfo:     caseData.scammerInfo      || { tag: 'غير معروف', id: caseData.scammerId  || null },
            victimInfo:      caseData.victimInfo       || { tag: 'غير معروف', id: caseData.victimId   || null },
            reporterInfo:    caseData.reporterInfo     || { tag: 'غير معروف', id: caseData.reporterId || null },
            judgeInfo:       caseData.judgeInfo        || null,
            clearerInfo:     caseData.clearerInfo      || null,
            reviewRequests:  Array.isArray(caseData.reviewRequests) ? [...caseData.reviewRequests] : [],
            transfers:       Array.isArray(caseData.transfers)      ? [...caseData.transfers]      : [],
            appeals:         Array.isArray(caseData.appeals)        ? [...caseData.appeals]        : [],
        };
        fs.writeFileSync(backupPath, JSON.stringify(dataToSave, null, 2), 'utf8');

        const indexPath = path.join(CONFIG.BACKUP_DIR, 'index.json');
        let index = [];
        if (fs.existsSync(indexPath)) {
            try { index = JSON.parse(fs.readFileSync(indexPath, 'utf8')); }
            catch { index = []; }
        }        if (!Array.isArray(index)) index = [];
        if (!index.includes(caseId)) {
            index.push(caseId);
            fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), 'utf8');
        }
    } catch (err) {
        console.error('[BACKUP] خطأ في حفظ الباكب:', err);
    }
}

function updateBackup(caseId, updates) {
    try {
        const backupPath = path.join(CONFIG.BACKUP_DIR, `${caseId}.json`);
        let existing = {};
        if (fs.existsSync(backupPath)) {
            try { existing = JSON.parse(fs.readFileSync(backupPath, 'utf8')); }
            catch { existing = {}; }
        }
        const merged = {
            caseId:          updates.caseId          ?? existing.caseId          ?? caseId,
            scammerId:       updates.scammerId        ?? existing.scammerId       ?? null,
            victimId:        updates.victimId         ?? existing.victimId        ?? null,
            reporterId:      updates.reporterId       ?? existing.reporterId      ?? null,
            story:           updates.story            ?? existing.story           ?? '',
            amount:          updates.amount           ?? existing.amount          ?? '',
            item:            updates.item             ?? existing.item            ?? '',
            evidence:        Array.isArray(updates.evidence)        ? [...updates.evidence]        : (Array.isArray(existing.evidence)        ? [...existing.evidence]        : []),
            extraNotes:      updates.extraNotes       ?? existing.extraNotes      ?? '',
            additionalNotes: Array.isArray(updates.additionalNotes) ? [...updates.additionalNotes] : (Array.isArray(existing.additionalNotes) ? [...existing.additionalNotes] : []),
            status:          updates.status           ?? existing.status          ?? 'pending',
            judgeId:         updates.judgeId          !== undefined ? updates.judgeId          : (existing.judgeId          ?? null),
            verdict:         updates.verdict          !== undefined ? updates.verdict          : (existing.verdict          ?? null),
            cleared:         updates.cleared          !== undefined ? updates.cleared          : (existing.cleared          ?? false),
            clearedBy:       updates.clearedBy        !== undefined ? updates.clearedBy        : (existing.clearedBy        ?? null),
            clearedAt:       updates.clearedAt        !== undefined ? updates.clearedAt        : (existing.clearedAt        ?? null),
            createdAt:       existing.createdAt       || Date.now(),
            updatedAt:       Date.now(),
            receivedAt:      updates.receivedAt       !== undefined ? updates.receivedAt       : (existing.receivedAt       ?? null),
            closedAt:        updates.closedAt         !== undefined ? updates.closedAt         : (existing.closedAt         ?? null),
            archivedAt:      updates.archivedAt       !== undefined ? updates.archivedAt       : (existing.archivedAt       ?? null),
            savedAt:         Date.now(),
            guildId:         updates.guildId          ?? existing.guildId         ?? null,
            channelId:       updates.channelId        ?? existing.channelId       ?? null,
            messageId:       updates.messageId        ?? existing.messageId       ?? null,
            applyMessageId:  updates.applyMessageId   ?? existing.applyMessageId  ?? null,
            scammerInfo:     updates.scammerInfo      ?? existing.scammerInfo     ?? { tag: 'غير معروف', id: null },
            victimInfo:      updates.victimInfo       ?? existing.victimInfo      ?? { tag: 'غير معروف', id: null },
            reporterInfo:    updates.reporterInfo     ?? existing.reporterInfo    ?? { tag: 'غير معروف', id: null },
            judgeInfo:       updates.judgeInfo        !== undefined ? updates.judgeInfo        : (existing.judgeInfo        ?? null),
            clearerInfo:     updates.clearerInfo      !== undefined ? updates.clearerInfo      : (existing.clearerInfo      ?? null),            reviewRequests:  Array.isArray(updates.reviewRequests)  ? [...updates.reviewRequests]  : (Array.isArray(existing.reviewRequests)  ? [...existing.reviewRequests]  : []),
            transfers:       Array.isArray(updates.transfers)       ? [...updates.transfers]       : (Array.isArray(existing.transfers)       ? [...existing.transfers]       : []),
            appeals:         Array.isArray(updates.appeals)         ? [...updates.appeals]         : (Array.isArray(existing.appeals)         ? [...existing.appeals]         : []),
        };
        fs.writeFileSync(backupPath, JSON.stringify(merged, null, 2), 'utf8');
    } catch (err) {
        console.error('[BACKUP] خطأ في تحديث الباكب:', err);
    }
}

function generateCaseId() {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random    = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `QD-${timestamp}-${random}`;
}

function formatDate(date = new Date()) {
    return new Intl.DateTimeFormat('ar-EG', {
        year:     'numeric',
        month:    'long',
        day:      'numeric',
        hour:     '2-digit',
        minute:   '2-digit',
        timeZone: 'Africa/Cairo'
    }).format(date);
}

async function fetchMemberInfo(guild, userId) {
    try {
        const member = await guild.members.fetch(userId);
        const user   = member.user;
        return {
            tag:        user.tag,
            id:         user.id,
            mention:    `<@${user.id}>`,
            avatar:     user.displayAvatarURL({ dynamic: true, size: 512 }),
            createdAt:  formatDate(user.createdAt),
            joinedAt:   formatDate(member.joinedAt),
            roles:      member.roles.cache.filter(r => r.id !== guild.id).map(r => `<@&${r.id}>`).join(', ') || 'لا يوجد',
            isInServer: true
        };
    } catch {
        try {
            const user = await client.users.fetch(userId);
            return {
                tag:        user.tag,
                id:         user.id,
                mention:    `<@${user.id}>`,
                avatar:     user.displayAvatarURL({ dynamic: true, size: 512 }),
                createdAt:  formatDate(user.createdAt),                joinedAt:   'غير موجود في السيرفر',
                roles:      'غير موجود في السيرفر',
                isInServer: false
            };
        } catch {
            return null;
        }
    }
}

function buildFullCaseObject(caseId, caseData) {
    const sid = caseData.scammerId  ? String(caseData.scammerId)  : null;
    const vid = caseData.victimId   ? String(caseData.victimId)   : null;
    const rid = caseData.reporterId ? String(caseData.reporterId) : null;
    const jid = caseData.judgeId    ? String(caseData.judgeId)    : null;
    const cid = caseData.clearedBy  ? String(caseData.clearedBy)  : null;

    return {
        caseId:          caseData.caseId          || caseId,
        scammerId:       sid,
        victimId:        vid,
        reporterId:      rid,
        story:           caseData.story            || '',
        amount:          caseData.amount           || '',
        item:            caseData.item             || '',
        evidence:        Array.isArray(caseData.evidence)        ? [...caseData.evidence]        : [],
        extraNotes:      caseData.extraNotes       || '',
        additionalNotes: Array.isArray(caseData.additionalNotes) ? [...caseData.additionalNotes] : [],
        status:          caseData.status           || 'pending',
        judgeId:         jid,
        verdict:         caseData.verdict          || null,
        cleared:         caseData.cleared          || false,
        clearedBy:       cid,
        clearedAt:       caseData.clearedAt        || null,
        createdAt:       caseData.createdAt        || Date.now(),
        updatedAt:       Date.now(),
        receivedAt:      caseData.receivedAt       || null,
        closedAt:        caseData.closedAt         || null,
        archivedAt:      caseData.archivedAt       || null,
        savedAt:         Date.now(),
        guildId:         caseData.guildId          || null,
        channelId:       caseData.channelId        || null,
        messageId:       caseData.messageId        || null,
        applyMessageId:  caseData.applyMessageId   || null,
        scammerInfo:     caseData.scammerInfo      || { tag: 'غير معروف', id: sid },
        victimInfo:      caseData.victimInfo       || { tag: 'غير معروف', id: vid },
        reporterInfo:    caseData.reporterInfo     || { tag: 'غير معروف', id: rid },
        judgeInfo:       caseData.judgeInfo        || null,
        clearerInfo:     caseData.clearerInfo      || null,
        reviewRequests:  Array.isArray(caseData.reviewRequests) ? [...caseData.reviewRequests] : [],        transfers:       Array.isArray(caseData.transfers)      ? [...caseData.transfers]      : [],
        appeals:         Array.isArray(caseData.appeals)        ? [...caseData.appeals]        : [],
    };
}

function getArrayFromDB(key) {
    const val = db.get(key);
    return Array.isArray(val) ? val : [];
}

function saveCaseToDB(caseId, caseData) {
    try {
        const fullData = buildFullCaseObject(caseId, caseData);

        db.set(`case_${caseId}`, fullData);

        const allCases = getArrayFromDB('all_cases');
        if (!allCases.includes(caseId)) {
            allCases.push(caseId);
            db.set('all_cases', allCases);
        }

        if (fullData.scammerId) {
            const scammerCases = getArrayFromDB(`scammer_cases_${fullData.scammerId}`);
            if (!scammerCases.includes(caseId)) {
                scammerCases.push(caseId);
                db.set(`scammer_cases_${fullData.scammerId}`, scammerCases);
            }
        }

        if (fullData.victimId) {
            const victimCases = getArrayFromDB(`victim_cases_${fullData.victimId}`);
            if (!victimCases.includes(caseId)) {
                victimCases.push(caseId);
                db.set(`victim_cases_${fullData.victimId}`, victimCases);
            }
        }

        if (fullData.reporterId) {
            const reporterCases = getArrayFromDB(`reporter_cases_${fullData.reporterId}`);
            if (!reporterCases.includes(caseId)) {
                reporterCases.push(caseId);
                db.set(`reporter_cases_${fullData.reporterId}`, reporterCases);
            }
        }

        if (fullData.judgeId) {
            const judgeCases = getArrayFromDB(`judge_cases_${fullData.judgeId}`);
            if (!judgeCases.includes(caseId)) {
                judgeCases.push(caseId);                db.set(`judge_cases_${fullData.judgeId}`, judgeCases);
            }
        }

        activeCases.set(caseId, fullData);
        saveFullBackup(caseId, fullData);
    } catch (err) {
        console.error('[DB] خطأ في حفظ القضية:', err);
    }
}

function getCaseFromDB(caseId) {
    try {
        let caseData = db.get(`case_${caseId}`);
        if (!caseData) {
            const backupPath = path.join(CONFIG.BACKUP_DIR, `${caseId}.json`);
            if (fs.existsSync(backupPath)) {
                const backupContent = fs.readFileSync(backupPath, 'utf8');
                caseData = JSON.parse(backupContent);
            } else {
                return null;
            }
        }
        const fullData = buildFullCaseObject(caseId, caseData);
        db.set(`case_${caseId}`, fullData);
        activeCases.set(caseId, fullData);
        return fullData;
    } catch (err) {
        console.error('[DB] خطأ في قراءة القضية:', err);
        return null;
    }
}

function updateCaseInDB(caseId, updates) {
    try {
        let existing = getCaseFromDB(caseId);
        if (!existing) return null;

        const mergedRaw = { ...existing, ...updates, updatedAt: Date.now(), savedAt: Date.now() };
        const merged = buildFullCaseObject(caseId, mergedRaw);

        if (updates.judgeId && String(updates.judgeId) !== existing.judgeId) {
            const judgeCases = getArrayFromDB(`judge_cases_${String(updates.judgeId)}`);
            if (!judgeCases.includes(caseId)) {
                judgeCases.push(caseId);
                db.set(`judge_cases_${String(updates.judgeId)}`, judgeCases);
            }
        }

        db.set(`case_${caseId}`, merged);        activeCases.set(caseId, merged);
        updateBackup(caseId, updates);
        return merged;
    } catch (err) {
        console.error('[DB] خطأ في تحديث القضية:', err);
        return null;
    }
}

function isAdminOrStaff(member) {
    if (!member) return false;
    return member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) ||
           member.permissions.has(Permissions.FLAGS.MANAGE_GUILD);
}

function updateJudgeStats(judgeId, action, caseData = null) {
    try {
        let stats = db.get(`judge_stats_${judgeId}`) || {
            totalCases:     0,
            guiltyCases:    0,
            innocentCases:  0,
            transfers:      0,
            reviewRequests: 0,
            averageTime:    0,
            caseTimes:      [],
            joinedAt:       Date.now()
        };

        if (action === 'case_received') {
            stats.totalCases++;
            stats.lastCaseAt = Date.now();
        } else if (action === 'guilty') {
            stats.guiltyCases++;
            if (caseData && caseData.receivedAt) {
                const caseTime  = Date.now() - caseData.receivedAt;
                stats.caseTimes.push(caseTime);
                const totalTime = stats.caseTimes.reduce((a, b) => a + b, 0);
                stats.averageTime = Math.floor(totalTime / stats.caseTimes.length);
            }
        } else if (action === 'innocent') {
            stats.innocentCases++;
            if (caseData && caseData.receivedAt) {
                const caseTime  = Date.now() - caseData.receivedAt;
                stats.caseTimes.push(caseTime);
                const totalTime = stats.caseTimes.reduce((a, b) => a + b, 0);
                stats.averageTime = Math.floor(totalTime / stats.caseTimes.length);
            }
        } else if (action === 'transfer') {
            stats.transfers++;
        } else if (action === 'review_request') {            stats.reviewRequests++;
        }

        db.set(`judge_stats_${judgeId}`, stats);
    } catch (err) {
        console.error('[STATS] خطأ في تحديث احصائيات القاضي:', err);
    }
}

function getJudgeStats(judgeId) {
    return db.get(`judge_stats_${judgeId}`) || {
        totalCases:     0,
        guiltyCases:    0,
        innocentCases:  0,
        transfers:      0,
        reviewRequests: 0,
        averageTime:    0,
        caseTimes:      [],
        joinedAt:       Date.now()
    };
}

client.on('guildMemberAdd', async member => {
    const guild  = member.guild;
    const userId = member.user.id;

    const scammerCases = getArrayFromDB(`scammer_cases_${userId}`);
    if (scammerCases.length === 0) return;

    const allCasesData = scammerCases.map(id => getCaseFromDB(id)).filter(Boolean);
    const guiltyCount  = allCasesData.filter(c => c.verdict === 'guilty' && !c.cleared).length;
    if (guiltyCount === 0) return;

    const shameChannel = guild.channels.cache.get(CONFIG.VERDICT_ROOM);

    try {
        const warnEmbed = new MessageEmbed()
            .setTitle(`${EMOJIS.WARNING} تحذير - نصاب دخل السيرفر ${EMOJIS.SCAMMER}`)
            .setDescription(
                `المستخدم <@${userId}> دخل السيرفر وعليه ${guiltyCount} حكم نصب مسجل\n\n` +
                `${EMOJIS.SHIELD} غير مرحب بك في هذا السيرفر يا نصاب`
            )
            .addField(`${EMOJIS.VICTIM} المستخدم`, `<@${userId}>`, true)
            .addField(`${EMOJIS.CASE} عدد احكام النصب`, `${guiltyCount}`, true)
            .setColor(CONFIG.DANGER_COLOR)
            .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 512 }))
            .setFooter({ text: `${EMOJIS.SHIELD} نظام الحماية التلقائي` })
            .setTimestamp();

        if (shameChannel) await shameChannel.send({ embeds: [warnEmbed] });    } catch (e) {
        console.error('[AUTO-BAN] خطأ في إرسال رسالة التحذير:', e.message);
    }

    try {
        await member.ban({ reason: `نصاب مشهور - ${guiltyCount} حكم نصب مسجل` });
    } catch (e) {
        console.error('[AUTO-BAN] خطأ في البان:', e.message);
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    if (interaction.customId !== 'Apply_Blag') return;

    const modal = new Modal()
        .setCustomId('blagModal')
        .setTitle(`${EMOJIS.CASE} تقديم بلاغ رسمي عن نصاب`);

    const scammerID = new TextInputComponent()
        .setCustomId('scammerID')
        .setLabel('معرف النصاب (ID)')
        .setPlaceholder('ادخل الـ ID الخاص بالنصاب وليس اليوزر نيم')
        .setStyle('SHORT')
        .setRequired(true)
        .setMinLength(17)
        .setMaxLength(20);

    const victimID = new TextInputComponent()
        .setCustomId('MansubID')
        .setLabel('معرف المنصوب عليه (ID)')
        .setPlaceholder('ادخل الـ ID الخاص بالشخص المنصوب عليه')
        .setStyle('SHORT')
        .setRequired(true)
        .setMinLength(17)
        .setMaxLength(20);

    const story = new TextInputComponent()
        .setCustomId('story')
        .setLabel('تفاصيل القضية')
        .setPlaceholder('اشرح ما حدث بالتفصيل: كيف تعاملتم، ماذا حدث، متى حدث...')
        .setStyle('PARAGRAPH')
        .setRequired(true)
        .setMinLength(30)
        .setMaxLength(1000);

    const amount = new TextInputComponent()
        .setCustomId('amount')
        .setLabel('قيمة المبلغ او البضاعة')
        .setPlaceholder('ادخل المبلغ او القيمة التقريبية للبضاعة')        .setStyle('SHORT')
        .setRequired(true)
        .setMinLength(1)
        .setMaxLength(100);

    const item = new TextInputComponent()
        .setCustomId('Item')
        .setLabel('نوع السلعة او الخدمة')
        .setPlaceholder('مثال: كريديت، حساب، منتج، خدمة...')
        .setStyle('SHORT')
        .setRequired(true)
        .setMinLength(2)
        .setMaxLength(100);

    modal.addComponents(
        new MessageActionRow().addComponents(scammerID),
        new MessageActionRow().addComponents(victimID),
        new MessageActionRow().addComponents(story),
        new MessageActionRow().addComponents(amount),
        new MessageActionRow().addComponents(item)
    );

    await interaction.showModal(modal);
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isModalSubmit()) return;
    if (interaction.customId !== 'blagModal') return;

    await interaction.deferReply({ ephemeral: true });

    const scammerId  = interaction.fields.getTextInputValue('scammerID').trim();
    const victimId   = interaction.fields.getTextInputValue('MansubID').trim();
    const story      = interaction.fields.getTextInputValue('story').trim();
    const amount     = interaction.fields.getTextInputValue('amount').trim();
    const item       = interaction.fields.getTextInputValue('Item').trim();
    const reporterId = interaction.user.id;

    if (!/^\d{17,20}$/.test(scammerId)) {
        return interaction.editReply({
            content: `${EMOJIS.ERROR} معرف النصاب غير صحيح! تاكد ان الـ ID يتكون من 17 الى 20 رقم فقط.`
        });
    }

    if (!/^\d{17,20}$/.test(victimId)) {
        return interaction.editReply({
            content: `${EMOJIS.ERROR} معرف المنصوب عليه غير صحيح! تاكد ان الـ ID يتكون من 17 الى 20 رقم فقط.`
        });
    }
    if (scammerId === victimId) {
        return interaction.editReply({
            content: `${EMOJIS.ERROR} لا يمكن ان يكون النصاب والمنصوب عليه نفس الشخص!`
        });
    }

    const caseId = generateCaseId();

    const scammerInfo  = await fetchMemberInfo(interaction.guild, scammerId);
    const victimInfo   = await fetchMemberInfo(interaction.guild, victimId);
    const reporterInfo = await fetchMemberInfo(interaction.guild, reporterId);

    const caseData = {
        caseId,
        scammerId,
        victimId,
        reporterId,
        story,
        amount,
        item,
        evidence:        [],
        extraNotes:      '',
        additionalNotes: [],
        status:          'pending_evidence',
        judgeId:         null,
        verdict:         null,
        cleared:         false,
        clearedBy:       null,
        clearedAt:       null,
        createdAt:       Date.now(),
        updatedAt:       Date.now(),
        receivedAt:      null,
        closedAt:        null,
        archivedAt:      null,
        savedAt:         Date.now(),
        guildId:         interaction.guild.id,
        channelId:       interaction.channel.id,
        messageId:       null,
        applyMessageId:  null,
        scammerInfo:     scammerInfo  || { tag: 'غير معروف', id: scammerId  },
        victimInfo:      victimInfo   || { tag: 'غير معروف', id: victimId   },
        reporterInfo:    reporterInfo || { tag: 'غير معروف', id: reporterId },
        judgeInfo:       null,
        clearerInfo:     null,
        reviewRequests:  [],
        transfers:       [],
        appeals:         []
    };

    saveCaseToDB(caseId, caseData);
    const evidenceEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.WARNING} خطوة مهمة - ارفاق الادلة ${EMOJIS.EVIDENCE}`)
        .setDescription(
            `${EMOJIS.CASE} تم تسجيل بلاغك برقم قضية: **${caseId}**\n\n` +
            `${EMOJIS.WARNING} **يجب عليك الان ارفاق ادلة القضية قبل التقديم النهائي**\n` +
            `${EMOJIS.ERROR} بدون ادلة لن يتم قبول البلاغ\n\n` +
            `${EMOJIS.EVIDENCE} اضغط على زر ارفاق ادلة لبدء رفع الصور والمستندات`
        )
        .setColor(CONFIG.WARNING_COLOR)
        .setFooter({ text: `${EMOJIS.CASE} رقم القضية: ${caseId}` })
        .setTimestamp();

    const evidenceRow = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`add_evidence_${caseId}`)
            .setLabel('ارفاق ادلة')
            .setEmoji(EMOJIS.EVIDENCE)
            .setStyle('PRIMARY')
    );

    await interaction.editReply({
        content: `${EMOJIS.SUCCESS} تم تسجيل البلاغ برقم: **${caseId}**\n${EMOJIS.WARNING} يجب عليك ارفاق ادلة الان`
    });

    const sentMsg = await interaction.channel.send({
        embeds:     [evidenceEmbed],
        components: [evidenceRow]
    });

    caseData.messageId = sentMsg.id;
    caseData.status = 'pending_evidence';
    updateCaseInDB(caseId, { messageId: sentMsg.id, status: 'pending_evidence' });
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('add_evidence_')) return;

    const caseId   = interaction.customId.replace('add_evidence_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const uid = String(interaction.user.id);    const reporterId = String(caseData.reporterId);
    const victimId = String(caseData.victimId);

    if (uid !== reporterId && uid !== victimId) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} فقط صاحب البلاغ او المنصوب عليه يمكنه ارفاق الادلة`,
            ephemeral: true
        });
    }

    const modal = new Modal()
        .setCustomId(`evidence_modal_${caseId}`)
        .setTitle(`${EMOJIS.EVIDENCE} ارفاق دليل نصي`);

    const noteInput = new TextInputComponent()
        .setCustomId('evidence_note')
        .setLabel('وصف الدليل او الملاحظات الاضافية')
        .setPlaceholder('اشرح الدليل الذي ستقدمه، مثلا: لقطة شاشة من المحادثة، ايصال التحويل...')
        .setStyle('PARAGRAPH')
        .setRequired(true)
        .setMinLength(10)
        .setMaxLength(500);

    modal.addComponents(new MessageActionRow().addComponents(noteInput));
    await interaction.showModal(modal);
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isModalSubmit()) return;
    if (!interaction.customId.startsWith('evidence_modal_')) return;

    const caseId   = interaction.customId.replace('evidence_modal_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const note = interaction.fields.getTextInputValue('evidence_note');
    caseData.extraNotes = note;
    activeCases.set(caseId, caseData);
    updateCaseInDB(caseId, { extraNotes: note });

    await interaction.reply({
        content:
            `${EMOJIS.SUCCESS} **الان ارسل صورك او ملفاتك كادلة**\n\n` +
            `${EMOJIS.TIME} لديك **5 دقائق** لارسال صورك في هذه القناة\n` +            `${EMOJIS.EVIDENCE} يمكنك ارسال اكثر من صورة\n` +
            `${EMOJIS.WARNING} بعد انتهاء الوقت سيتم اغلاق ملف الادلة تلقائيا`,
        ephemeral: false
    });

    startImageCollection(interaction.channel, caseId, caseData, interaction.guild);
});

async function startImageCollection(channel, caseId, caseData, guild) {
    if (evidenceCollectors.has(channel.id)) {
        evidenceCollectors.get(channel.id).stop();
    }

    const filter = msg =>
        (String(msg.author.id) === String(caseData.reporterId) || String(msg.author.id) === String(caseData.victimId)) &&
        (msg.attachments.size > 0 || msg.content.startsWith('http'));

    const collector = channel.createMessageCollector({ filter, time: CONFIG.EVIDENCE_TIME });
    evidenceCollectors.set(channel.id, collector);

    const imageUrls     = [];
    let collectorActive = true;

    const extensionRow = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`extend_evidence_${caseId}`)
            .setLabel('تمديد الوقت 60 ثانية')
            .setEmoji(EMOJIS.TIME)
            .setStyle('PRIMARY'),
        new MessageButton()
            .setCustomId(`finish_evidence_${caseId}`)
            .setLabel('اكتفيت - انهاء')
            .setEmoji(EMOJIS.SUCCESS)
            .setStyle('SUCCESS')
    );

    const controlMsg = await channel.send({
        content:    `${EMOJIS.PENDING} **التحكم في وقت رفع الادلة:**`,
        components: [extensionRow]
    });

    const buttonFilter = i =>
        (i.customId === `extend_evidence_${caseId}` || i.customId === `finish_evidence_${caseId}`) &&
        (String(i.user.id) === String(caseData.reporterId) || String(i.user.id) === String(caseData.victimId));

    const buttonCollector = channel.createMessageComponentCollector({
        filter: buttonFilter,
        time:   CONFIG.EVIDENCE_TIME + 300000
    });
    buttonCollector.on('collect', async btnInteraction => {
        if (btnInteraction.customId === `extend_evidence_${caseId}`) {
            if (collectorActive) {
                collector.resetTimer({ time: collector.options.time + CONFIG.EXTENSION_TIME });
                await btnInteraction.reply({
                    content:   `${EMOJIS.SUCCESS} تم تمديد الوقت 60 ثانية اضافية`,
                    ephemeral: true
                });
            }
        } else if (btnInteraction.customId === `finish_evidence_${caseId}`) {
            collector.stop('manual');
            collectorActive = false;
            await btnInteraction.reply({
                content:   `${EMOJIS.SUCCESS} تم انهاء رفع الادلة`,
                ephemeral: true
            });
        }
    });

    collector.on('collect', async msg => {
        msg.attachments.forEach(att => {
            if (att.contentType?.startsWith('image/') || att.url) {
                imageUrls.push(att.url);
            }
        });

        if (msg.content.startsWith('http')) imageUrls.push(msg.content);

        await msg.react(EMOJIS.SUCCESS).catch(() => {});

        await channel.send({
            content: `${EMOJIS.SUCCESS} تم استلام الدليل رقم **${imageUrls.length}**\n${EMOJIS.EVIDENCE} اجمالي الادلة المستلمة: **${imageUrls.length}**`,
        }).then(m => setTimeout(() => m.delete().catch(() => {}), 8000));
    });

    collector.on('end', async () => {
        evidenceCollectors.delete(channel.id);
        collectorActive = false;
        buttonCollector.stop();

        try { await controlMsg.delete().catch(() => {}); } catch {}

        if (imageUrls.length === 0) {
            const noEvidenceEmbed = new MessageEmbed()
                .setTitle(`${EMOJIS.ERROR} لم يتم ارفاق ادلة`)
                .setDescription(
                    `${EMOJIS.WARNING} لم يتم ارفاق اي ادلة للقضية **${caseId}**\n\n` +
                    `${EMOJIS.ERROR} **لا يمكن تقديم البلاغ بدون ادلة**\n` +
                    `${EMOJIS.EVIDENCE} يرجى الضغط على زر ارفاق ادلة مرة اخرى`
                )                .setColor(CONFIG.DANGER_COLOR)
                .setTimestamp();

            await channel.send({ embeds: [noEvidenceEmbed] });

            const updatedCase = activeCases.get(caseId) || getCaseFromDB(caseId);
            if (updatedCase) {
                updatedCase.status = 'pending';
                activeCases.set(caseId, updatedCase);
                updateCaseInDB(caseId, { status: 'pending' });
                await sendCaseToJudgesRoom(caseId, updatedCase, guild);
            }
            return;
        }

        const updatedCase = activeCases.get(caseId) || getCaseFromDB(caseId);
        if (updatedCase) {
            updatedCase.evidence = [...(updatedCase.evidence || []), ...imageUrls];
            activeCases.set(caseId, updatedCase);
            updateCaseInDB(caseId, { evidence: updatedCase.evidence });

            if (updatedCase.evidence.length > 0) {
                saveEvidenceFiles(caseId, updatedCase.evidence).catch(err => {
                    console.error('[EVIDENCE] خطأ في حفظ الادلة محليا:', err);
                });
            }

            await finalizeCaseSubmission(channel, caseId, updatedCase, guild, null);
        }
    });
}

async function finalizeCaseSubmission(channel, caseId, caseData, guild, interaction) {
    const evidenceText = caseData.evidence?.length > 0
        ? `${EMOJIS.SUCCESS} تم ارفاق **${caseData.evidence.length}** دليل`
        : `${EMOJIS.WARNING} لم يتم ارفاق ادلة`;

    const closingEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.SUCCESS} تم اغلاق ملف الادلة`)
        .setDescription(
            `${EMOJIS.CASE} تم ارفاق جميع اوراق القضية والادلة\n\n` +
            `${EMOJIS.CASE} رقم القضية: **${caseId}**\n` +
            `${EMOJIS.EVIDENCE} الادلة المرفقة: ${evidenceText}\n` +
            `${EMOJIS.PENDING} الحالة: **بانتظار استلام القاضي**\n\n` +
            `${EMOJIS.JUDGE} سيتم اشعارك عند صدور الحكم`
        )
        .setColor(CONFIG.SUCCESS_COLOR)
        .setTimestamp();

    const sendFn = interaction        ? (data) => interaction.reply(data)
        : (data) => channel.send(data);

    await sendFn({ embeds: [closingEmbed] });

    caseData.status = 'pending';
    updateCaseInDB(caseId, { status: 'pending' });

    await sendCaseToJudgesRoom(caseId, caseData, guild);
    await sendCaseToReporterChannel(caseId, caseData, guild);

    try {
        const originalMsg = await channel.messages.fetch(caseData.messageId).catch(() => null);
        if (originalMsg) {
            const disabledRow = new MessageActionRow().addComponents(
                new MessageButton()
                    .setCustomId('disabled_add_evidence')
                    .setLabel('تم اغلاق الادلة')
                    .setStyle('SECONDARY')
                    .setDisabled(true)
            );
            await originalMsg.edit({ components: [disabledRow] });
        }
    } catch {}
}

async function sendCaseToReporterChannel(caseId, caseData, guild) {
    const reporterChannel = guild.channels.cache.get(caseData.channelId);
    if (!reporterChannel) return;

    const summaryEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.CASE} تم تقديم بلاغك بنجاح`)
        .setDescription(
            `${EMOJIS.SUCCESS} تم استلام بلاغك وسيتم مراجعته من قبل القضاة\n\n` +
            `${EMOJIS.CASE} رقم القضية: **${caseId}**\n` +
            `${EMOJIS.TIME} تاريخ التقديم: ${formatDate()}\n` +
            `${EMOJIS.PENDING} الحالة: **بانتظار القاضي**`
        )
        .addField(
            `${EMOJIS.SCAMMER} المتهم (النصاب)`,
            `المنشن: <@${caseData.scammerId}>\nالايدي: \`${caseData.scammerId}\`\nالاسم: ${caseData.scammerInfo?.tag ?? 'غير معروف'}`,
            true
        )
        .addField(
            `${EMOJIS.VICTIM} المدعي (المنصوب عليه)`,
            `المنشن: <@${caseData.victimId}>\nالايدي: \`${caseData.victimId}\`\nالاسم: ${caseData.victimInfo?.tag ?? 'غير معروف'}`,
            true
        )
        .addField(
            `${EMOJIS.CASE} مقدم البلاغ`,            `المنشن: <@${caseData.reporterId}>\nالايدي: \`${caseData.reporterId}\`\nالاسم: ${caseData.reporterInfo?.tag ?? 'غير معروف'}`,
            false
        )
        .addField('\u200b', '\u200b', false)
        .addField(`${EMOJIS.CASE} السلعة`, caseData.item, true)
        .addField(`${EMOJIS.CASE} القيمة`, caseData.amount, true)
        .addField('\u200b', '\u200b', false)
        .addField(`${EMOJIS.CASE} ملخص القضية`, caseData.story)
        .addField(
            `${EMOJIS.EVIDENCE} الادلة`,
            caseData.evidence?.length > 0
                ? `**${caseData.evidence.length}** دليل مرفق`
                : 'لا توجد ادلة مرفقة'
        )
        .addField(
            `${EMOJIS.CASE} ملاحظات مقدم البلاغ`,
            caseData.extraNotes ? caseData.extraNotes : 'لا توجد ملاحظات'
        )
        .setColor(CONFIG.SUCCESS_COLOR)
        .setFooter({ text: `${EMOJIS.JUDGE} نظام المحاكم الرسمي - ${caseId}` })
        .setTimestamp();

    if (caseData.scammerInfo?.avatar) summaryEmbed.setThumbnail(caseData.scammerInfo.avatar);

    await reporterChannel.send({ embeds: [summaryEmbed] });
}

async function sendCaseToJudgesRoom(caseId, caseData, guild) {
    const judgesChannel = guild.channels.cache.get(CONFIG.SCAMMERS_ROOM);
    if (!judgesChannel) return console.error('[ERROR] روم النصابين غير موجود');

    const summaryEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.CASE} قضية جديدة - بانتظار الاستلام ${EMOJIS.PENDING}`)
        .setDescription(
            `${EMOJIS.CASE} رقم القضية: **${caseId}**\n` +
            `${EMOJIS.TIME} تاريخ التقديم: ${formatDate()}\n` +
            `${EMOJIS.PENDING} الحالة: **بانتظار القاضي**`
        )
        .addField(
            `${EMOJIS.SCAMMER} المتهم (النصاب)`,
            `المنشن: <@${caseData.scammerId}>\nالايدي: \`${caseData.scammerId}\`\nالاسم: ${caseData.scammerInfo?.tag ?? 'غير معروف'}`,
            true
        )
        .addField(
            `${EMOJIS.VICTIM} المدعي (المنصوب عليه)`,
            `المنشن: <@${caseData.victimId}>\nالايدي: \`${caseData.victimId}\`\nالاسم: ${caseData.victimInfo?.tag ?? 'غير معروف'}`,
            true
        )
        .addField(
            `${EMOJIS.CASE} مقدم البلاغ`,            `المنشن: <@${caseData.reporterId}>\nالايدي: \`${caseData.reporterId}\`\nالاسم: ${caseData.reporterInfo?.tag ?? 'غير معروف'}`,
            false
        )
        .addField('\u200b', '\u200b', false)
        .addField(`${EMOJIS.CASE} السلعة`, caseData.item, true)
        .addField(`${EMOJIS.CASE} القيمة`, caseData.amount, true)
        .addField('\u200b', '\u200b', false)
        .addField(`${EMOJIS.CASE} ملخص القضية`, caseData.story)
        .addField(
            `${EMOJIS.EVIDENCE} الادلة`,
            caseData.evidence?.length > 0
                ? `**${caseData.evidence.length}** دليل مرفق - استخدم زر التفاصيل لمشاهدتها`
                : 'لا توجد ادلة مرفقة'
        )
        .addField(
            `${EMOJIS.CASE} ملاحظات مقدم البلاغ`,
            caseData.extraNotes ? caseData.extraNotes : 'لا توجد ملاحظات'
        )
        .setColor(CONFIG.WARNING_COLOR)
        .setFooter({ text: `${EMOJIS.JUDGE} نظام المحاكم الرسمي - ${caseId}` })
        .setTimestamp();

    if (caseData.scammerInfo?.avatar) summaryEmbed.setThumbnail(caseData.scammerInfo.avatar);

    const actionRow = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`receive_case_${caseId}`)
            .setLabel('استلام القضية')
            .setEmoji(EMOJIS.JUDGE)
            .setStyle('PRIMARY')
    );

    await judgesChannel.send({
        content:    `<@&${CONFIG.JUDGE_ROLE}> ${EMOJIS.CASE} قضية جديدة تنتظر المراجعة`,
        embeds:     [summaryEmbed],
        components: [actionRow]
    });
}

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('receive_case_')) return;

    const caseId = interaction.customId.replace('receive_case_', '');

    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} ليس لديك صلاحية استلام القضايا. هذا الزر مخصص لاصحاب رول القاضي فقط`,
            ephemeral: true        });
    }

    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);
    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على بيانات القضية`,
            ephemeral: true
        });
    }

    if (caseData.status !== 'pending' && caseData.status !== 'pending_evidence') {
        const judgeInfo = await fetchMemberInfo(interaction.guild, caseData.judgeId);
        return interaction.reply({
            content:   `${EMOJIS.WARNING} هذه القضية تم استلامها بالفعل من قبل ${judgeInfo?.tag || 'قاضي آخر'}`,
            ephemeral: true
        });
    }

    const judgeInfo = await fetchMemberInfo(interaction.guild, interaction.user.id);

    caseData.status     = 'in_progress';
    caseData.judgeId    = interaction.user.id;
    caseData.judgeInfo  = judgeInfo || { tag: 'غير معروف', id: interaction.user.id };
    caseData.receivedAt = Date.now();
    activeCases.set(caseId, caseData);
    updateCaseInDB(caseId, {
        status:     'in_progress',
        judgeId:    interaction.user.id,
        judgeInfo:  judgeInfo || { tag: 'غير معروف', id: interaction.user.id },
        receivedAt: Date.now()
    });

    updateJudgeStats(interaction.user.id, 'case_received');

    const receivedEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.SUCCESS} تم استلام القضية ${EMOJIS.JUDGE}`)
        .setDescription(
            `${EMOJIS.CASE} رقم القضية: **${caseId}**\n` +
            `${EMOJIS.JUDGE} القاضي المسؤول: <@${interaction.user.id}>\n` +
            `${EMOJIS.CASE} ايدي القاضي: \`${interaction.user.id}\`\n` +
            `${EMOJIS.TIME} وقت الاستلام: ${formatDate()}\n` +
            `${EMOJIS.PENDING} الحالة: **قيد المراجعة**`
        )
        .setColor(CONFIG.JUDGE_COLOR)
        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
        .setFooter({ text: `${EMOJIS.JUDGE} نظام المحاكم الرسمي - ${caseId}` })
        .setTimestamp();

    const judgeActionsRow = new MessageActionRow().addComponents(        new MessageButton()
            .setCustomId(`view_details_${caseId}`)
            .setLabel('تفاصيل الصور والادلة')
            .setEmoji(EMOJIS.EVIDENCE)
            .setStyle('SECONDARY'),
        new MessageButton()
            .setCustomId(`issue_verdict_${caseId}`)
            .setLabel('اصدار الحكم')
            .setEmoji(EMOJIS.JUDGE)
            .setStyle('PRIMARY'),
        new MessageButton()
            .setCustomId(`request_review_${caseId}`)
            .setLabel('اعادة نظر - نقص ادلة')
            .setEmoji(EMOJIS.REVIEW)
            .setStyle('DANGER')
    );

    const transferRow = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`transfer_case_${caseId}`)
            .setLabel('نقل القضية لقاضي آخر')
            .setEmoji(EMOJIS.TRANSFER)
            .setStyle('SECONDARY')
    );

    const disabledReceive = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`disabled_receive_${caseId}`)
            .setLabel(`تم الاستلام - القاضي: ${interaction.user.tag}`)
            .setStyle('SUCCESS')
            .setDisabled(true)
    );

    await interaction.update({ components: [disabledReceive] });
    await interaction.channel.send({
        embeds:     [receivedEmbed],
        components: [judgeActionsRow, transferRow]
    });
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('transfer_case_')) return;

    const caseId   = interaction.customId.replace('transfer_case_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,            ephemeral: true
        });
    }

    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} ليس لديك صلاحية`,
            ephemeral: true
        });
    }

    if (String(caseData.judgeId) !== String(interaction.user.id)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} فقط القاضي المسؤول يمكنه نقل القضية`,
            ephemeral: true
        });
    }

    const lastTransfer = transferCooldowns.get(caseId);
    if (lastTransfer && Date.now() - lastTransfer < CONFIG.TRANSFER_COOLDOWN) {
        const remaining = Math.ceil((CONFIG.TRANSFER_COOLDOWN - (Date.now() - lastTransfer)) / 60000);
        return interaction.reply({
            content:   `${EMOJIS.TIME} يجب الانتظار **${remaining}** دقيقة قبل نقل القضية مرة اخرى`,
            ephemeral: true
        });
    }

    const modal = new Modal()
        .setCustomId(`transfer_modal_${caseId}`)
        .setTitle(`${EMOJIS.TRANSFER} نقل القضية لقاضي آخر`);

    const reasonInput = new TextInputComponent()
        .setCustomId('transfer_reason')
        .setLabel('سبب نقل القضية')
        .setPlaceholder('اذكر السبب: انشغال، عدم تخصص، تضارب مصالح...')
        .setStyle('PARAGRAPH')
        .setRequired(true)
        .setMinLength(10)
        .setMaxLength(500);

    modal.addComponents(new MessageActionRow().addComponents(reasonInput));
    await interaction.showModal(modal);
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isModalSubmit()) return;
    if (!interaction.customId.startsWith('transfer_modal_')) return;

    const caseId   = interaction.customId.replace('transfer_modal_', '');    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const reason        = interaction.fields.getTextInputValue('transfer_reason');
    const fromJudgeInfo = await fetchMemberInfo(interaction.guild, interaction.user.id);

    transferCooldowns.set(caseId, Date.now());

    const transferRecord = {
        fromJudgeId:   caseData.judgeId,
        fromJudgeTag:  fromJudgeInfo?.tag || 'غير معروف',
        fromJudgeInfo: fromJudgeInfo || { tag: 'غير معروف', id: caseData.judgeId },
        reason:        reason,
        timestamp:     Date.now()
    };

    if (!caseData.transfers) caseData.transfers = [];
    caseData.transfers.push(transferRecord);

    caseData.status    = 'pending';
    caseData.judgeId   = null;
    caseData.judgeInfo = null;
    activeCases.set(caseId, caseData);
    updateCaseInDB(caseId, {
        status:    'pending',
        judgeId:   null,
        judgeInfo: null,
        transfers: caseData.transfers
    });

    updateJudgeStats(interaction.user.id, 'transfer');

    const transferEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.TRANSFER} تم نقل القضية`)
        .setDescription(
            `${EMOJIS.CASE} رقم القضية: **${caseId}**\n` +
            `${EMOJIS.JUDGE} القاضي السابق: <@${interaction.user.id}>\n` +
            `${EMOJIS.CASE} ايدي القاضي السابق: \`${interaction.user.id}\`\n` +
            `${EMOJIS.CASE} السبب: ${reason}\n\n` +
            `${EMOJIS.PENDING} القضية الان في انتظار استلام قاضي جديد`
        )
        .setColor(CONFIG.WARNING_COLOR)
        .setTimestamp();
    await interaction.reply({ embeds: [transferEmbed] });

    const judgesChannel = interaction.guild.channels.cache.get(CONFIG.SCAMMERS_ROOM);
    if (judgesChannel) {
        const notifyEmbed = new MessageEmbed()
            .setTitle(`${EMOJIS.TRANSFER} قضية تم نقلها - بحاجة لقاضي ${EMOJIS.JUDGE}`)
            .setDescription(
                `${EMOJIS.CASE} رقم القضية: **${caseId}**\n` +
                `${EMOJIS.TRANSFER} تم نقلها من: <@${interaction.user.id}>\n` +
                `${EMOJIS.CASE} السبب: ${reason}\n\n` +
                `${EMOJIS.PENDING} القضية بحاجة لقاضي جديد`
            )
            .setColor(CONFIG.WARNING_COLOR)
            .setTimestamp();

        const actionRow = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`receive_case_${caseId}`)
                .setLabel('استلام القضية')
                .setEmoji(EMOJIS.JUDGE)
                .setStyle('PRIMARY')
        );

        await judgesChannel.send({
            content:    `<@&${CONFIG.JUDGE_ROLE}> ${EMOJIS.TRANSFER} قضية منقولة تحتاج قاضي`,
            embeds:     [notifyEmbed],
            components: [actionRow]
        });
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('request_review_')) return;

    const caseId   = interaction.customId.replace('request_review_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} ليس لديك صلاحية`,
            ephemeral: true        });
    }

    if (String(caseData.judgeId) !== String(interaction.user.id)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} فقط القاضي المسؤول يمكنه طلب اعادة النظر`,
            ephemeral: true
        });
    }

    const modal = new Modal()
        .setCustomId(`review_modal_${caseId}`)
        .setTitle(`${EMOJIS.REVIEW} طلب اعادة نظر - نقص ادلة`);

    const reasonInput = new TextInputComponent()
        .setCustomId('review_reason')
        .setLabel('اذكر النواقص في الادلة')
        .setPlaceholder('حدد ما هي الادلة الناقصة او المعلومات المطلوبة لاستكمال القضية...')
        .setStyle('PARAGRAPH')
        .setRequired(true)
        .setMinLength(20)
        .setMaxLength(1000);

    modal.addComponents(new MessageActionRow().addComponents(reasonInput));
    await interaction.showModal(modal);
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isModalSubmit()) return;
    if (!interaction.customId.startsWith('review_modal_')) return;

    const caseId   = interaction.customId.replace('review_modal_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const reason          = interaction.fields.getTextInputValue('review_reason');
    const judgeReviewInfo = await fetchMemberInfo(interaction.guild, interaction.user.id);

    const reviewRecord = {
        judgeId:   interaction.user.id,
        judgeTag:  judgeReviewInfo?.tag || 'غير معروف',
        judgeInfo: judgeReviewInfo || { tag: 'غير معروف', id: interaction.user.id },
        reason:    reason,
        timestamp: Date.now(),        status:    'pending'
    };

    if (!caseData.reviewRequests) caseData.reviewRequests = [];
    caseData.reviewRequests.push(reviewRecord);

    caseData.status = 'under_review';
    activeCases.set(caseId, caseData);
    updateCaseInDB(caseId, {
        status:         'under_review',
        reviewRequests: caseData.reviewRequests
    });

    updateJudgeStats(interaction.user.id, 'review_request');

    await interaction.reply({
        content:   `${EMOJIS.SUCCESS} تم ارسال طلب اعادة النظر للمدعي`,
        ephemeral: true
    });

    const caseOriginChannel = interaction.guild.channels.cache.get(caseData.channelId);
    if (caseOriginChannel) {
        const reviewEmbed = new MessageEmbed()
            .setTitle(`${EMOJIS.REVIEW} طلب اعادة نظر - نقص في الادلة ${EMOJIS.WARNING}`)
            .setDescription(
                `<@${caseData.victimId}> ${EMOJIS.JUDGE} القاضي <@${interaction.user.id}> طلب اعادة نظر في القضية **${caseId}**\n\n` +
                `${EMOJIS.CASE} **السبب:**\n${reason}\n\n` +
                `${EMOJIS.EVIDENCE} **الرجاء ادخال الادلة الناقصة وتوضيح القضية بشكل اكبر**`
            )
            .setColor(CONFIG.WARNING_COLOR)
            .setFooter({ text: `${EMOJIS.CASE} القضية ${caseId}` })
            .setTimestamp();

        const reviewActionsRow = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`add_missing_evidence_${caseId}`)
                .setLabel('ارفاق ادلة اضافية')
                .setEmoji(EMOJIS.EVIDENCE)
                .setStyle('PRIMARY')
        );

        await caseOriginChannel.send({
            content:    `<@${caseData.victimId}>`,
            embeds:     [reviewEmbed],
            components: [reviewActionsRow]
        });
    }
});

client.on('interactionCreate', async interaction => {    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('add_missing_evidence_')) return;

    const caseId   = interaction.customId.replace('add_missing_evidence_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const uid = String(interaction.user.id);
    if (uid !== String(caseData.victimId) && uid !== String(caseData.reporterId)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} ليس لديك صلاحية`,
            ephemeral: true
        });
    }

    const modal = new Modal()
        .setCustomId(`missing_evidence_modal_${caseId}`)
        .setTitle(`${EMOJIS.EVIDENCE} ارفاق ادلة اضافية`);

    const noteInput = new TextInputComponent()
        .setCustomId('additional_note')
        .setLabel('توضيح الادلة الاضافية')
        .setPlaceholder('اشرح الادلة الجديدة التي ستقدمها...')
        .setStyle('PARAGRAPH')
        .setRequired(true)
        .setMinLength(10)
        .setMaxLength(500);

    modal.addComponents(new MessageActionRow().addComponents(noteInput));
    await interaction.showModal(modal);
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isModalSubmit()) return;
    if (!interaction.customId.startsWith('missing_evidence_modal_')) return;

    const caseId   = interaction.customId.replace('missing_evidence_modal_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });    }

    const note = interaction.fields.getTextInputValue('additional_note');

    if (!caseData.additionalNotes) caseData.additionalNotes = [];
    caseData.additionalNotes.push({
        note:      note,
        timestamp: Date.now(),
        authorId:  interaction.user.id,
        authorTag: interaction.user.tag
    });

    activeCases.set(caseId, caseData);
    updateCaseInDB(caseId, { additionalNotes: caseData.additionalNotes });

    await interaction.reply({
        content:   `${EMOJIS.SUCCESS} **هل تريد ارفاق صور اضافية؟**`,
        ephemeral: false
    });

    const confirmRow = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`confirm_add_images_${caseId}`)
            .setLabel('نعم - ارفاق صور')
            .setEmoji(EMOJIS.SUCCESS)
            .setStyle('PRIMARY'),
        new MessageButton()
            .setCustomId(`skip_add_images_${caseId}`)
            .setLabel('لا - اكتفيت')
            .setEmoji(EMOJIS.ERROR)
            .setStyle('SECONDARY')
    );

    await interaction.channel.send({
        content:    `${EMOJIS.EVIDENCE} هل تريد ارفاق صور اضافية؟`,
        components: [confirmRow]
    });
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;

    if (interaction.customId.startsWith('confirm_add_images_')) {
        const caseId   = interaction.customId.replace('confirm_add_images_', '');
        const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

        if (!caseData) {
            return interaction.reply({
                content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
                ephemeral: true            });
        }

        await interaction.reply({
            content:   `${EMOJIS.TIME} لديك **5 دقائق** لارفاق الصور الاضافية`,
            ephemeral: false
        });

        startAdditionalImageCollection(interaction.channel, caseId, caseData, interaction.guild);

    } else if (interaction.customId.startsWith('skip_add_images_')) {
        const caseId   = interaction.customId.replace('skip_add_images_', '');
        const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

        if (!caseData) {
            return interaction.reply({
                content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
                ephemeral: true
            });
        }

        caseData.status = 'in_progress';
        activeCases.set(caseId, caseData);
        updateCaseInDB(caseId, { status: 'in_progress' });

        const doneEmbed = new MessageEmbed()
            .setTitle(`${EMOJIS.SUCCESS} تم استلام المعلومات الاضافية`)
            .setDescription(
                `${EMOJIS.CASE} تم استلام التوضيحات الاضافية للقضية **${caseId}**\n` +
                `${EMOJIS.JUDGE} سيتم مراجعتها من قبل القاضي`
            )
            .setColor(CONFIG.SUCCESS_COLOR)
            .setTimestamp();

        await interaction.reply({ embeds: [doneEmbed] });

        const judgesChannel = interaction.guild.channels.cache.get(CONFIG.SCAMMERS_ROOM);
        if (judgesChannel) {
            await judgesChannel.send({
                content: `<@${caseData.judgeId}> ${EMOJIS.EVIDENCE} تم اضافة توضيحات للقضية **${caseId}**`,
                embeds:  [doneEmbed]
            });
        }
    }
});

async function startAdditionalImageCollection(channel, caseId, caseData, guild) {
    if (evidenceCollectors.has(channel.id)) {
        evidenceCollectors.get(channel.id).stop();
    }
    const filter = msg =>
        String(msg.author.id) === String(caseData.victimId) &&
        (msg.attachments.size > 0 || msg.content.startsWith('http'));

    const collector = channel.createMessageCollector({ filter, time: CONFIG.EVIDENCE_TIME });
    evidenceCollectors.set(channel.id, collector);

    const imageUrls     = [];
    let collectorActive = true;

    const extensionRow = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`extend_additional_${caseId}`)
            .setLabel('تمديد الوقت 60 ثانية')
            .setEmoji(EMOJIS.TIME)
            .setStyle('PRIMARY'),
        new MessageButton()
            .setCustomId(`finish_additional_${caseId}`)
            .setLabel('اكتفيت - انهاء')
            .setEmoji(EMOJIS.SUCCESS)
            .setStyle('SUCCESS')
    );

    const controlMsg = await channel.send({
        content:    `${EMOJIS.PENDING} **التحكم في وقت رفع الادلة الاضافية:**`,
        components: [extensionRow]
    });

    const buttonFilter = i =>
        (i.customId === `extend_additional_${caseId}` || i.customId === `finish_additional_${caseId}`) &&
        String(i.user.id) === String(caseData.victimId);

    const buttonCollector = channel.createMessageComponentCollector({
        filter: buttonFilter,
        time:   CONFIG.EVIDENCE_TIME + 300000
    });

    buttonCollector.on('collect', async btnInteraction => {
        if (btnInteraction.customId === `extend_additional_${caseId}`) {
            if (collectorActive) {
                collector.resetTimer({ time: collector.options.time + CONFIG.EXTENSION_TIME });
                await btnInteraction.reply({
                    content:   `${EMOJIS.SUCCESS} تم تمديد الوقت 60 ثانية اضافية`,
                    ephemeral: true
                });
            }
        } else if (btnInteraction.customId === `finish_additional_${caseId}`) {
            collector.stop('manual');
            collectorActive = false;            await btnInteraction.reply({
                content:   `${EMOJIS.SUCCESS} تم انهاء رفع الادلة الاضافية`,
                ephemeral: true
            });
        }
    });

    collector.on('collect', async msg => {
        msg.attachments.forEach(att => {
            if (att.contentType?.startsWith('image/') || att.url) {
                imageUrls.push(att.url);
            }
        });

        if (msg.content.startsWith('http')) imageUrls.push(msg.content);

        await msg.react(EMOJIS.SUCCESS).catch(() => {});

        await channel.send({
            content: `${EMOJIS.SUCCESS} تم استلام الدليل الاضافي رقم **${imageUrls.length}**`,
        }).then(m => setTimeout(() => m.delete().catch(() => {}), 8000));
    });

    collector.on('end', async () => {
        evidenceCollectors.delete(channel.id);
        collectorActive = false;
        buttonCollector.stop();

        try { await controlMsg.delete().catch(() => {}); } catch {}

        const updatedCase = activeCases.get(caseId) || getCaseFromDB(caseId);
        if (updatedCase) {
            if (imageUrls.length > 0) {
                updatedCase.evidence = [...(updatedCase.evidence || []), ...imageUrls];
                activeCases.set(caseId, updatedCase);
                updateCaseInDB(caseId, { evidence: updatedCase.evidence });

                saveEvidenceFiles(caseId, imageUrls).catch(err => {
                    console.error('[EVIDENCE] خطأ في حفظ الادلة الاضافية:', err);
                });
            }

            updatedCase.status = 'in_progress';
            activeCases.set(caseId, updatedCase);
            updateCaseInDB(caseId, { status: 'in_progress' });

            const doneEmbed = new MessageEmbed()
                .setTitle(`${EMOJIS.SUCCESS} تم استلام الادلة الاضافية`)
                .setDescription(
                    `${EMOJIS.EVIDENCE} تم استلام **${imageUrls.length}** دليل اضافي للقضية **${caseId}**\n` +                    `${EMOJIS.JUDGE} سيتم مراجعتها من قبل القاضي`
                )
                .setColor(CONFIG.SUCCESS_COLOR)
                .setTimestamp();

            await channel.send({ embeds: [doneEmbed] });

            const judgesChannel = guild.channels.cache.get(CONFIG.SCAMMERS_ROOM);
            if (judgesChannel) {
                await judgesChannel.send({
                    content: `<@${updatedCase.judgeId}> ${EMOJIS.EVIDENCE} تم اضافة **${imageUrls.length}** دليل اضافي للقضية **${caseId}**`,
                    embeds:  [doneEmbed]
                });
            }
        }
    });
}

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('view_details_')) return;

    const caseId   = interaction.customId.replace('view_details_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} ليس لديك صلاحية`,
            ephemeral: true
        });
    }

    if (caseData.judgeId && String(caseData.judgeId) !== String(interaction.user.id)) {
        return interaction.reply({
            content:   `${EMOJIS.WARNING} هذه القضية تحت يد القاضي <@${caseData.judgeId}>`,
            ephemeral: true
        });
    }

    await interaction.reply({
        content:   `${EMOJIS.PENDING} سيتم ارسال تفاصيل القضية كاملة في الخاص...`,
        ephemeral: true    });

    try {
        const dmChannel = await interaction.user.createDM();

        const detailEmbed = new MessageEmbed()
            .setTitle(`${EMOJIS.CASE} تفاصيل القضية الكاملة - ${caseId}`)
            .setDescription(
                `${EMOJIS.TIME} تاريخ التقديم: ${formatDate(new Date(caseData.createdAt))}\n` +
                `${EMOJIS.PENDING} الحالة: ${caseData.status === 'in_progress' ? 'قيد المراجعة' : caseData.status}`
            )
            .addField(
                `${EMOJIS.SCAMMER} بيانات المتهم (النصاب)`,
                `المنشن: <@${caseData.scammerId}>\n` +
                `الايدي: \`${caseData.scammerId}\`\n` +
                `الاسم: ${caseData.scammerInfo?.tag ?? 'غير معروف'}\n` +
                `تاريخ انشاء الحساب: ${caseData.scammerInfo?.createdAt ?? 'غير معروف'}\n` +
                `تاريخ الانضمام: ${caseData.scammerInfo?.joinedAt ?? 'غير معروف'}\n` +
                `موجود في السيرفر: ${caseData.scammerInfo?.isInServer ? 'نعم' : 'لا'}`
            )
            .addField(
                `${EMOJIS.VICTIM} بيانات المدعي (المنصوب عليه)`,
                `المنشن: <@${caseData.victimId}>\n` +
                `الايدي: \`${caseData.victimId}\`\n` +
                `الاسم: ${caseData.victimInfo?.tag ?? 'غير معروف'}\n` +
                `تاريخ انشاء الحساب: ${caseData.victimInfo?.createdAt ?? 'غير معروف'}\n` +
                `تاريخ الانضمام: ${caseData.victimInfo?.joinedAt ?? 'غير معروف'}\n` +
                `موجود في السيرفر: ${caseData.victimInfo?.isInServer ? 'نعم' : 'لا'}`
            )
            .addField(
                `${EMOJIS.CASE} بيانات مقدم البلاغ`,
                `المنشن: <@${caseData.reporterId}>\n` +
                `الايدي: \`${caseData.reporterId}\`\n` +
                `الاسم: ${caseData.reporterInfo?.tag ?? 'غير معروف'}\n` +
                `تاريخ انشاء الحساب: ${caseData.reporterInfo?.createdAt ?? 'غير معروف'}\n` +
                `تاريخ الانضمام: ${caseData.reporterInfo?.joinedAt ?? 'غير معروف'}\n` +
                `موجود في السيرفر: ${caseData.reporterInfo?.isInServer ? 'نعم' : 'لا'}`
            )
            .addField(`${EMOJIS.CASE} السلعة / الخدمة`, caseData.item, true)
            .addField(`${EMOJIS.CASE} القيمة`, caseData.amount, true)
            .addField(`${EMOJIS.CASE} تفاصيل القضية الكاملة`, caseData.story)
            .addField(`${EMOJIS.CASE} ملاحظات مقدم البلاغ`, caseData.extraNotes ? caseData.extraNotes : 'لا توجد')
            .addField(
                `${EMOJIS.EVIDENCE} الادلة المرفقة (${caseData.evidence?.length ?? 0})`,
                caseData.evidence?.length > 0
                    ? `سيتم ارسال الادلة بشكل منفصل ادناه`
                    : 'لا توجد ادلة مرفقة'
            )
            .setColor(CONFIG.JUDGE_COLOR)
            .setFooter({ text: `${EMOJIS.JUDGE} نظام المحاكم الرسمي - ${caseId}` })            .setTimestamp();

        if (caseData.scammerInfo?.avatar) detailEmbed.setThumbnail(caseData.scammerInfo.avatar);
        await dmChannel.send({ embeds: [detailEmbed] });

        if (caseData.evidence?.length > 0) {
            await dmChannel.send({ content: `${EMOJIS.EVIDENCE} الادلة المرفقة - القضية **${caseId}**:` });
            for (let i = 0; i < caseData.evidence.length; i++) {
                const evidenceEmbed = new MessageEmbed()
                    .setTitle(`${EMOJIS.EVIDENCE} دليل رقم ${i + 1} من ${caseData.evidence.length}`)
                    .setImage(caseData.evidence[i])
                    .setColor(CONFIG.EMBED_COLOR)
                    .setFooter({ text: `${EMOJIS.CASE} القضية ${caseId} - الدليل ${i + 1}` });
                await dmChannel.send({ embeds: [evidenceEmbed] });
            }
        }

    } catch {
        await interaction.followUp({
            content:   `${EMOJIS.ERROR} تعذر ارسال رسالة خاصة! تاكد من ان الرسائل الخاصة مفتوحة`,
            ephemeral: true
        });
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('issue_verdict_')) return;

    const caseId   = interaction.customId.replace('issue_verdict_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} ليس لديك صلاحية`,
            ephemeral: true
        });
    }

    if (String(caseData.judgeId) !== String(interaction.user.id)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} فقط القاضي المسؤول <@${caseData.judgeId}> يمكنه اصدار الحكم`,            ephemeral: true
        });
    }

    const verdictSelect = new MessageSelectMenu()
        .setCustomId(`verdict_select_${caseId}`)
        .setPlaceholder('اختر الحكم المناسب...')
        .addOptions([
            {
                label:       'براءة',
                value:       `innocent_${caseId}`,
                description: 'لم يثبت ارتكاب المتهم لجريمة النصب',
                emoji:       EMOJIS.SUCCESS
            },
            {
                label:       'مذنب - نصاب',
                value:       `guilty_${caseId}`,
                description: 'ثبت بالدليل القاطع ان المتهم نصاب',
                emoji:       EMOJIS.SCAMMER
            }
        ]);

    const verdictRow = new MessageActionRow().addComponents(verdictSelect);

    await interaction.reply({
        content:    `${EMOJIS.JUDGE} القاضي ${interaction.user.toString()} - اختر الحكم على القضية **${caseId}**:`,
        components: [verdictRow],
        ephemeral:  true
    });
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu()) return;
    if (!interaction.customId.startsWith('verdict_select_')) return;

    const caseId   = interaction.customId.replace('verdict_select_', '');
    const selected = interaction.values[0];
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} ليس لديك صلاحية`,            ephemeral: true
        });
    }

    if (String(caseData.judgeId) !== String(interaction.user.id)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} فقط القاضي المسؤول <@${caseData.judgeId}> يمكنه اصدار الحكم`,
            ephemeral: true
        });
    }

    const isGuilty        = selected.startsWith('guilty_');
    const judgeClosingInfo = await fetchMemberInfo(interaction.guild, interaction.user.id);

    caseData.status    = 'closed';
    caseData.verdict   = isGuilty ? 'guilty' : 'innocent';
    caseData.cleared   = false;
    caseData.closedAt  = Date.now();
    caseData.judgeInfo = judgeClosingInfo || { tag: 'غير معروف', id: interaction.user.id };
    activeCases.set(caseId, caseData);
    updateCaseInDB(caseId, {
        status:    'closed',
        verdict:   caseData.verdict,
        cleared:   false,
        closedAt:  caseData.closedAt,
        judgeInfo: caseData.judgeInfo
    });

    if (isGuilty) {
        updateJudgeStats(interaction.user.id, 'guilty', caseData);
    } else {
        updateJudgeStats(interaction.user.id, 'innocent', caseData);
    }

    await interaction.deferUpdate();

    if (isGuilty) {
        await issueGuiltyVerdict(interaction, caseId, caseData);
    } else {
        await issueInnocentVerdict(interaction, caseId, caseData);
    }
});

async function issueInnocentVerdict(interaction, caseId, caseData) {
    const caseOriginChannel = interaction.guild.channels.cache.get(caseData.channelId);

    const verdictEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.SUCCESS} صدر الحكم - براءة ${EMOJIS.JUDGE}`)
        .setDescription(
            `بعد اطلاع القاضي <@${caseData.judgeId}> على كافة اوراق القضية رقم **${caseId}**\n` +            `ومراجعة جميع الادلة والوقائع المقدمة بعين الاعتبار\n\n` +
            `لم يثبت في حق المتهم <@${caseData.scammerId}> اي جريمة مما نسب اليه\n\n` +
            `${EMOJIS.JUDGE} **وعليه فقد قرر القاضي الحكم بالبراءة التامة**\n\n` +
            `والله الموفق والمعين`
        )
        .addField(`${EMOJIS.CASE} رقم القضية`, caseId, true)
        .addField(`${EMOJIS.JUDGE} القاضي المصدر`, `<@${caseData.judgeId}>\nالايدي: \`${caseData.judgeId}\``, true)
        .addField(`${EMOJIS.TIME} تاريخ الحكم`, formatDate(), true)
        .addField(`${EMOJIS.SCAMMER} المتهم`, `<@${caseData.scammerId}>\nالايدي: \`${caseData.scammerId}\``, true)
        .addField(`${EMOJIS.VICTIM} المدعي`, `<@${caseData.victimId}>\nالايدي: \`${caseData.victimId}\``, true)
        .addField(`${EMOJIS.CASE} مقدم البلاغ`, `<@${caseData.reporterId}>\nالايدي: \`${caseData.reporterId}\``, true)
        .setColor(CONFIG.SUCCESS_COLOR)
        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
        .setFooter({ text: `${EMOJIS.JUDGE} نظام المحاكم الرسمي - ${caseId} - تم اغلاق القضية` })
        .setTimestamp();

    const caseInfoRow = buildCaseInfoSelectMenu(caseId, caseData);
    const appealRow   = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`appeal_verdict_${caseId}`)
            .setLabel('طعن في الحكم')
            .setEmoji(EMOJIS.APPEAL)
            .setStyle('SECONDARY')
    );

    if (caseOriginChannel) {
        await caseOriginChannel.send({ embeds: [verdictEmbed], components: [caseInfoRow, appealRow] });
    }

    await interaction.channel.send({ embeds: [verdictEmbed], components: [caseInfoRow] });
}

async function issueGuiltyVerdict(interaction, caseId, caseData) {
    const caseOriginChannel = interaction.guild.channels.cache.get(caseData.channelId);
    const verdictChannel    = interaction.guild.channels.cache.get(CONFIG.VERDICT_ROOM);

    const verdictEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.SCAMMER} صدر الحكم - مذنب بجريمة النصب ${EMOJIS.JUDGE}`)
        .setDescription(
            `بعد اطلاع القاضي <@${caseData.judgeId}> على كافة اوراق القضية رقم **${caseId}**\n` +
            `ومراجعة الادلة والوقائع المقدمة مراجعة دقيقة وافية\n\n` +
            `اقر القاضي واثبت بالدليل القاطع ان المتهم <@${caseData.scammerId}> قد ارتكب جريمة النصب والاحتيال\n\n` +
            `${EMOJIS.JUDGE} **وعليه فقد صدر الحكم القطعي بثبوت جريمة النصب**\n\n` +
            `وحسبنا الله ونعم الوكيل`
        )
        .addField(`${EMOJIS.CASE} رقم القضية`, caseId, true)
        .addField(`${EMOJIS.JUDGE} القاضي المصدر`, `<@${caseData.judgeId}>\nالايدي: \`${caseData.judgeId}\``, true)
        .addField(`${EMOJIS.TIME} تاريخ الحكم`, formatDate(), true)
        .addField(`${EMOJIS.SCAMMER} المتهم (النصاب)`, `<@${caseData.scammerId}>\nالايدي: \`${caseData.scammerId}\``, true)
        .addField(`${EMOJIS.VICTIM} المدعي (الضحية)`, `<@${caseData.victimId}>\nالايدي: \`${caseData.victimId}\``, true)        .addField(`${EMOJIS.CASE} مقدم البلاغ`, `<@${caseData.reporterId}>\nالايدي: \`${caseData.reporterId}\``, true)
        .addField(`${EMOJIS.CASE} جريمة النصب في`, caseData.item, true)
        .addField(`${EMOJIS.CASE} القيمة المنصوب بها`, caseData.amount, true)
        .setColor(CONFIG.DANGER_COLOR)
        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
        .setFooter({ text: `${EMOJIS.JUDGE} نظام المحاكم الرسمي - ${caseId} - تم اغلاق القضية` })
        .setTimestamp();

    if (caseData.scammerInfo?.avatar) verdictEmbed.setImage(caseData.evidence?.[0] ?? null);

    const caseInfoRow = buildCaseInfoSelectMenu(caseId, caseData, true);
    const appealRow   = new MessageActionRow().addComponents(
        new MessageButton()
            .setCustomId(`appeal_verdict_${caseId}`)
            .setLabel('طعن في الحكم')
            .setEmoji(EMOJIS.APPEAL)
            .setStyle('SECONDARY')
    );

    if (caseOriginChannel) {
        await caseOriginChannel.send({ embeds: [verdictEmbed], components: [caseInfoRow, appealRow] });
    }

    await interaction.channel.send({ embeds: [verdictEmbed], components: [caseInfoRow] });

    if (verdictChannel) {
        const publicGuiltyEmbed = new MessageEmbed()
            .setTitle(`${EMOJIS.WARNING} تحذير - نصاب مشهور رسميا ${EMOJIS.SCAMMER}`)
            .setDescription(
                `بعد اطلاع القاضي <@${caseData.judgeId}> على اوراق الدعوى المقدمة من\n` +
                `<@${caseData.victimId}> - وجميع الادلة المرفقة\n\n` +
                `اقر القاضي <@${caseData.judgeId}> بعد مراجعة اوراق الدعوى والادلة المقدمة\n\n` +
                `${EMOJIS.JUDGE} **بالحكم على** <@${caseData.scammerId}> **بالنصب القطعي**\n\n` +
                `وحسبنا الله ونعم الوكيل`
            )
            .addField(`${EMOJIS.CASE} رقم القضية`, caseId, true)
            .addField(`${EMOJIS.JUDGE} القاضي`, `<@${caseData.judgeId}>\nالايدي: \`${caseData.judgeId}\``, true)
            .addField(`${EMOJIS.TIME} تاريخ الحكم`, formatDate(), true)
            .addField(`${EMOJIS.SCAMMER} النصاب`, `<@${caseData.scammerId}>\nالايدي: \`${caseData.scammerId}\``, true)
            .addField(`${EMOJIS.VICTIM} الضحية`, `<@${caseData.victimId}>\nالايدي: \`${caseData.victimId}\``, true)
            .addField(`${EMOJIS.CASE} مقدم البلاغ`, `<@${caseData.reporterId}>\nالايدي: \`${caseData.reporterId}\``, true)
            .addField(`${EMOJIS.CASE} السلعة`, caseData.item, true)
            .addField(`${EMOJIS.CASE} المبلغ`, caseData.amount, true)
            .setColor(CONFIG.DANGER_COLOR)
            .setImage(CONFIG.SHAME_IMAGE)
            .setFooter({ text: `${EMOJIS.JUDGE} نظام المحاكم الرسمي - ${caseId}` })
            .setTimestamp();

        if (caseData.scammerInfo?.avatar) publicGuiltyEmbed.setThumbnail(caseData.scammerInfo.avatar);
        const verdictCaseRow = buildCaseInfoSelectMenu(caseId, caseData, true);
        await verdictChannel.send({
            content:    `@everyone`,
            embeds:     [publicGuiltyEmbed],
            components: [verdictCaseRow]
        });
    }
}

function buildCaseInfoSelectMenu(caseId, caseData, includeEvidence = false) {
    const options = [
        {
            label:       'بيانات المدعي',
            value:       `victim_info_${caseId}`,
            description: 'عرض كافة بيانات المدعي (الضحية)',
            emoji:       EMOJIS.VICTIM
        },
        {
            label:       'بيانات المتهم (النصاب)',
            value:       `scammer_info_${caseId}`,
            description: 'عرض كافة بيانات المتهم',
            emoji:       EMOJIS.SCAMMER
        },
        {
            label:       'بيانات مقدم البلاغ',
            value:       `reporter_info_${caseId}`,
            description: 'عرض بيانات من قدم البلاغ',
            emoji:       EMOJIS.CASE
        },
        {
            label:       'بيانات القاضي',
            value:       `judge_info_${caseId}`,
            description: 'عرض بيانات القاضي المسؤول',
            emoji:       EMOJIS.JUDGE
        },
        {
            label:       'تفاصيل القضية',
            value:       `full_case_${caseId}`,
            description: 'ارسال كافة تفاصيل القضية والادلة في الخاص',
            emoji:       EMOJIS.CASE
        }
    ];

    if (includeEvidence && caseData.evidence?.length > 0) {
        options.push({
            label:       `الادلة المرفقة (${caseData.evidence.length})`,
            value:       `evidence_list_${caseId}`,
            description: 'عرض قائمة الادلة المرفقة في القضية',
            emoji:       EMOJIS.EVIDENCE
        });    }

    if (caseData.verdict === 'guilty' && !caseData.cleared) {
        options.push({
            label:       'فك التشهير',
            value:       `clear_shame_${caseId}`,
            description: 'للقضاة فقط: الغاء حكم النصب عن هذا العضو',
            emoji:       EMOJIS.SHIELD
        });
    }

    return new MessageActionRow().addComponents(
        new MessageSelectMenu()
            .setCustomId(`case_info_${caseId}`)
            .setPlaceholder('بيانات القضية - اختر للعرض')
            .addOptions(options.slice(0, 25))
    );
}

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu()) return;
    if (!interaction.customId.startsWith('case_info_')) return;

    const caseId   = interaction.customId.replace('case_info_', '');
    const selected = interaction.values[0];
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    if (selected === `victim_info_${caseId}`) {
        const info  = caseData.victimInfo;
        const embed = new MessageEmbed()
            .setTitle(`${EMOJIS.VICTIM} بيانات المدعي (المنصوب عليه)`)
            .setDescription(
                `المنشن: <@${caseData.victimId}>\n` +
                `الايدي: \`${caseData.victimId}\`\n` +
                `اليوزر: ${info?.tag ?? 'غير معروف'}\n` +
                `تاريخ انشاء الحساب: ${info?.createdAt ?? 'غير معروف'}\n` +
                `تاريخ الانضمام للسيرفر: ${info?.joinedAt ?? 'غير معروف'}\n` +
                `الرولات: ${info?.roles ?? 'غير معروف'}\n` +
                `موجود في السيرفر: ${info?.isInServer ? 'نعم' : 'لا'}`
            )
            .setColor(CONFIG.SUCCESS_COLOR)
            .setThumbnail(info?.avatar ?? null)
            .setFooter({ text: `${EMOJIS.CASE} القضية ${caseId}` })            .setTimestamp();
        return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (selected === `scammer_info_${caseId}`) {
        const info  = caseData.scammerInfo;
        const embed = new MessageEmbed()
            .setTitle(`${EMOJIS.SCAMMER} بيانات المتهم (النصاب)`)
            .setDescription(
                `المنشن: <@${caseData.scammerId}>\n` +
                `الايدي: \`${caseData.scammerId}\`\n` +
                `اليوزر: ${info?.tag ?? 'غير معروف'}\n` +
                `تاريخ انشاء الحساب: ${info?.createdAt ?? 'غير معروف'}\n` +
                `تاريخ الانضمام للسيرفر: ${info?.joinedAt ?? 'غير معروف'}\n` +
                `الرولات: ${info?.roles ?? 'غير معروف'}\n` +
                `موجود في السيرفر: ${info?.isInServer ? 'نعم' : 'لا'}\n` +
                `${EMOJIS.CASE} عدد البلاغات ضده: ${getArrayFromDB('scammer_cases_' + caseData.scammerId).length}`
            )
            .setColor(CONFIG.DANGER_COLOR)
            .setThumbnail(info?.avatar ?? null)
            .setFooter({ text: `${EMOJIS.CASE} القضية ${caseId}` })
            .setTimestamp();
        return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (selected === `reporter_info_${caseId}`) {
        const info  = caseData.reporterInfo;
        const embed = new MessageEmbed()
            .setTitle(`${EMOJIS.CASE} بيانات مقدم البلاغ`)
            .setDescription(
                `المنشن: <@${caseData.reporterId}>\n` +
                `الايدي: \`${caseData.reporterId}\`\n` +
                `اليوزر: ${info?.tag ?? 'غير معروف'}\n` +
                `تاريخ انشاء الحساب: ${info?.createdAt ?? 'غير معروف'}\n` +
                `تاريخ الانضمام للسيرفر: ${info?.joinedAt ?? 'غير معروف'}\n` +
                `الرولات: ${info?.roles ?? 'غير معروف'}\n` +
                `موجود في السيرفر: ${info?.isInServer ? 'نعم' : 'لا'}`
            )
            .setColor(CONFIG.EMBED_COLOR)
            .setThumbnail(info?.avatar ?? null)
            .setFooter({ text: `${EMOJIS.CASE} القضية ${caseId}` })
            .setTimestamp();
        return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (selected === `judge_info_${caseId}`) {
        if (!caseData.judgeId) {
            return interaction.reply({
                content:   `${EMOJIS.WARNING} لم يتم تعيين قاض لهذه القضية بعد`,
                ephemeral: true            });
        }
        const judgeInfo = await fetchMemberInfo(interaction.guild, caseData.judgeId);
        const stats     = getJudgeStats(caseData.judgeId);

        const embed = new MessageEmbed()
            .setTitle(`${EMOJIS.JUDGE} بيانات القاضي`)
            .setDescription(
                `المنشن: <@${caseData.judgeId}>\n` +
                `الايدي: \`${caseData.judgeId}\`\n` +
                `اليوزر: ${judgeInfo?.tag ?? 'غير معروف'}\n` +
                `تاريخ انشاء الحساب: ${judgeInfo?.createdAt ?? 'غير معروف'}\n` +
                `تاريخ الانضمام للسيرفر: ${judgeInfo?.joinedAt ?? 'غير معروف'}\n\n` +
                `${EMOJIS.STATS} **السجل المهني:**\n` +
                `${EMOJIS.CASE} اجمالي القضايا: **${stats.totalCases}**\n` +
                `${EMOJIS.SCAMMER} احكام نصب: **${stats.guiltyCases}**\n` +
                `${EMOJIS.SUCCESS} احكام براءة: **${stats.innocentCases}**\n` +
                `${EMOJIS.TRANSFER} عمليات نقل: **${stats.transfers}**\n` +
                `${EMOJIS.REVIEW} طلبات اعادة نظر: **${stats.reviewRequests}**`
            )
            .setColor(CONFIG.JUDGE_COLOR)
            .setThumbnail(judgeInfo?.avatar ?? null)
            .setFooter({ text: `${EMOJIS.CASE} القضية ${caseId}` })
            .setTimestamp();
        return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (selected === `full_case_${caseId}`) {
        try {
            const dmChannel = await interaction.user.createDM();
            const embed = new MessageEmbed()
                .setTitle(`${EMOJIS.CASE} تفاصيل القضية - ${caseId}`)
                .addField(`${EMOJIS.CASE} رقم القضية`, caseId, true)
                .addField(`${EMOJIS.SCAMMER} المتهم`, `<@${caseData.scammerId}>\n\`${caseData.scammerId}\``, true)
                .addField(`${EMOJIS.VICTIM} المدعي`, `<@${caseData.victimId}>\n\`${caseData.victimId}\``, true)
                .addField(`${EMOJIS.CASE} مقدم البلاغ`, `<@${caseData.reporterId}>\n\`${caseData.reporterId}\``, true)
                .addField(`${EMOJIS.JUDGE} القاضي`, caseData.judgeId ? `<@${caseData.judgeId}>\n\`${caseData.judgeId}\`` : 'لم يعين بعد', true)
                .addField(`${EMOJIS.CASE} السلعة`, caseData.item, true)
                .addField(`${EMOJIS.CASE} القيمة`, caseData.amount, true)
                .addField(`${EMOJIS.CASE} القضية`, caseData.story)
                .addField(`${EMOJIS.CASE} ملاحظات مقدم البلاغ`, caseData.extraNotes ? caseData.extraNotes : 'لا توجد')
                .addField(
                    `${EMOJIS.JUDGE} الحكم`,
                    caseData.verdict === 'guilty'
                        ? 'مذنب - نصاب'
                        : caseData.verdict === 'innocent'
                        ? 'بريء'
                        : 'لم يصدر بعد',
                    true
                )                .addField(`${EMOJIS.TIME} تاريخ التقديم`, formatDate(new Date(caseData.createdAt)), true)
                .setColor(CONFIG.EMBED_COLOR)
                .setFooter({ text: `${EMOJIS.CASE} القضية ${caseId}` })
                .setTimestamp();
            await dmChannel.send({ embeds: [embed] });

            if (caseData.evidence?.length > 0) {
                await dmChannel.send({ content: `${EMOJIS.EVIDENCE} الادلة المرفقة:` });
                for (let i = 0; i < caseData.evidence.length; i++) {
                    const evEmbed = new MessageEmbed()
                        .setTitle(`${EMOJIS.EVIDENCE} دليل ${i + 1}`)
                        .setImage(caseData.evidence[i])
                        .setColor(CONFIG.EMBED_COLOR);
                    await dmChannel.send({ embeds: [evEmbed] });
                }
            }
            return interaction.reply({
                content:   `${EMOJIS.SUCCESS} تم ارسال تفاصيل القضية كاملة في الخاص`,
                ephemeral: true
            });
        } catch {
            return interaction.reply({
                content:   `${EMOJIS.ERROR} تعذر ارسال رسالة خاصة! تاكد من ان الخاص مفتوح`,
                ephemeral: true
            });
        }
    }

    if (selected === `evidence_list_${caseId}`) {
        if (!caseData.evidence || caseData.evidence.length === 0) {
            return interaction.reply({
                content:   `${EMOJIS.WARNING} لا توجد ادلة مرفقة في هذه القضية`,
                ephemeral: true
            });
        }
        const evidenceEmbed = new MessageEmbed()
            .setTitle(`${EMOJIS.EVIDENCE} الادلة المرفقة - القضية ${caseId}`)
            .setDescription(caseData.evidence.map((url, i) => `${i + 1}. [رابط الدليل](${url})`).join('\n'))
            .setColor(CONFIG.EMBED_COLOR)
            .setFooter({ text: `${EMOJIS.CASE} القضية ${caseId} - ${caseData.evidence.length} دليل` })
            .setTimestamp();
        return interaction.reply({ embeds: [evidenceEmbed], ephemeral: true });
    }

    if (selected === `clear_shame_${caseId}`) {
        const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
        if (!member?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
            return interaction.reply({
                content:   `${EMOJIS.ERROR} فقط القضاة يمكنهم فك التشهير عن عضو`,
                ephemeral: true            });
        }
        const confirmRow = new MessageActionRow().addComponents(
            new MessageButton()
                .setCustomId(`confirm_clear_${caseId}`)
                .setLabel('تأكيد فك التشهير')
                .setStyle('DANGER'),
            new MessageButton()
                .setCustomId(`cancel_clear_${caseId}`)
                .setLabel('الغاء')
                .setStyle('SECONDARY')
        );
        return interaction.reply({
            content:    `${EMOJIS.WARNING} **هل انت متأكد من الغاء حكم النصب عن** <@${caseData.scammerId}> **في القضية** **${caseId}**؟\n\n${EMOJIS.ERROR} **تحذير:** هذا الاجراء لا يمكن التراجع عنه وسيتم ازالة العضو من قائمة النصابين`,
            components: [confirmRow],
            ephemeral:  true
        });
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;

    if (interaction.customId.startsWith('confirm_clear_')) {
        const caseId   = interaction.customId.replace('confirm_clear_', '');
        const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

        if (!caseData) {
            return interaction.reply({
                content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
                ephemeral: true
            });

        }

        const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
        if (!member?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
            return interaction.reply({
                content:   `${EMOJIS.ERROR} فقط القضاة يمكنهم فك التشهير`,
                ephemeral: true
            });
        }

        const clearerInfo = await fetchMemberInfo(interaction.guild, interaction.user.id);

        caseData.cleared     = true;
        caseData.clearedBy   = interaction.user.id;
        caseData.clearedAt   = Date.now();
        caseData.clearerInfo = clearerInfo || { tag: 'غير معروف', id: interaction.user.id };
        activeCases.set(caseId, caseData);        updateCaseInDB(caseId, {
            cleared:     true,
            clearedBy:   interaction.user.id,
            clearedAt:   Date.now(),
            clearerInfo: clearerInfo || { tag: 'غير معروف', id: interaction.user.id }
        });

        const scammerCases = getArrayFromDB(`scammer_cases_${caseData.scammerId}`);
        const activeGuilty = scammerCases
            .map(id => getCaseFromDB(id))
            .filter(c => c && c.verdict === 'guilty' && !c.cleared).length;

        const clearEmbed = new MessageEmbed()
            .setTitle(`${EMOJIS.SUCCESS} تم فك التشهير بنجاح ${EMOJIS.SHIELD}`)
            .setDescription(
                `${EMOJIS.SUCCESS} تم الغاء حكم النصب عن المستخدم <@${caseData.scammerId}>\n` +
                `${EMOJIS.CASE} رقم القضية: **${caseId}**\n` +
                `${EMOJIS.JUDGE} القاضي الذي قام بالفك: <@${interaction.user.id}>\n` +
                `${EMOJIS.CASE} ايدي القاضي: \`${interaction.user.id}\`\n` +
                `${EMOJIS.TIME} الوقت: ${formatDate()}\n\n` +
                `${EMOJIS.STATS} عدد احكام النصب النشطة المتبقية: **${activeGuilty}**`
            )
            .setColor(CONFIG.SUCCESS_COLOR)
            .setFooter({ text: `${EMOJIS.JUDGE} نظام المحاكم الرسمي` })
            .setTimestamp();

        const verdictChannel = interaction.guild.channels.cache.get(CONFIG.VERDICT_ROOM);
        if (verdictChannel) {
            const undoEmbed = new MessageEmbed()
                .setTitle(`${EMOJIS.SHIELD} تنويه - تم مراجعة حكم سابق`)
                .setDescription(
                    `${EMOJIS.JUDGE} بعد المراجعة من قبل القاضي <@${interaction.user.id}>\n` +
                    `${EMOJIS.SUCCESS} تم الغاء التشهير عن المستخدم <@${caseData.scammerId}> في القضية **${caseId}**\n\n` +
                    `${EMOJIS.SHIELD} تم ازالة العضو من قائمة النصابين رسمياً`
                )
                .setColor(CONFIG.SUCCESS_COLOR)
                .setFooter({ text: `${EMOJIS.JUDGE} نظام المحاكم - ${caseId}` })
                .setTimestamp();
            await verdictChannel.send({ embeds: [undoEmbed] });
        }

        await interaction.update({
            content:    `${EMOJIS.SUCCESS} تم فك التشهير عن العضو بنجاح. تم تحديث السجلات`,
            components: []
        });
        return;
    }

    if (interaction.customId.startsWith('cancel_clear_')) {
        return interaction.update({            content:    `${EMOJIS.ERROR} تم الغاء العملية`,
            components: []
        });
    }

    if (!interaction.customId.startsWith('appeal_verdict_')) return;

    const caseId   = interaction.customId.replace('appeal_verdict_', '');
    const caseData = activeCases.get(caseId) || getCaseFromDB(caseId);

    if (!caseData) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لم يتم العثور على القضية`,
            ephemeral: true
        });
    }

    const uid = String(interaction.user.id);
    if (uid !== String(caseData.scammerId) && uid !== String(caseData.victimId)) {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} فقط اطراف القضية يمكنهم الطعن في الحكم`,
            ephemeral: true
        });
    }

    const cooldown = appealCooldowns.get(caseId);
    if (cooldown && Date.now() - cooldown < CONFIG.APPEAL_TIME) {
        const remaining = Math.ceil((CONFIG.APPEAL_TIME - (Date.now() - cooldown)) / 3600000);
        return interaction.reply({
            content:   `${EMOJIS.TIME} تم تقديم طعن مسبقا. يمكنك المحاولة مرة اخرى بعد **${remaining}** ساعة`,
            ephemeral: true
        });
    }

    if (caseData.status !== 'closed') {
        return interaction.reply({
            content:   `${EMOJIS.ERROR} لا يمكن الطعن في قضية لم يصدر فيها حكم بعد`,
            ephemeral: true
        });
    }

    appealCooldowns.set(caseId, Date.now());

    const appealerInfo = await fetchMemberInfo(interaction.guild, interaction.user.id);

    if (!caseData.appeals) caseData.appeals = [];
    caseData.appeals.push({
        appealerId:   interaction.user.id,
        appealerTag:  appealerInfo?.tag || 'غير معروف',
        appealerInfo: appealerInfo || { tag: 'غير معروف', id: interaction.user.id },        timestamp:    Date.now(),
        verdict:      caseData.verdict
    });
    activeCases.set(caseId, caseData);
    updateCaseInDB(caseId, { appeals: caseData.appeals });

    const appealEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.APPEAL} طعن في الحكم - طلب اعادة النظر`)
        .setDescription(
            `${EMOJIS.CASE} رقم القضية: **${caseId}**\n` +
            `${EMOJIS.VICTIM} مقدم الطعن: <@${interaction.user.id}>\n` +
            `${EMOJIS.CASE} ايدي مقدم الطعن: \`${interaction.user.id}\`\n` +
            `${EMOJIS.TIME} تاريخ الطعن: ${formatDate()}\n` +
            `${EMOJIS.JUDGE} الحكم الاصلي: ${caseData.verdict === 'guilty' ? 'مذنب' : 'بريء'}\n\n` +
            `${EMOJIS.PENDING} سيتم مراجعة الطعن من قبل الادارة العليا`
        )
        .setColor(CONFIG.WARNING_COLOR)
        .setFooter({ text: `${EMOJIS.APPEAL} نظام الاستئناف - ${caseId}` })
        .setTimestamp();

    await interaction.reply({ embeds: [appealEmbed] });

    const judgesChannel = interaction.guild.channels.cache.get(CONFIG.SCAMMERS_ROOM);
    if (judgesChannel) {
        await judgesChannel.send({
            content: `<@&${CONFIG.JUDGE_ROLE}> ${EMOJIS.APPEAL} طعن جديد في القضية **${caseId}**`,
            embeds:  [appealEmbed]
        });
    }
});

client.on('messageCreate', async message => {
    if (message.author.bot) return;

    const prefix = '$';
    if (!message.content.startsWith(`${prefix}فحص`)) return;

    const mentioned = message.mentions.users.first();
    const idMatch   = message.content.match(/\d{17,20}/);
    const targetId  = mentioned?.id ?? idMatch?.[0];

    if (!targetId) {
        return message.reply(`${EMOJIS.ERROR} صيغة غير صحيحة! الاستخدام: \`$فحص @المستخدم\` او \`$فحص [ID]\``);
    }

    const targetInfo = await fetchMemberInfo(message.guild, targetId);
    const caseIds = getArrayFromDB(`scammer_cases_${targetId}`);

    const allCases = caseIds
        .map(id => getCaseFromDB(id))        .filter(Boolean);

    const guiltyCount   = allCases.filter(c => c.verdict === 'guilty' && !c.cleared).length;
    const innocentCount = allCases.filter(c => c.verdict === 'innocent').length;
    const pendingCount  = allCases.filter(c => c.status !== 'closed').length;
    const clearedCount  = allCases.filter(c => c.cleared === true).length;

    const statusText =
        guiltyCount > 0
            ? `${EMOJIS.SCAMMER} نصاب مشهور (${guiltyCount} حكم نشط)`
            : pendingCount > 0
            ? `${EMOJIS.PENDING} قيد التحقيق (${pendingCount} قضية)`
            : clearedCount > 0 && guiltyCount === 0
            ? `${EMOJIS.SHIELD} تم فك التشهير عنه (سابقاً: ${clearedCount} حكم)`
            : innocentCount > 0
            ? `${EMOJIS.SUCCESS} بريء (${innocentCount} قضية)`
            : allCases.length > 0
            ? `${EMOJIS.CASE} له سجل قضايا (${allCases.length} قضية)`
            : `${EMOJIS.SUCCESS} نظيف - لا توجد قضايا`;

    const checkEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.REVIEW} نتيجة الفحص - ${targetInfo?.tag ?? targetId}`)
        .setDescription(
            `${EMOJIS.VICTIM} المستخدم: <@${targetId}>\n` +
            `الايدي: \`${targetId}\`\n` +
            `${EMOJIS.CASE} الاسم: ${targetInfo?.tag ?? 'غير معروف'}\n` +
            `${EMOJIS.STATS} الحالة: ${statusText}`
        )
        .addFields([
            { name: `${EMOJIS.CASE} اجمالي القضايا`,    value: `${allCases.length}`, inline: true },
            { name: `${EMOJIS.SCAMMER} احكام نصب نشطة`, value: `${guiltyCount}`,     inline: true },
            { name: `${EMOJIS.SUCCESS} احكام براءة`,     value: `${innocentCount}`,   inline: true },
            { name: `${EMOJIS.PENDING} قيد الانتظار`,    value: `${pendingCount}`,    inline: true },
            { name: `${EMOJIS.SHIELD} احكام ملغاة`,      value: `${clearedCount}`,    inline: true }
        ])
        .setColor(
            guiltyCount   > 0 ? CONFIG.DANGER_COLOR   :
            pendingCount  > 0 ? CONFIG.WARNING_COLOR  :
            clearedCount  > 0 ? CONFIG.GOLD_COLOR     :
            innocentCount > 0 ? CONFIG.SUCCESS_COLOR  : CONFIG.EMBED_COLOR
        )
        .setThumbnail(targetInfo?.avatar ?? null)
        .setFooter({ text: `${EMOJIS.REVIEW} نظام الفحص الرسمي` })
        .setTimestamp();

    if (allCases.length > 0) {
        const recentCases = allCases
            .slice(-5)
            .map(c => {
                const v =                    c.verdict === 'guilty'
                        ? (c.cleared ? `${EMOJIS.SHIELD} نصب ملغى` : `${EMOJIS.SCAMMER} نصب`)
                        : c.verdict === 'innocent'
                        ? `${EMOJIS.SUCCESS} بريء`
                        : `${EMOJIS.PENDING} معلق`;
                return `${c.caseId} - ${v} - ${formatDate(new Date(c.createdAt))}`;
            })
            .join('\n');
        checkEmbed.addFields([{ name: `${EMOJIS.CASE} آخر 5 قضايا`, value: recentCases || 'لا توجد' }]);
    }

    await message.reply({ embeds: [checkEmbed] });
});

client.on('messageCreate', async message => {
    if (message.author.bot) return;
    const prefix = '$';

    if (!message.content.startsWith(`${prefix}قضاياي`) && !message.content.startsWith(`${prefix}سجل`)) return;

    if (message.content.startsWith(`${prefix}سجل`)) {
        const member = await message.guild.members.fetch(message.author.id).catch(() => null);
        if (!isAdminOrStaff(member)) {
            return message.reply(`${EMOJIS.ERROR} امر السجل مخصص للادمنز والستاف فقط`);
        }
    }

    const allCaseIds = getArrayFromDB('all_cases');

    const userCases = allCaseIds
        .map(id => getCaseFromDB(id))
        .filter(c =>
            c &&
            (String(c.reporterId) === String(message.author.id) ||
             String(c.victimId)   === String(message.author.id) ||
             String(c.scammerId)  === String(message.author.id))
        );

    if (userCases.length === 0) {
        return message.reply(`${EMOJIS.WARNING} لا توجد قضايا مسجلة باسمك`);
    }

    const caseList = userCases
        .slice(-10)
        .map((c, i) => {
            const role =
                String(c.victimId)   === String(message.author.id) ? `${EMOJIS.VICTIM} مدعي`  :
                String(c.scammerId)  === String(message.author.id) ? `${EMOJIS.SCAMMER} متهم` :
                String(c.reporterId) === String(message.author.id) ? `${EMOJIS.CASE} مُبلِّغ`  : `${EMOJIS.CASE} مرتبط`;
            const verdict =                c.verdict === 'guilty'
                    ? (c.cleared ? `${EMOJIS.SHIELD} نصب ملغى` : `${EMOJIS.SCAMMER} نصب`)
                    : c.verdict === 'innocent'
                    ? `${EMOJIS.SUCCESS} بريء`
                    : `${EMOJIS.PENDING} معلق`;
            return `${i + 1}. ${c.caseId} - ${role} - ${verdict} - ${formatDate(new Date(c.createdAt))}`;
        })
        .join('\n');

    const histEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.ARCHIVE} سجل قضاياك`)
        .setDescription(caseList || 'لا توجد قضايا')
        .setColor(CONFIG.EMBED_COLOR)
        .setFooter({ text: `${EMOJIS.STATS} اجمالي القضايا: ${userCases.length}` })
        .setTimestamp();

    await message.reply({ embeds: [histEmbed] });
});

client.on('messageCreate', async message => {
    if (message.author.bot) return;
    const prefix = '$';

    if (!message.content.startsWith(`${prefix}احصائيات_قاضي`)) return;

    const member = await message.guild.members.fetch(message.author.id).catch(() => null);
    if (!member?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
        return message.reply(`${EMOJIS.ERROR} هذا الامر مخصص للقضاة فقط`);
    }

    const mentioned = message.mentions.users.first();
    const targetId  = mentioned?.id ?? message.author.id;

    const targetMember = await message.guild.members.fetch(targetId).catch(() => null);
    if (!targetMember?.roles.cache.has(CONFIG.JUDGE_ROLE)) {
        return message.reply(`${EMOJIS.ERROR} المستخدم المحدد ليس قاضياً`);
    }

    const stats      = getJudgeStats(targetId);
    const targetInfo = await fetchMemberInfo(message.guild, targetId);

    const statsEmbed = new MessageEmbed()
        .setTitle(`${EMOJIS.STATS} السجل المهني للقاضي - ${targetInfo?.tag ?? targetId}`)
        .setDescription(
            `${EMOJIS.JUDGE} القاضي: <@${targetId}>\n` +
            `الايدي: \`${targetId}\`\n` +
            `${EMOJIS.TIME} منذ: ${formatDate(new Date(stats.joinedAt))}`
        )
        .addFields([
            { name: `${EMOJIS.CASE} اجمالي القضايا`,    value: `${stats.totalCases}`,     inline: true },            { name: `${EMOJIS.SCAMMER} احكام نصب`,       value: `${stats.guiltyCases}`,    inline: true },
            { name: `${EMOJIS.SUCCESS} احكام براءة`,     value: `${stats.innocentCases}`,  inline: true },
            { name: `${EMOJIS.TRANSFER} عمليات نقل`,     value: `${stats.transfers}`,      inline: true },
            { name: `${EMOJIS.REVIEW} طلبات اعادة نظر`, value: `${stats.reviewRequests}`, inline: true },
            {
                name:   `${EMOJIS.STATS} معدل الحكم`,
                value:  stats.totalCases > 0
                    ? `${((stats.guiltyCases / stats.totalCases) * 100).toFixed(1)}% نصب`
                    : 'لا يوجد',
                inline: true
            }
        ])
        .setColor(CONFIG.JUDGE_COLOR)
        .setThumbnail(targetInfo?.avatar ?? null)
        .setFooter({ text: `${EMOJIS.JUDGE} نظام احصائيات القضاة` })
        .setTimestamp();

    await message.reply({ embeds: [statsEmbed] });
});

function scheduleAutoArchive(caseId, guild) {
    const timer = setTimeout(async () => {
        const caseData = getCaseFromDB(caseId);
        if (!caseData || caseData.status === 'archived') return;

        updateCaseInDB(caseId, { status: 'archived', archivedAt: Date.now() });
        activeCases.delete(caseId);

        const archiveChannel = guild.channels.cache.get(CONFIG.CASE_ARCHIVE);
        if (!archiveChannel) return;

        const archiveEmbed = new MessageEmbed()
            .setTitle('تمت ارشفة القضية تلقائيا')
            .setDescription(
                `رقم القضية: ${caseId}\n` +
                `ايدي النصاب: \`${caseData.scammerId ?? 'غير محدد'}\`\n` +
                `ايدي المدعي: \`${caseData.victimId ?? 'غير محدد'}\`\n` +
                `ايدي مقدم البلاغ: \`${caseData.reporterId ?? 'غير محدد'}\`\n` +
                `ايدي القاضي: \`${caseData.judgeId ?? 'لم يعين'}\`\n` +
                `الحكم النهائي: ${
                    caseData.verdict === 'guilty'
                        ? (caseData.cleared ? 'نصب (ملغى)' : 'نصاب')
                        : caseData.verdict === 'innocent'
                        ? 'بريء'
                        : 'لم يصدر حكم'
                }\n` +
                `تاريخ التقديم: ${formatDate(new Date(caseData.createdAt))}\n` +
                `تاريخ الارشفة: ${formatDate(new Date())}\n\n` +
                `تم ارشفة هذه القضية تلقائيا بعد 7 ايام من تقديمها`
            )            .setColor(CONFIG.EMBED_COLOR)
            .setFooter({ text: `نظام الارشفة التلقائي - ${caseId}` })
            .setTimestamp();

        await archiveChannel.send({ embeds: [archiveEmbed] });
        judgeTimers.delete(caseId);
    }, CONFIG.AUTO_ARCHIVE);

    judgeTimers.set(caseId, timer);
}