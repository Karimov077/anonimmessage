const { createTelegramClient } = require("./lib/telegram");
const { createBotHandler } = require("./lib/bot");

async function startPolling() {
  const api = createTelegramClient();
  const bot = createBotHandler({ api });

  // Clear webhook so long polling works locally
  await api.deleteWebhook({ drop_pending_updates: false });
  const me = await api.getMe();
  console.log(`Bot ishga tushdi: @${me.username} (ID: ${me.id})`);

  let offset = 0;

  while (true) {
    try {
      const updates = await api.getUpdates({
        offset,
        timeout: 25,
        allowed_updates: ["message", "callback_query"],
      });

      for (const update of updates) {
        offset = update.update_id + 1;
        try {
          await bot.handleUpdate(update);
        } catch (err) {
          console.error("Update error:", err);
        }
      }
    } catch (err) {
      console.error("Polling error:", err.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

startPolling().catch((err) => {
  console.error("Failed to start bot:", err);
  process.exit(1);
});
