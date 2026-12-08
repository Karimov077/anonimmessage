const { createTelegramClient } = require("../lib/telegram");

module.exports = async function handler(req, res) {
  const api = createTelegramClient();

  try {
    const host =
      process.env.VERCEL_PROJECT_PRODUCTION_URL ||
      req.headers["x-forwarded-host"] ||
      req.headers.host;
    const proto = req.headers["x-forwarded-proto"] || "https";
    const webhookUrl = `${proto}://${host}/api/webhook`;

    await api.setWebhook({
      url: webhookUrl,
      allowed_updates: ["message", "callback_query"],
    });

    const [me, webhookInfo] = await Promise.all([
      api.getMe(),
      api.getWebhookInfo(),
    ]);

    return res.status(200).json({
      ok: true,
      message: "Webhook muvaffaqiyatli ulandi!",
      bot: `@${me.username}`,
      webhook_url: webhookInfo.url,
      pending_update_count: webhookInfo.pending_update_count,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message,
    });
  }
};
