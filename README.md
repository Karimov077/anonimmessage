# Anonim Telegram Bot (Vercel uchun)

Ushbu bot foydalanuvchilarga shaxsiy anonim havola yaratib beradi. Kimdir havola orqali kirib xabar yuborsa:
- **Qabul qiluvchi** anonim xabarni oladi (yuboruvchi kimligi ko'rinmaydi) va xohlasa **↩️ Javob berish** tugmasi orqali anonim javob qaytara oladi.
- **Admin (`1840817356`)** esa har bir anonim xabar bilan birga yuboruvchi va qabul qiluvchining to'liq ma'lumotlarini (ism, ID, `@username`, matn/media) avtomatik oladi.

Bot hech qanday tashqi ma'lumotlar bazasi va `.env` faylisiz, Vercel Serverless Functions (`api/webhook.js`) da to'liq ishlaydi.

## Fayllar tuzilishi

- `lib/config.js` — Bot tokeni va Admin ID sozlamalari
- `lib/token.js` — Foydalanuvchi ID larini imzolangan (`HMAC`) token ko'rinishida shifrlash/ochish
- `lib/telegram.js` — Telegram Bot API bilan ishlash (qo'shimcha kutubxonalarsiz)
- `lib/bot.js` — Botning asosiy mantiqi (`/start`, `/link`, `/admin`, `ForceReply`, media va callbacklar)
- `api/webhook.js` — Vercel webhook endpoint (`POST /api/webhook`)
- `api/setup.js` — Telegram webhookni bir marta bosish bilan ulash (`GET /api/setup`)
- `api/index.js` — Asosiy sahifa va tezkor webhook ulash tugmasi
- `vercel.json` — Vercel marshrut sozlamalari

## Vercel'ga yuklash va ishga tushirish

### 1-usul: Vercel CLI orqali (eng oson)
1. Node.js o'rnatilgan bo'lsa, terminalda loyiha papkasida quyidagini bajaring:
   ```bash
   npx vercel --prod
   ```
2. Vercel bergan havolani oching (masalan: `https://sizning-botingiz.vercel.app`).
3. Sahifadagi **"Webhookni ulash (`/api/setup`)"** tugmasini bosing (yoki `https://sizning-botingiz.vercel.app/api/setup` manziliga kiring).
4. Ekranda `"Webhook muvaffaqiyatli ulandi!"` javobi chiqsa, bot ishga tushgan bo'ladi!

### 2-usul: GitHub orqali
1. Ushbu papkani GitHub repositoryga yuklang.
2. [vercel.com](https://vercel.com) saytida **Add New -> Project** bosib, repositoryni tanlang va **Deploy** qiling (hech qanday `.env` qo'shish shart emas).
3. Deploy tugagach, `https://<vercel-domeningiz>/api/setup` manzilini brauzerda bir marta oching.

## Buyruqlar

- `/start` yoki `/link` — Shaxsiy anonim havolani olish
- `/admin` — Admin (`1840817356`) uchun bot holatini tekshirish
