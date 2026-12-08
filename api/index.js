module.exports = function handler(req, res) {
  const host =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    req.headers["x-forwarded-host"] ||
    req.headers.host ||
    "";
  const proto = req.headers["x-forwarded-proto"] || "https";
  const setupUrl = host ? `${proto}://${host}/api/setup` : "/api/setup";

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(`<!doctype html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Anonim Telegram Bot</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 48px auto; padding: 0 20px; line-height: 1.6; color: #111827; }
    .card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 24px; background: #f9fafb; }
    a.btn { display: inline-block; margin-top: 12px; padding: 10px 18px; border-radius: 8px; background: #2563eb; color: #fff; text-decoration: none; font-weight: 600; }
    code { background: #e5e7eb; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Anonim Telegram Bot ishlamoqda</h2>
    <p>Webhook endpoint: <code>/api/webhook</code></p>
    <p>Botni ushbu Vercel manziliga ulash uchun quyidagi tugmani bir marta bosing:</p>
    <a class="btn" href="${setupUrl}">Webhookni ulash (/api/setup)</a>
  </div>
</body>
</html>`);
};
