const crypto = require("crypto");

const BOT_TOKEN = "8779852390:AAEAs3VB-QxR3E2XgZFPDqHNAaLRWyGEQbE";
const ADMIN_ID = 1840817356;

// Deterministic 32-byte secret derived from BOT_TOKEN so tokens work across all serverless cold starts
const TOKEN_SECRET = crypto
  .createHash("sha256")
  .update(`anonim-bot:${BOT_TOKEN}`)
  .digest();

module.exports = {
  BOT_TOKEN,
  ADMIN_ID,
  TOKEN_SECRET,
};
