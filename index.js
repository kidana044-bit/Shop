// تحميل المكتبات والملفات الضرورية
const { readdirSync, statSync, fs } = require('fs');
require('dotenv').config();
const Discord = require('discord.js');
const client = new Discord.Client({
intents: 0x31feff,
partials: ['CHANNEL', 'GUILD_MEMBER', 'USER'],
allowedMentions: {
parse: ['roles', 'users', 'everyone'],
repliedUser: true,
},
});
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
TextInputComponent,
} = require('discord.js');
const chalk = require('chalk');
const { CommandCooldown, msToMinutes } = require('discord-command-cooldown');
const ms = require('ms');
const paypal = require('paypal-rest-sdk');
const { Database, MongoDriver, JSONDriver } = require('st.db');

// تهيئة قواعد البيانات
const options = { driver: new JSONDriver('./database/database.json') };
const options2 = { driver: new JSONDriver('./database/Tickets.json') };
const options3 = { driver: new JSONDriver('./database/TicketCount.json') };
const options4 = { driver: new JSONDriver('./database/Points.json') };
const options5 = { driver: new JSONDriver('./database/ClosedTicket.json') };
const db = new Database(options);
const dbTickets = new Database(options2);
const TC = new Database(options3);
const dbpoint = new Database(options4);
const dbCloseTicket = new Database(options5);

// تحميل الإعدادات
const settings = require('./config/settings.js');
const roleTiers = require('./config/Roles').Roles;
const app = require('./function/Express.js')(settings.port, chalk);
require('./dashboard')(app, client, settings); // لوحة التحكم المدمجة: /dashboard
const prefix = settings.prefix;
require('./function/emojiGlobalPatch')(client, settings); // استخدام إيموجيات تطبيق البوت

// تصدير الملفات والمتغيرات
module.exports = {
app,
client,
db,
prefix,
dbpoint,
dbCloseTicket,
dbTickets,
TC,
settings,
};

// تحميل الوظائف الإضافية
require('./function/function/ready.js')(client, chalk);
const initializeCommands = require('./function/commands.js');
initializeCommands();
const { loadActiveServerConfig } = require('./function/serverSetupConfig');

function setupSettingOption() {
return {
type: 3,
name: 'setting',
description: 'اختر الإعداد الذي تريد تغييره',
required: true,
autocomplete: true,
};
}

function setupResourceOption(name, description, type, channelTypes) {
return {
type,
name,
description,
required: true,
...(channelTypes ? { channelTypes } : {}),
};
}

// تهيئة المسارات
app.set('views', './views');
app.set('view engine', 'ejs'); 
// معالجة الأخطاء
const logAndReturn = (error) => console.log(error);
process.on('unhandledRejection', logAndReturn);
process.on('uncaughtException', logAndReturn);
process.on('multipleResolves', logAndReturn);
process.on('uncaughtExceptionMonitor', logAndReturn);

// تسجيل الدخول للبوت
client.login(process.env.DISCORD_TOKEN);

// إعداد أوامر Slash عند تشغيل البوت
client.on('ready', async () => {
await loadActiveServerConfig(client);
await client.application.commands.set([
{
name: 'تحذير البائع',
type: 'MESSAGE',
},
{
name: 'remove',
description: 'To remove a scammer from scammers list',
options: [
{
name: 'user',
description: 'Id of the scammer',
type: 3,
required: true,
},
],
},
{
name: 'check',
description: 'To check if a member is a scammer',
options: [
{
name: 'user',
description: 'Id of the member',
type: 3,
required: true,
},
],
},
{
name: 'setup',
description: 'اختيار فئة غرف البيع وثلاث غرف احتياط وإرسال الخط',
options: [{
name: 'sales_category',
description: 'فئة غرف البيع',
type: 7,
required: true,
channel_types: [4],
}, {
name: 'backup1',
description: 'غرفة البيع الاحتياطية الأولى',
type: 7,
required: true,
channel_types: [0, 5],
}, {
name: 'backup2',
description: 'غرفة البيع الاحتياطية الثانية',
type: 7,
required: true,
channel_types: [0, 5],
}, {
name: 'backup3',
description: 'غرفة البيع الاحتياطية الثالثة',
type: 7,
required: true,
channel_types: [0, 5],
}, {
name: 'status_room',
description: 'الغرفة التي تظهر فيها حالة تجديد الرومات',
type: 7,
required: false,
channel_types: [0, 5],
}, {
name: 'server_name',
description: 'اسم السيرفر الجديد (اختياري)',
type: 3,
required: false,
}],
},
{
name: 'emojy-uplod',
description: 'مزامنة إيموجيات البوت مع التطبيق دون استهلاك خانات السيرفر',
},
{
name: 'edit-line',
description: 'رفع صورة جديدة لخط غرف البيع وحفظها',
options: [{
name: 'image',
description: 'ارفع صورة الخط الجديدة',
type: 11,
required: true,
}],
},
{
name: 'close-open',
description: 'قفل أو فتح غرف البيع المحددة',
options: [{
name: 'role',
description: 'اختر فتح أو قفل',
type: 3,
required: true,
choices: [
{ name: 'فتح', value: 'open' },
{ name: 'قفل', value: 'close' },
],
}],
},
{
name: 'role',
description: 'إعداد رتب المتجر لهذا السيرفر',
options: [{
type: 1,
name: 'setup',
description: 'ربط كل سعر برتبته الجديدة',
options: roleTiers.map(tier => ({
name: `role_${tier.price}`,
description: `منشن الرتبة أو أدخل ID — السعر ${Number(tier.price).toLocaleString()}`,
type: 3,
required: true,
})),
}],
},
{
name: 'setup-all',
description: 'إعداد معرفات القنوات والرتب لهذا السيرفر',
options: [
{
type: 1,
name: 'list',
description: 'عرض كل المعرفات القابلة للتغيير',
},
{
type: 1,
name: 'set',
description: 'إدخال معرفات القنوات والرتب',
},
{
type: 1,
name: 'set-channel',
description: 'اختيار قناة واحدة من قائمة السيرفر',
options: [
setupSettingOption(),
setupResourceOption('value', 'اختر القناة', 7, [0, 5]),
],
},
{
type: 1,
name: 'set-category',
description: 'اختيار تصنيف من قائمة السيرفر',
options: [
setupSettingOption(),
setupResourceOption('value', 'اختر التصنيف', 7, [4]),
],
},
{
type: 1,
name: 'set-role',
description: 'اختيار رتبة من قائمة السيرفر',
options: [
setupSettingOption(),
setupResourceOption('value', 'اختر الرتبة', 8),
],
},
{
type: 1,
name: 'set-user',
description: 'اختيار حساب من أعضاء السيرفر',
options: [
setupSettingOption(),
setupResourceOption('value', 'اختر العضو أو بوت التحويلات', 6),
],
},
{
type: 1,
name: 'set-channel-list',
description: 'تعيين قائمة قنوات باستخدام منشنات القنوات',
options: [
setupSettingOption(),
setupResourceOption('values', 'منشنات القنوات مفصولة بفواصل', 3),
],
},
{
type: 1,
name: 'set-category-list',
description: 'تعيين قائمة تصنيفات باستخدام منشنات القنوات',
options: [
setupSettingOption(),
setupResourceOption('values', 'منشنات التصنيفات مفصولة بفواصل', 3),
],
},
{
type: 1,
name: 'set-role-list',
description: 'تعيين قائمة رتب باستخدام منشنات الرتب',
options: [
setupSettingOption(),
setupResourceOption('values', 'منشنات الرتب مفصولة بفواصل', 3),
],
},
],
},
{
name: 'ticket-setup',
description: 'اختيار تصنيفات التذاكر والرتب من قوائم السيرفر',
options: [
{
type: 1,
name: 'support',
description: 'إعداد تذاكر الدعم الفني',
options: [
{
type: 7,
name: 'category',
description: 'اختر تصنيف تذاكر الدعم الفني',
required: true,
channelTypes: [4],
},
{
type: 8,
name: 'staff',
description: 'اختر رتبة فريق الدعم',
required: true,
},
],
},
{
type: 1,
name: 'judge',
description: 'إعداد تذاكر طلب القاضي',
options: [
{
type: 7,
name: 'category',
description: 'اختر تصنيف تذاكر القضاة',
required: true,
channelTypes: [4],
},
{
type: 8,
name: 'staff',
description: 'اختر رتبة القضاة',
required: true,
},
],
},
{
type: 1,
name: 'private-room',
description: 'تغيير تصنيف الرومات الخاصة',
options: [{
type: 7,
name: 'category',
description: 'اختر تصنيف الرومات الخاصة',
required: true,
channelTypes: [4],
}],
},
],
},
]);
}); 