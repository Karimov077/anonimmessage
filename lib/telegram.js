const { BOT_TOKEN } = require("./config");

function createTelegramClient(token = BOT_TOKEN, fetchImpl = fetch) {
  const baseUrl = `https://api.telegram.org/bot${token}`;

  async function call(method, payload = {}) {
    const res = await fetchImpl(`${baseUrl}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!data.ok) {
      const err = new Error(
        `Telegram API error (${method}): ${data.description || res.status}`
      );
      err.code = data.error_code;
      err.description = data.description;
      throw err;
    }
    return data.result;
  }

  return {
    getMe: () => call("getMe"),
    getChat: (chatId) => call("getChat", { chat_id: chatId }),
    sendMessage: (params) => call("sendMessage", params),
    copyMessage: (params) => call("copyMessage", params),
    answerCallbackQuery: (params) => call("answerCallbackQuery", params),
    setWebhook: (params) => call("setWebhook", params),
    deleteWebhook: (params = {}) => call("deleteWebhook", params),
    getWebhookInfo: () => call("getWebhookInfo"),
    getUpdates: (params = {}) => call("getUpdates", params),
  };
}

module.exports = {
  createTelegramClient,
};
