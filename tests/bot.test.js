const test = require("node:test");
const assert = require("node:assert/strict");

const { ADMIN_ID } = require("../lib/config");
const { encodeUserId, decodeUserId } = require("../lib/token");
const { createBotHandler } = require("../lib/bot");

function createMockApi(chats = {}) {
  const calls = [];
  return {
    calls,
    async getMe() {
      return { id: 8779852390, is_bot: true, username: "anon_test_bot" };
    },
    async getChat(chatId) {
      if (chats[chatId]) return chats[chatId];
      return { id: chatId, first_name: "Unknown", type: "private" };
    },
    async sendMessage(params) {
      calls.push({ method: "sendMessage", params });
      return { message_id: calls.length, chat: { id: params.chat_id }, text: params.text };
    },
    async copyMessage(params) {
      calls.push({ method: "copyMessage", params });
      return { message_id: calls.length };
    },
    async answerCallbackQuery(params) {
      calls.push({ method: "answerCallbackQuery", params });
      return true;
    },
  };
}

test("encodeUserId and decodeUserId round-trip and reject tampering", () => {
  const ids = [1, 1840817356, 6123456789, 999999999999];
  for (const id of ids) {
    const token = encodeUserId(id);
    assert.equal(token.length, 16);
    assert.match(token, /^[A-Za-z0-9_-]{16}$/);
    assert.equal(decodeUserId(token), id);

    // Tamper first character
    const tampered = (token[0] === "A" ? "B" : "A") + token.slice(1);
    assert.equal(decodeUserId(tampered), null);
  }

  assert.equal(decodeUserId("invalid"), null);
  assert.equal(decodeUserId(""), null);
});

test("/start returns personal deep link", async () => {
  const api = createMockApi();
  const bot = createBotHandler({ api });

  await bot.handleUpdate({
    message: {
      message_id: 1,
      chat: { id: 111222, type: "private" },
      from: { id: 111222, first_name: "Ali", username: "ali_uz" },
      text: "/start",
    },
  });

  assert.equal(api.calls.length, 1);
  const sent = api.calls[0].params;
  const expectedToken = encodeUserId(111222);
  assert.equal(sent.chat_id, 111222);
  assert.ok(sent.text.includes(`https://t.me/anon_test_bot?start=${expectedToken}`));
});

test("stateless ForceReply flow hides sender from recipient and reveals identity to admin", async () => {
  const recipient = { id: 222333, first_name: "Vali", username: "vali_dev", type: "private" };
  const sender = { id: 333444, first_name: "Sardor", last_name: "Karimov", username: "sardor_k" };

  // Step 1: Sender clicks recipient's link on instance #1
  const api1 = createMockApi({ [recipient.id]: recipient });
  const bot1 = createBotHandler({ api: api1 });

  await bot1.handleUpdate({
    message: {
      message_id: 10,
      chat: { id: sender.id, type: "private" },
      from: sender,
      text: `/start ${encodeUserId(recipient.id)}`,
    },
  });

  assert.equal(api1.calls.length, 1);
  const promptMsg = api1.calls[0].params;
  assert.equal(promptMsg.reply_markup.force_reply, true);

  // Step 2: Sender replies on a fresh cold-started instance #2 (no shared memory!)
  const api2 = createMockApi({ [recipient.id]: recipient });
  const bot2 = createBotHandler({ api: api2 });

  await bot2.handleUpdate({
    message: {
      message_id: 11,
      chat: { id: sender.id, type: "private" },
      from: sender,
      text: "Salom! Yaxshimisiz?",
      reply_to_message: {
        message_id: 1,
        from: { id: 8779852390, is_bot: true },
        text: promptMsg.text,
      },
    },
  });

  const sentToRecipient = api2.calls.find(
    (c) => c.method === "sendMessage" && c.params.chat_id === recipient.id
  );
  const sentToAdmin = api2.calls.find(
    (c) => c.method === "sendMessage" && c.params.chat_id === ADMIN_ID
  );
  const sentToSender = api2.calls.find(
    (c) => c.method === "sendMessage" && c.params.chat_id === sender.id
  );

  assert.ok(sentToRecipient, "Recipient should receive anonymous message");
  assert.ok(sentToRecipient.params.text.includes("Salom! Yaxshimisiz?"));
  assert.ok(!sentToRecipient.params.text.includes("Sardor"));
  assert.ok(!sentToRecipient.params.text.includes("sardor_k"));
  assert.ok(!sentToRecipient.params.text.includes(String(sender.id)));
  assert.equal(
    sentToRecipient.params.reply_markup.inline_keyboard[0][0].callback_data,
    `r:${encodeUserId(sender.id)}`
  );

  assert.ok(sentToAdmin, "Admin should receive sender identity");
  assert.ok(sentToAdmin.params.text.includes("Sardor Karimov"));
  assert.ok(sentToAdmin.params.text.includes("@sardor_k"));
  assert.ok(sentToAdmin.params.text.includes(String(sender.id)));
  assert.ok(sentToAdmin.params.text.includes("@vali_dev"));
  assert.ok(sentToAdmin.params.text.includes("Salom! Yaxshimisiz?"));

  assert.ok(sentToSender, "Sender should receive confirmation");
  assert.ok(sentToSender.params.text.includes("yuborildi"));
});

test("media messages are copied anonymously to recipient and forwarded to admin", async () => {
  const recipient = { id: 555666, first_name: "Dilshod", type: "private" };
  const sender = { id: 777888, first_name: "Aziza", username: "aziza99" };

  const api = createMockApi({ [recipient.id]: recipient });
  const bot = createBotHandler({ api });

  await bot.handleUpdate({
    message: {
      message_id: 20,
      chat: { id: sender.id, type: "private" },
      from: sender,
      text: `/start ${encodeUserId(recipient.id)}`,
    },
  });

  await bot.handleUpdate({
    message: {
      message_id: 21,
      chat: { id: sender.id, type: "private" },
      from: sender,
      photo: [{ file_id: "photo123" }],
      caption: "Rasmga qarang",
    },
  });

  const copiesToRecipient = api.calls.filter(
    (c) => c.method === "copyMessage" && c.params.chat_id === recipient.id
  );
  const copiesToAdmin = api.calls.filter(
    (c) => c.method === "copyMessage" && c.params.chat_id === ADMIN_ID
  );

  assert.equal(copiesToRecipient.length, 1);
  assert.equal(copiesToAdmin.length, 1);
});

test("recipient can reply anonymously via callback button", async () => {
  const sender = { id: 333444, first_name: "Sardor", username: "sardor_k" };
  const recipient = { id: 222333, first_name: "Vali", username: "vali_dev" };

  const api = createMockApi({ [sender.id]: sender });
  const bot = createBotHandler({ api });

  await bot.handleUpdate({
    callback_query: {
      id: "cb_1",
      from: recipient,
      message: { message_id: 50, chat: { id: recipient.id, type: "private" } },
      data: `r:${encodeUserId(sender.id)}`,
    },
  });

  const prompt = api.calls.find((c) => c.method === "sendMessage");
  assert.ok(prompt);
  assert.equal(prompt.params.reply_markup.force_reply, true);

  await bot.handleUpdate({
    message: {
      message_id: 51,
      chat: { id: recipient.id, type: "private" },
      from: recipient,
      text: "Rahmat, zo'r!",
      reply_to_message: { message_id: 1, text: prompt.params.text },
    },
  });

  const replyToSender = api.calls.find(
    (c) => c.method === "sendMessage" && c.params.chat_id === sender.id
  );
  const adminLog = api.calls.filter(
    (c) => c.method === "sendMessage" && c.params.chat_id === ADMIN_ID
  );

  assert.ok(replyToSender);
  assert.ok(replyToSender.params.text.includes("Rahmat, zo'r!"));
  assert.ok(!replyToSender.params.text.includes("Vali"));
  assert.equal(adminLog.length, 1);
  assert.ok(adminLog[0].params.text.includes("Vali"));
  assert.ok(adminLog[0].params.text.includes("Sardor"));
});

test("handles self-link, invalid token, blocked recipient, and long text safely", async () => {
  const user = { id: 444555, first_name: "Olim <Dev>", username: "olim" };
  const blockedId = 999888;
  const api = createMockApi();
  api.sendMessage = async (params) => {
    if (params.chat_id === blockedId) {
      const err = new Error("Forbidden: bot was blocked by the user");
      err.code = 403;
      err.description = "Forbidden: bot was blocked by the user";
      throw err;
    }
    api.calls.push({ method: "sendMessage", params });
    return { message_id: api.calls.length, chat: { id: params.chat_id }, text: params.text };
  };

  const bot = createBotHandler({ api });

  // Invalid deep link
  await bot.handleUpdate({
    message: {
      message_id: 1,
      chat: { id: user.id, type: "private" },
      from: user,
      text: "/start invalid_token_123",
    },
  });
  assert.ok(api.calls.at(-1).params.text.includes("noto'g'ri"));

  // Self link
  await bot.handleUpdate({
    message: {
      message_id: 2,
      chat: { id: user.id, type: "private" },
      from: user,
      text: `/start ${encodeUserId(user.id)}`,
    },
  });
  assert.ok(api.calls.some((c) => c.params.text.includes("o'zingizning havolangiz")));

  // Blocked recipient
  await bot.handleUpdate({
    message: {
      message_id: 3,
      chat: { id: user.id, type: "private" },
      from: user,
      text: `/start ${encodeUserId(blockedId)}`,
    },
  });
  await bot.handleUpdate({
    message: {
      message_id: 4,
      chat: { id: user.id, type: "private" },
      from: user,
      text: "Salom blok",
    },
  });
  assert.ok(api.calls.at(-1).params.text.includes("bloklagan"));

  // Very long text (>4096 chars) is truncated safely below Telegram limit
  const recipientId = 123789;
  await bot.handleUpdate({
    message: {
      message_id: 5,
      chat: { id: user.id, type: "private" },
      from: user,
      text: `/start ${encodeUserId(recipientId)}`,
    },
  });
  await bot.handleUpdate({
    message: {
      message_id: 6,
      chat: { id: user.id, type: "private" },
      from: user,
      text: "A".repeat(4050),
    },
  });
  const longDelivered = api.calls.find(
    (c) => c.method === "sendMessage" && c.params.chat_id === recipientId
  );
  assert.ok(longDelivered);
  assert.ok(longDelivered.params.text.length <= 4096);
});

test("ignores non-content service updates and handles webhook HTTP methods", async () => {
  const api = createMockApi();
  const bot = createBotHandler({ api });

  await bot.handleUpdate({
    message: {
      message_id: 1,
      chat: { id: 123, type: "private" },
      from: { id: 123, first_name: "Test" },
      pinned_message: { message_id: 99 },
    },
  });
  assert.equal(api.calls.length, 0);

  const webhookHandler = require("../api/webhook");
  const createRes = () => {
    const res = {
      statusCode: 0,
      body: null,
      headers: {},
      setHeader(k, v) {
        res.headers[k] = v;
      },
      status(code) {
        res.statusCode = code;
        return res;
      },
      json(data) {
        res.body = data;
        return res;
      },
      send(data) {
        res.body = data;
        return res;
      },
    };
    return res;
  };

  const getRes = createRes();
  await webhookHandler({ method: "GET" }, getRes);
  assert.equal(getRes.statusCode, 200);
  assert.equal(getRes.body.ok, true);

  const putRes = createRes();
  await webhookHandler({ method: "PUT" }, putRes);
  assert.equal(putRes.statusCode, 405);
});

