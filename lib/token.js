const crypto = require("crypto");
const { TOKEN_SECRET } = require("./config");

const TOKEN_BYTES = 12; // 8-byte encrypted user ID + 4-byte HMAC tag

/**
 * Encodes a numeric Telegram user ID into a compact, tamper-evident base64url token.
 * Safe for Telegram deep-link ?start=<token> and callback_data (16 chars).
 */
function encodeUserId(userId) {
  const idBig = BigInt(userId);
  const plain = Buffer.alloc(8);
  plain.writeBigInt64BE(idBig, 0);

  const cipher = Buffer.alloc(8);
  for (let i = 0; i < 8; i++) {
    cipher[i] = plain[i] ^ TOKEN_SECRET[i];
  }

  const mac = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(cipher)
    .digest()
    .subarray(0, 4);

  return Buffer.concat([cipher, mac]).toString("base64url");
}

/**
 * Decodes and verifies a token created by encodeUserId.
 * Returns the numeric user ID or null if invalid/tampered.
 */
function decodeUserId(token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{16}$/.test(token)) {
    return null;
  }

  let raw;
  try {
    raw = Buffer.from(token, "base64url");
  } catch {
    return null;
  }

  if (raw.length !== TOKEN_BYTES) {
    return null;
  }

  const cipher = raw.subarray(0, 8);
  const mac = raw.subarray(8, 12);

  const expectedMac = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(cipher)
    .digest()
    .subarray(0, 4);

  if (!crypto.timingSafeEqual(mac, expectedMac)) {
    return null;
  }

  const plain = Buffer.alloc(8);
  for (let i = 0; i < 8; i++) {
    plain[i] = cipher[i] ^ TOKEN_SECRET[i];
  }

  const idBig = plain.readBigInt64BE(0);
  if (idBig <= 0n || idBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }

  return Number(idBig);
}

module.exports = {
  encodeUserId,
  decodeUserId,
};
