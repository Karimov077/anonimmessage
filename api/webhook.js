const { createTelegramClient } = require("../lib/telegram");
const { createBotHandler } = require("../lib/bot");

const api = createTelegramClient();
const bot = createBotHandler({ api });

module.exports = async function handler(req, res) {
  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      message: "Telegram anonim bot webhook faol.",
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  try {
    const update =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    await bot.handleUpdate(update);
  } catch (err) {
    console.error("Webhook update error:", err);
  }

  return res.status(200).json({ ok: true });
};
