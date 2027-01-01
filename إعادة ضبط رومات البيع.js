const cron = require('node-cron');
const { client } = require('../../index');
const { runDailySellerRoomReset } = require('../../function/sellerRoomMaintenance');

client.once('ready', () => {
    cron.schedule('0 12 * * *', async () => {
        for (const guild of client.guilds.cache.values()) {
            try {
                await runDailySellerRoomReset(guild);
            } catch (error) {
                console.error(`[SellerRooms] فشل التنظيف اليومي في ${guild.name}:`, error.message);
            }
        }
    }, {
        timezone: 'Asia/Riyadh',
    });

    console.log('[SellerRooms] تم جدولة تنظيف غرف البيع يوميًا عند 12:00 ظهرًا بتوقيت السعودية.');
});
