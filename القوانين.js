const { MessageActionRow, MessageSelectMenu, MessageEmbed, Permissions } = require('discord.js');
const { client, settings } = require('../../index');
const isGuildOwner = require('../../function/isGuildOwner');
const { remapEmbedEmojis, resolveGuildEmojiOption } = require('../../function/emojiManager');

client.on('messageCreate', async message => {
    if (message.author.bot || !message.guild) return;

    if (message.content === `${settings.prefix}setup-rules`) {
        if (!await isGuildOwner(message.guild, message.author.id)) {
            return message.reply('إعداد لوحة القوانين متاح لمالك السيرفر فقط.');
        }

        message.delete().catch(() => {});

        const rulesEmbed = new MessageEmbed()
            .setTitle(`• Dexter Rules`)
            .setDescription(`**** 
<:emoji_76:1503402291007459418>   لرؤية قوانين السيرفر اختار قوانين السيرفر

<:emoji_33:1503404310355247295>  <:emoji_33:1503404310355247295>  <:emoji_33:1503404310355247295>  <:emoji_33:1503404310355247295> 

<:emoji_76:1503402291007459418>  لرؤية قوانين البائعين اختار قوانين البائعين

<:emoji_33:1503404310355247295>  <:emoji_33:1503404310355247295>  <:emoji_33:1503404310355247295>  <:emoji_33:1503404310355247295> 

<:emoji_76:1503402291007459418>  لرؤية قوانين الاداره اختار قوانين الاداره
**`)
            .setColor('#2F3136')
            .setImage('https://i.postimg.cc/qqfkY7fc/New-Project-58.png')
            .setFooter({ text: 'Dexter Management', iconURL: message.guild.iconURL() });

        const rulesRow = new MessageActionRow().addComponents(
            new MessageSelectMenu()
                .setCustomId('rules_select_menu')
                .addOptions([
                    {
                        label: 'القوانين العامة',
                        value: 'general_rules',
                        emoji: resolveGuildEmojiOption(message.guild, 'emoji_10')
                    },
                    {
                        label: 'قوانين البائعين',
                        value: 'seller_rules',
                        emoji: resolveGuildEmojiOption(message.guild, 'emoji_10')
                    },
                    {
                        label: 'قوانين الإدارة',
                        value: 'staff_rules',
                        emoji: resolveGuildEmojiOption(message.guild, 'emoji_10')
                    }
                ])
        );

        return message.channel.send({ embeds: [remapEmbedEmojis(message.guild, rulesEmbed)], components: [rulesRow] });
    }

    if (message.content === `${settings.prefix}setup-info`) {
        if (!await isGuildOwner(message.guild, message.author.id)) {
            return message.reply('إعداد لوحة المعلومات متاح لمالك السيرفر فقط.');
        }

        message.delete().catch(() => {});

        const infoEmbed = new MessageEmbed()
            .setTitle(`• Dexter Info`)
            .setDescription(`** <:hashtag_1364617097572782080:1507524294677102804> روية المعلومات حول
<:emoji_88:1503402332027752670> الرتب العادية <:emoji_76:1503402291007459418> 
<:emoji_59:1503404414965121124> الرتب المميزة <:emoji_76:1503402291007459418> 
<:hashtag_1364617097572782080:1507524294677102804> الرومات الخاصة <:emoji_76:1503402291007459418> 
<:emoji_88:1503402332027752670> المنشورات المميزة <:emoji_76:1503402291007459418> 
<:hashtag_1364617097572782080:1507524294677102804> الإعلانات <:emoji_76:1503402291007459418> 
<:emoji_88:1503402332027752670> الإضافات <:emoji_76:1503402291007459418> 
للمعلومات للاسعار اضغط تحت . <:emoji_61:1503402384943087786>**`)
            .setColor('#D4AF37')
            .setImage('https://i.postimg.cc/sfSfW5Sh/New-Project-56.png')
            .setFooter({ text: 'Dexter Information', iconURL: message.guild.iconURL() });

        const infoRow = new MessageActionRow().addComponents(
            new MessageSelectMenu()
                .setCustomId('info_select_menu')
                .addOptions([
                    {
                        label: 'معلومات الرتب',
                        value: 'roles_info',
                        emoji: resolveGuildEmojiOption(message.guild, 'emoji_10')
                    },
                    {
                        label: 'الرتب المميزة',
                        value: 'premium_roles_info',
                        emoji: resolveGuildEmojiOption(message.guild, 'emoji_10')
                    },
                    {
                        label: 'الإعلانات والرومات الخاصة',
                        value: 'ads_info',
                        emoji: resolveGuildEmojiOption(message.guild, 'emoji_10')
                    }
                ])
        );

        return message.channel.send({ embeds: [remapEmbedEmojis(message.guild, infoEmbed)], components: [infoRow] });
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isSelectMenu()) return;

    if (interaction.customId === 'rules_select_menu') {
        const choice = interaction.values[0];

        if (choice === 'general_rules') {
            const generalEmbed = new MessageEmbed()
                .setTitle(`📌 | القوانين العامة لسيرفر دكستر`)
                .setColor('#3BA55C')
                .setDescription(`
<:appel_1361277253299736799:1507520702939398336> Server Rules • قوانين السيرفر
1- احترام الجميع .
2 - ممنوع طلب الرتب ، الرتب تمنح ولا تطلب .
3- يمنع الحديث بمواضيع السياسة والدينية .
4- ممنوع التكرار او السبام.
5 - التقيد بقوانين ديسكورد .
"https://discord.com/new/terms"

\`مخالفة هذه القوانين قد تؤدي إلى التحذير، الميوت، أو الباند حسب تقدير الإدارة.\`
                `);
            return interaction.reply({ embeds: [remapEmbedEmojis(interaction.guild, generalEmbed)], ephemeral: true });
        }

        if (choice === 'seller_rules') {
            const sellerEmbed = new MessageEmbed()
                .setTitle(`المخالفات`)
                .setColor('#16804a')
                .setDescription(`
**<:emoji_10:1503404255006949486>   | قوانين البائعين والتُجار **

** <:emoji_88:1503402332027752670>  المخالفات و شروط الاسياسية **

• ** <:emoji_76:1503402291007459418>  الكلمات التي يجب تشفيرها :  [ طرق ، کریدت ، نیترو ، بوستات ، دیسکورد ، کاش ، فلوس ، مصري ، مطلوب ، بروجكت ، بروجكتات ، سيرفرات ، حسابات ، عروض ،  متوفر ، بيع ، شراء ، ضمان ، رخيص ، تسليم ، فوري ، دفع ، ستور ، ألعاب ، نقاط ، تفعیل ، كود ، متجر ، خصم ، هدية ، بوت ، تواصل ، دعم ، رصيد ، فيزا ، بنك ، تحويل ، مضمون ، ثقة ، دائم ، اشتراك ، برو ، بلس ، خاص ، عام ، سريع ، قوي ، حصري ، جدید ، سعر ، مميز ، تيك ، انستا ، برامج ، خدمات ، طلب ، شحن ، بينس ، باي ، بال ، فودافون ، اتصالات ، اورنج ، وي ، تيكتوك ، متابعين ، لايكات ، مشاهدات ، تفاعل ، حقيقي ، عربي ، اجنبي ، تزويد ، نصب ، هاك ، سحب ، تخمين ، ثغرة ، داتا ، ملفات ، سورس ، برمجة ، تطوير ، مصمم ، لوجو ، بنر ، هوية ، فوتو ، شوب ، مونتاج ، فيديو ، اعلان ، ترويج ، ممول ، وهمي ، ارقام ، تليجرام ، جروبات ، قنوات ، تمويل ، جواهر ، شدات ، بجي ، فري فایر ، کلاش رویال ، كونكر ، مباريات ، بث ، مباشر ، نت ، مجاني ، بروكسي ، سرية،  امان ، تطبيقات ، موقع ، استضافة ، دومين ، استلام ، شغال ، كفاءة ، خبرة ، سنة ، شهر ، اسبوع ، يوم ، ساعة ، لحظي ، تلقائي ، تجهيز ، تعديل ، تصميم ، اصلي ، تقلید ، مستعمل ، نظيف ، توصيل ، بلد ، دولة ، عالمي ، محلي ، بنكي ، الكتروني ، رقمي ، عملة ، دولار ، جنيه ، ريال ، دينار ، يورو ، بيتكوين ، تعدين ، محفظة ، تداول ، استثمار ، ربح ، خسارة ، كوبون ، كاش ، باك ، توفير ، جملة ، قطاعي ، كمية ، محدودة ، فرصة ، الحق ، قبل ، نفاذ ، الكمية ، مجان ، تخفيض ، مسابقة ، فوز ، جائزة ، حظ ، موزع ، وكيل ، رسمي ، قناة ، جروب ، سيرفر ، رتبة ، ادارة ،  اوامر ، لوحة ، تحكم مفتوح ، مغلق ]
> - مخالفه تحذير

 <:emoji_88:1503402332027752670> - ممنوع تمنشن ايفري everyone
 - المخالفه : سحب رتبة البائع - ملاحظه : يسمح للمنشن رتبة الـ VIP في كل الرومات للمصرح لهم

<:emoji_88:1503402332027752670> > - يمنع نشر سيرفرات أخرى ( مثل عرض سلعة و طلب الدخول لـسيرفر أخر وفتح تكت للشرائها ) 
 ( مسموح فقط اذا كان اعضاء حقيقين او توكنات فقط .!
- المخالفه : سحب الرتبة فورآ 

<:emoji_88:1503402332027752670> - يمنع رفض قبول وسيط سيرفر
 - لـكثرة النصب
- سحب رتبة

 <:emoji_88:1503402332027752670> - يمنع تنشر نفس المنشور قبل مرور 2 ساعتين
- المخالفه : تحذير

 <:emoji_88:1503402332027752670> يمنع الاستهبال برومات البيع
- المخالفه : سحب رتبة

<:emoji_88:1503402332027752670> - يمنع عدم ذكر السلعة بوضوح في المنشور
- المخالفه : تحذير

<:emoji_88:1503402332027752670> - الالتزام بالرومات المخصصة ( مثلآ : يمنع نشر خدمات برمجية في روم التصاميم )
 - المخالفه : تحذير

<:emoji_88:1503402332027752670> - يمنع اسلوب الاستدراج : ( مثلٱ اول واحد يجي خاصي له كردت مقابل خدمة )
- المخالفه : سحب الرتبة

<:emoji_88:1503402332027752670> - يمنع الطلب في رومات البيع ( يوجد روم مخصص للطبات )
- المخالفه : تحذير

<:emoji_88:1503402332027752670> - يمنع بيع شيء مجانا او توزيعه هناك ( مثلٱ : اول واحد يجي خاص له هدية / كردت )
- المخالفه : تحذير

<:emoji_88:1503402332027752670> - عدم ذكر الطلب بوضوح : ( مثلأ : تعال اعطيك كردت مقابل خدمة )
- المخالفه : تحذير

<:emoji_88:1503402332027752670> - يمنع ذكر اسماء سيرفرات
- المخالفه : سحب رتبة

<:emoji_88:1503402332027752670> - يمنع نسخ منشور شخص اخر
- المخالفه : سحب رتبة

<:emoji_88:1503402332027752670> - يمنع نشر شي يخص الديس بروم غير الديس
- المخالفه : تحذير

<:emoji_88:1503402332027752670> - يمنع مخالفه حد الصور
الحد هو 4 صور فقط .

- المخالفه : تحذير**`);
            const bullet = '<:emoji_88:1503402332027752670>';
            const hashtag = '<:hashtag_1364617097572782080:1507524294677102804>';
            const sellerRules = [
                `${bullet} - ممنوع منشن إيفري everyone`,
                `${hashtag} - ملاحظة: منشن VIP مسموح للمصرح لهم في الرومات المحددة.`,
                `${hashtag} - المخالفة: سحب رتبة`,
                '',
                `${bullet} - ممنوع رفض الوسيط لكثرة حالات النصب.`,
                `${hashtag} - المخالفة: باند`,
                '',
                `${bullet} - ممنوع النشر في غير الروم المخصص؛ مثل نشر خدمات برمجية في روم التصاميم.`,
                `${hashtag} - المخالفة: تحذير`,
                '',
                `${bullet} - ممنوع الاستهبال في رومات البيع.`,
                `${hashtag} - المخالفة: سحب رتبة`,
                '',
                `${bullet} - ممنوع عدم ذكر السلعة بوضوح، مثل: «معي أغراض، تعال خاص».`,
                `${hashtag} - المخالفة: تحذير`,
                '',
                `${bullet} - ممنوع الطلب في رومات البيع، ما عدا رومات VIP.`,
                `${hashtag} - المخالفة: تحذير`,
                '',
                `${bullet} - ممنوع عرض هدية أو كريدت داخل رومات البيع؛ المخالفة: تحذير.`,
                '',
                `**${bullet} نظام المنشور المجاني**`,
                `${hashtag} - الأمر: \`$منشور-مجاني\`، متاح مرة كل 12 ساعة.`,
                `${hashtag} - ينشر في روم المنشورات المميزة مع منشن @here.`,
                `${hashtag} - تُشفّر الكلمات الممنوعة تلقائيًا.`,
                `${hashtag} - يمنع نشر سيرفرات أخرى أو الترويج لها.`,
                '',
                `${bullet} - ممنوع عدم توضيح الطلب، مثل: «تعال خاص وأعطيك كريدت مقابل خدمة».`,
                `${hashtag} - المخالفة: تحذير`,
                '',
                `${bullet} - ممنوع تكبير الخط باستخدام علامة #.`,
                `${hashtag} - المخالفة: تحذير`,
                '',
                '━━━━━━━━━━━━',
                `**${bullet} المنتجات الممنوع عرضها**`,
                `${bullet} - أدوات تهكير.`,
                `${bullet} - سورس تهكير أو جحلفة.`,
                `${bullet} - طلبات البوتات أو الخدمات غير الواضحة؛ اذكر المطلوب في الروم المخصص.`,
            ].join('\n');

            sellerEmbed
                .setTitle('المخالفات')
                .setColor('#16804a')
                .setDescription(sellerRules);

            return interaction.reply({
                embeds: [remapEmbedEmojis(interaction.guild, sellerEmbed)],
                allowedMentions: { parse: [] },
            });
        }

        if (choice === 'staff_rules') {
            const staffRoleId = settings.Admins.DiscordStaff;
            if (!interaction.member.permissions.has(Permissions.FLAGS.ADMINISTRATOR) && !interaction.member.roles.cache.has(staffRoleId)) {
                return interaction.reply({ 
                    content: '❌ | عذراً، لا تمتلك الصلاحية لرؤية قوانين الإدارة. هذا القسم مخصص للإداريين فقط.', 
                    ephemeral: true 
                });
            }

            const staffEmbed = new MessageEmbed()
                .setTitle(` <:emoji_88:1503402332027752670>  قوانين الإدارة – سيرفر دكستر`)
                .setColor('#ED4245')
                .setDescription(`
**   <:emoji_76:1503402291007459418>    الالتزام بالاحترام التام مع جميع الأعضاء وعدم إساءة استخدام الصلاحيات.
    <:emoji_76:1503402291007459418>     يمنع إعطاء أي رتبة أو ميزة بدون إذن من الإدارة العليا.
 <:emoji_76:1503402291007459418>        يجب التواجد والتفاعل بشكل مستمر، والإهمال يعرضك لسحب الرتبة.
    <:emoji_76:1503402291007459418>    يمنع التحيز لأي عضو أو طرف داخل السيرفر مهما كانت الأسباب.
    <:emoji_76:1503402291007459418>     في حال حدوث مشكلة، يتم التعامل معها بحيادية ورفعها للإدارة العليا إذا لزم.
    <:emoji_76:1503402291007459418>    يمنع حذف أو تعديل أي شيء مهم في السيرفر بدون إذن مسبق.
    <:emoji_76:1503402291007459418>     الحفاظ على سمعة السيرفر والتعامل بأسلوب راقٍ يمثل الإدارة.
    <:emoji_76:1503402291007459418>     أي مخالفة للقوانين تعرضك للتحذير أو سحب الرتبة مباشرة.
    <:emoji_76:1503402291007459418>     يمنع استغلال الإدارة لمصالح شخصية أو مادية.
    <:emoji_76:1503402291007459418>     القرارات النهائية تعود للإدارة العليا ويجب الالتزام به .**

<@&${staffRoleId}>
                `);
            return interaction.reply({ embeds: [remapEmbedEmojis(interaction.guild, staffEmbed)], ephemeral: true });
        }
    }

    if (interaction.customId === 'info_select_menu') {
        const choice = interaction.values[0];

        if (choice === 'roles_info') {
            const rolesEmbed = new MessageEmbed()
                .setTitle(`💎 | مـعـلـومـات وأسـعـار الـرتـب - Dexter Ranks`)
                .setColor('#EB459E')
                .setDescription(`
Dexter $ | معلومات الرتب العادية

<:emoji_10:1503404255006949486>  **الـرتـبـة : Angel**
>  **المميزات:**
> - إمكانية النشر في **كافة الرومات** بلا استثناء.
> - إمكانية منشن (Here@) في **كل الرومات**.
> - إمكانية نشر الصور في **كل الرومات**.
>  **السعر:** \`100k\` <:emoji_19:1503402493273440416> 

---
<:emoji_10:1503404255006949486>  **الـرتـبـة : Perfect S**
>  **المميزات:**
> - إمكانية النشر في كل الرومات **ما عدا** [ تصاميم ، برمجيات ].
> - إمكانية منشن (Here@) بكل الرومات **ما عدا** [ تصاميم ، برمجيات ].
> - إمكانية نشر الصور بكل الرومات **ما عدا** [ تصاميم ، برمجيات ].
>  **السعر:** \`90k\` <:emoji_19:1503402493273440416> 

---
<:emoji_10:1503404255006949486>  **الـرتـبـة : Gold S**
>  **المميزات:**
> - إمكانية النشر بكل الرومات **ما عدا** [ تصاميم ، برمجيات ].
> - إمكانية المنشن **فقط** في روم [ تصاميم ، برمجيات ].
> - ❌ **لا يوجد** إمكانية لنشر الصور.
>  **السعر:** \`70k\` <:emoji_19:1503402493273440416> 

---
<:emoji_10:1503404255006949486>  **الـرتـبـة : Legendry S**
>  **المميزات:**
> - إمكانية النشر **فقط** في روم [ البرمجيات ].
> - إمكانية المنشن **فقط** في روم [ البرمجيات ].
> - إمكانية نشر الصور **فقط** في روم [ البرمجيات ].
> **السعر:** \`50k\` <:emoji_19:1503402493273440416>`);
            return interaction.reply({ embeds: [remapEmbedEmojis(interaction.guild, rolesEmbed)], ephemeral: true });
        }

        if (choice === 'premium_roles_info') {
            const premiumEmbed = new MessageEmbed()
                .setTitle(`👑 | مـعـلـومـات الـرتـب الـمـمـيـزة`)
                .setColor('#FFD700')
                .setDescription(`
** <:emoji_10:1503404255006949486> معلومات الرتب المميزة
 <:emoji_59:1503404414965121124> Vip S 
قيمتها : 3m <:emoji_19:1503402493273440416> 
مميزاتها
تنشر ايفري كل نصف ساعه في روم
https://discord.com/channels/${settings.ServerInfo.serverID}/${settings.Rooms.PremiumPosts} <:emoji_61:1503402384943087786> 
تقدر تنشر كل نصف ساعة <:emoji_61:1503402384943087786> 
-
<:emoji_59:1503404414965121124> Dexter S 
قيمتها : 6m <:emoji_19:1503402493273440416> 
تقدر تنشر كل نصف ساعة <:emoji_61:1503402384943087786> 
في روم https://discord.com/channels/${settings.ServerInfo.serverID}/${settings.Rooms.PremiumPosts}
تقدر تمنشن ايفري كل نصف ساعة <:emoji_61:1503402384943087786> 
رتبة خاصه بالاسم يلي تبيه وبالون يلي تبية <:emoji_61:1503402384943087786> 
روم خاص مجاني لك <:emoji_61:1503402384943087786> 
لما توصل 3 ورن الرتبه تعفي عنك وتروح جميع الورانات عنك <:emoji_61:1503402384943087786> 
لطلب الرتبة حياك
 https://discord.com/channels/${settings.ServerInfo.serverID}/${settings.Rooms.PremiumRankRequest} <:gg_0ec:1488928917686456490> **`);
            return interaction.reply({ embeds: [remapEmbedEmojis(interaction.guild, premiumEmbed)], ephemeral: true });
        }

        if (choice === 'ads_info') {
            const adsEmbed = new MessageEmbed()
                .setTitle(`📢 | الإعـلانـات والـرومـات الـخـاصـة`)
                .setColor('#5865F2')
                .setDescription(`
**هل ترغب في توسيع نطاق عملك أو الترويج لمنتجاتك وسيرفرك؟ <:More_1361326600297382110:1507521370312146994> **

في سيرفر **دكستر** نوفر لك أفضل باقات الإعلانات والرومات الخاصة بأسعار تنافسية ووصول ممتاز!

<:emoji_3:1503404044574785756>  **للاستعلام عن الأسعار والتفاصيل:**
يرجى التوجه إلى قسم التذاكر وفتح تذكرة مخصصة لـ **(الإعلانات / الرومات الخاصة)**، وسيقوم فريق الدعم بالرد عليك في أسرع وقت لتزويدك بكافة التفاصيل والباقات المتوفرة.

> نتمنى لك التوفيق في تجارتك وإعلاناتك! <:handshake_1364617100383096995:1507524249726881913>`);
            return interaction.reply({ embeds: [remapEmbedEmojis(interaction.guild, adsEmbed)], ephemeral: true });
        }
    }
});
