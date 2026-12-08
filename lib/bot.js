const { ADMIN_ID } = require("./config");
const { encodeUserId, decodeUserId } = require("./token");

const PENDING_TTL_MS = 30 * 60 * 1000;
const REF_PATTERN = /#ref_([A-Za-z0-9_-]{16})/;

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatUserName(user) {
  if (!user) return "Noma'lum";
  const parts = [user.first_name, user.last_name].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : `User ${user.id}`;
}

function formatUserHtml(user, fallbackId) {
  const id = user?.id ?? fallbackId;
  const name = escapeHtml(formatUserName(user));
  const mention = `<a href="tg://user?id=${id}">${name}</a>`;
  const username = user?.username ? `@${escapeHtml(user.username)}` : "Yo'q";
  return { id, mention, username };
}

function detectMessageType(message) {
  if (message.text) return "Matn";
  if (message.photo) return "Rasm";
  if (message.video) return "Video";
  if (message.voice) return "Ovozli xabar";
  if (message.audio) return "Audio";
  if (message.video_note) return "Dumaloq video";
  if (message.document) return "Fayl";
  if (message.sticker) return "Stiker";
  if (message.animation) return "GIF";
  if (message.location) return "Joylashuv";
  if (message.contact) return "Kontakt";
  return "Boshqa xabar";
}

function extractRefToken(message) {
  const reply = message.reply_to_message;
  if (!reply) return null;
  const source = reply.text || reply.caption || "";
  const match = source.match(REF_PATTERN);
  return match ? match[1] : null;
}

function hasSendableContent(message) {
  return Boolean(
    message.text ||
      message.photo ||
      message.video ||
      message.voice ||
      message.audio ||
      message.video_note ||
      message.document ||
      message.sticker ||
      message.animation ||
      message.location ||
      message.venue ||
      message.contact ||
      message.poll ||
      message.dice
  );
}

function isRecipientUnavailableError(err) {
  if (!err) return false;
  if (err.code === 403) return true;
  if (err.code === 400 && typeof err.description === "string") {
    const desc = err.description.toLowerCase();
    return (
      desc.includes("chat not found") ||
      desc.includes("user is deactivated") ||
      desc.includes("blocked")
    );
  }
  return false;
}

function truncateText(text, maxLength = 3500) {
  const str = String(text || "");
  if (str.length <= maxLength) return str;
  return `${str.slice(0, maxLength - 3)}...`;
}

function createBotHandler({ api }) {
  let cachedBotUsername = null;
  const pendingTargets = new Map();

  async function getBotUsername() {
    if (cachedBotUsername) return cachedBotUsername;
    const me = await api.getMe();
    cachedBotUsername = me.username;
    return cachedBotUsername;
  }

  function setPendingTarget(senderId, targetUserId) {
    pendingTargets.set(senderId, {
      targetUserId,
      expiresAt: Date.now() + PENDING_TTL_MS,
    });
  }

  function getPendingTarget(senderId) {
    const entry = pendingTargets.get(senderId);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      pendingTargets.delete(senderId);
      return null;
    }
    return entry.targetUserId;
  }

  async function sendPersonalLink(chatId, user) {
    const botUsername = await getBotUsername();
    const token = encodeUserId(user.id);
    const link = `https://t.me/${botUsername}?start=${token}`;
    const shareText = "Menga anonim xabar yozing! Kimligingiz sir saqlanadi 👇";
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(shareText)}`;

    const firstName = escapeHtml(user.first_name || "Do'st");
    const text = [
      `👋 <b>Salom, ${firstName}!</b>`,
      "",
      "Bu anonim xabarlar boti. Quyidagi shaxsiy havolangizni do'stlaringizga yuboring yoki profilingizga joylang — ular sizga kimligini bildirmasdan xabar yozishlari mumkin:",
      "",
      `🔗 <code>${escapeHtml(link)}</code>`,
      "",
      "👆 Havolani nusxalash uchun ustiga bosing yoki pastdagi tugma orqali ulashing.",
    ].join("\n");

    await api.sendMessage({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [[{ text: "📤 Havolani ulashish", url: shareUrl }]],
      },
    });
  }

  async function sendWritePrompt(chatId, targetUserId, isReply = false) {
    const token = encodeUserId(targetUserId);
    setPendingTarget(chatId, targetUserId);

    const header = isReply
      ? "↩️ <b>Anonim javob yozing!</b>"
      : "✉️ <b>Anonim xabar yuborish</b>";

    const text = [
      header,
      "",
      "Pastdagi javob berish (Reply) maydoniga xabaringizni yozib yuboring — matn, rasm, video, ovozli xabar yoki stiker yuborishingiz mumkin.",
      "",
      "🔒 Qabul qiluvchi sizning kimligingizni ko'rmaydi.",
      `🆔 #ref_${token}`,
    ].join("\n");

    await api.sendMessage({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      reply_markup: {
        force_reply: true,
        selective: true,
        input_field_placeholder: "Anonim xabaringizni yozing...",
      },
    });
  }

  async function notifyAdmin({ message, sender, targetUserId }) {
    let targetChat = null;
    try {
      targetChat = await api.getChat(targetUserId);
    } catch {
      targetChat = null;
    }

    const senderInfo = formatUserHtml(sender, sender.id);
    const targetInfo = formatUserHtml(targetChat, targetUserId);
    const msgType = detectMessageType(message);
    const bodyText = message.text || message.caption || "";

    const lines = [
      "🕵️ <b>Yangi anonim xabar (Admin log)</b>",
      "",
      `👤 <b>Yuboruvchi:</b> ${senderInfo.mention}`,
      `🆔 <b>Sender ID:</b> <code>${senderInfo.id}</code>`,
      `🔗 <b>Username:</b> ${senderInfo.username}`,
      "",
      `🎯 <b>Qabul qiluvchi:</b> ${targetInfo.mention}`,
      `🆔 <b>Target ID:</b> <code>${targetInfo.id}</code>`,
      `🔗 <b>Username:</b> ${targetInfo.username}`,
      "",
      `💬 <b>Turi:</b> ${escapeHtml(msgType)}`,
    ];

    if (bodyText) {
      lines.push(`📝 <b>Matn:</b>\n${escapeHtml(truncateText(bodyText, 3000))}`);
    }

    await api.sendMessage({
      chat_id: ADMIN_ID,
      text: lines.join("\n"),
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });

    if (!message.text) {
      await api.copyMessage({
        chat_id: ADMIN_ID,
        from_chat_id: message.chat.id,
        message_id: message.message_id,
      });
    }
  }

  async function deliverAnonymousMessage({ message, sender, targetUserId }) {
    const replyMarkup = {
      inline_keyboard: [
        [
          {
            text: "↩️ Javob berish",
            callback_data: `r:${encodeUserId(sender.id)}`,
          },
        ],
      ],
    };

    try {
      if (message.text) {
        const safeBody = escapeHtml(truncateText(message.text, 3800));
        await api.sendMessage({
          chat_id: targetUserId,
          text: `📩 <b>Sizga yangi anonim xabar keldi!</b>\n\n${safeBody}`,
          parse_mode: "HTML",
          reply_markup: replyMarkup,
        });
      } else {
        await api.sendMessage({
          chat_id: targetUserId,
          text: "📩 <b>Sizga yangi anonim xabar keldi:</b>",
          parse_mode: "HTML",
        });
        await api.copyMessage({
          chat_id: targetUserId,
          from_chat_id: message.chat.id,
          message_id: message.message_id,
          reply_markup: replyMarkup,
        });
      }
    } catch (err) {
      if (isRecipientUnavailableError(err)) {
        await api.sendMessage({
          chat_id: message.chat.id,
          text: "❌ Xabar yuborilmadi: qabul qiluvchi botni bloklagan yoki botdan foydalanmagan.",
        });
        return;
      }
      console.error("Failed to deliver message:", err);
      await api.sendMessage({
        chat_id: message.chat.id,
        text: "❌ Xabarni yuborishda xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring.",
      });
      return;
    }

    try {
      await notifyAdmin({ message, sender, targetUserId });
    } catch (adminErr) {
      console.error("Failed to notify admin:", adminErr);
    }

    pendingTargets.delete(sender.id);

    await api.sendMessage({
      chat_id: message.chat.id,
      text: "✅ <b>Anonim xabaringiz muvaffaqiyatli yuborildi!</b>",
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: "✉️ Yana xabar yuborish",
              callback_data: `s:${encodeUserId(targetUserId)}`,
            },
            {
              text: "🔗 O'z havolam",
              callback_data: "mylink",
            },
          ],
        ],
      },
    });
  }

  async function handleMessage(message) {
    if (!message.chat || message.chat.type !== "private" || !message.from) {
      return;
    }

    const sender = message.from;
    const chatId = message.chat.id;
    const text = (message.text || "").trim();
    const command = text.split(/\s+/)[0].replace(/@[A-Za-z0-9_]+$/, "");

    if (command === "/start" && !text.includes(" ")) {
      pendingTargets.delete(sender.id);
      await sendPersonalLink(chatId, sender);
      return;
    }

    if (command === "/link") {
      pendingTargets.delete(sender.id);
      await sendPersonalLink(chatId, sender);
      return;
    }

    if (command === "/start" && text.includes(" ")) {
      const payload = text.slice(text.indexOf(" ") + 1).trim();
      const targetUserId = decodeUserId(payload);

      if (!targetUserId) {
        await api.sendMessage({
          chat_id: chatId,
          text: "❌ Havola noto'g'ri yoki eskirgan.\n\nO'zingizning shaxsiy havolangizni olish uchun /link bosing.",
        });
        return;
      }

      if (targetUserId === sender.id) {
        await api.sendMessage({
          chat_id: chatId,
          text: "😅 Bu o'zingizning havolangiz! Boshqalar sizga anonim yozishi uchun uni do'stlaringizga yuboring.",
        });
        await sendPersonalLink(chatId, sender);
        return;
      }

      await sendWritePrompt(chatId, targetUserId, false);
      return;
    }

    if (text === "/admin" && sender.id === ADMIN_ID) {
      const botUsername = await getBotUsername();
      await api.sendMessage({
        chat_id: chatId,
        text: [
          "🛡️ <b>Admin panel faol</b>",
          "",
          `🤖 Bot: @${escapeHtml(botUsername)}`,
          `🆔 Admin ID: <code>${ADMIN_ID}</code>`,
          "ℹ️ Barcha anonim xabarlarning yuboruvchi va qabul qiluvchi ma'lumotlari avtomatik tarzda shu yerga yuboriladi.",
        ].join("\n"),
        parse_mode: "HTML",
      });
      return;
    }

    if (!hasSendableContent(message)) {
      return;
    }

    const refToken = extractRefToken(message);
    let targetUserId = refToken ? decodeUserId(refToken) : null;

    if (!targetUserId) {
      targetUserId = getPendingTarget(sender.id);
    }

    if (!targetUserId) {
      await api.sendMessage({
        chat_id: chatId,
        text: [
          "ℹ️ Kimga anonim xabar yuborish kerakligi aniqlanmadi.",
          "",
          "Xabar yuborish uchun do'stingizning maxsus havolasiga kiring yoki yuqoridagi ko'rsatma xabariga <b>Reply</b> qilib yozing.",
          "O'z havolangizni olish uchun /link bosing.",
        ].join("\n"),
        parse_mode: "HTML",
      });
      return;
    }

    if (targetUserId === sender.id) {
      await api.sendMessage({
        chat_id: chatId,
        text: "😅 O'zingizga anonim xabar yubora olmaysiz. Shaxsiy havolangizni olish uchun /link bosing.",
      });
      return;
    }

    await deliverAnonymousMessage({ message, sender, targetUserId });
  }

  async function handleCallbackQuery(callbackQuery) {
    const user = callbackQuery.from;
    const chatId = callbackQuery.message?.chat?.id || user.id;
    const data = callbackQuery.data || "";

    try {
      await api.answerCallbackQuery({ callback_query_id: callbackQuery.id });
    } catch {
      // Ignore expired callback query answer errors
    }

    if (data === "mylink") {
      await sendPersonalLink(chatId, user);
      return;
    }

    if (data.startsWith("r:") || data.startsWith("s:")) {
      const isReply = data.startsWith("r:");
      const token = data.slice(2);
      const targetUserId = decodeUserId(token);

      if (!targetUserId) {
        await api.sendMessage({
          chat_id: chatId,
          text: "❌ Ma'lumot topilmadi yoki eskirgan.",
        });
        return;
      }

      if (targetUserId === user.id) {
        await api.sendMessage({
          chat_id: chatId,
          text: "😅 O'zingizga anonim xabar yubora olmaysiz.",
        });
        return;
      }

      await sendWritePrompt(chatId, targetUserId, isReply);
    }
  }

  async function handleUpdate(update) {
    if (!update || typeof update !== "object") return;

    if (update.message) {
      await handleMessage(update.message);
    } else if (update.callback_query) {
      await handleCallbackQuery(update.callback_query);
    }
  }

  return {
    handleUpdate,
  };
}

module.exports = {
  createBotHandler,
  escapeHtml,
};
