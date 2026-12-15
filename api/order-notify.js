const MAX_LEN = {
  orderNumber: 40,
  customerName: 80,
  phone: 24,
  address: 240,
  district: 50,
  zoneLabel: 60,
  itemsText: 1000,
};

function cleanText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

async function sendTelegramAlert(text) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return { configured: false, ok: false };

  const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  const tgData = await tgRes.json();
  return {
    configured: true,
    ok: Boolean(tgRes.ok && tgData.ok),
    error: tgData.ok ? undefined : tgData.description || 'Telegram API error',
  };
}

async function sendResendEmailAlert(subject, text) {
  const apiKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.ALERT_EMAIL_TO || 'shoptrendbox.bd@gmail.com';
  const fromEmail = process.env.RESEND_FROM_EMAIL || 'TREND BOX <onboarding@resend.dev>';
  if (!apiKey) return { configured: false, ok: false };

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject,
      text,
    }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    configured: true,
    ok: Boolean(res.ok),
    error: res.ok ? undefined : data.message || 'Resend API error',
  };
}

async function sendWhatsAppAlert(text) {
  // Option 1: Official Meta WhatsApp Cloud API
  const waToken = process.env.WHATSAPP_CLOUD_TOKEN;
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const waTo = process.env.WHATSAPP_ALERT_TO || process.env.WHATSAPP_ALERT_PHONE || '8801616396889';

  if (waToken && waPhoneId) {
    const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${waToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: waTo.replace(/\D/g, ''),
        type: 'text',
        text: { body: text },
      }),
    });
    const data = await res.json().catch(() => ({}));
    return {
      configured: true,
      provider: 'meta_cloud',
      ok: Boolean(res.ok),
      error: res.ok ? undefined : data?.error?.message || 'WhatsApp Cloud API error',
    };
  }

  // Option 2: CallMeBot Free WhatsApp Alert
  const callMeBotKey = process.env.CALLMEBOT_API_KEY;
  const callMeBotPhone = (process.env.WHATSAPP_ALERT_PHONE || '8801616396889').replace(/\D/g, '');
  if (callMeBotKey && callMeBotPhone) {
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
      callMeBotPhone
    )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(callMeBotKey)}`;
    const res = await fetch(url, { method: 'GET' });
    return {
      configured: true,
      provider: 'callmebot',
      ok: Boolean(res.ok),
      error: res.ok ? undefined : `CallMeBot HTTP ${res.status}`,
    };
  }

  return { configured: false, ok: false };
}

// Best-effort per-instance throttling. For globally consistent protection on
// serverless deployments, configure an external rate limiter at the edge.
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 20;
const requestBuckets = new Map();

function allowRequest(key, now = Date.now()) {
  const current = requestBuckets.get(key);
  if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
    requestBuckets.set(key, { startedAt: now, count: 1 });
    if (requestBuckets.size > 5000) {
      for (const [bucketKey, bucket] of requestBuckets) {
        if (now - bucket.startedAt >= RATE_WINDOW_MS) requestBuckets.delete(bucketKey);
      }
    }
    return true;
  }
  current.count += 1;
  return current.count <= RATE_LIMIT;
}

function normalizeBdPhone(value) {
  let digits = String(value || '').replace(/[\s()-]/g, '');
  if (digits.startsWith('+880')) digits = '0' + digits.slice(4);
  else if (digits.startsWith('880')) digits = '0' + digits.slice(3);
  return digits;
}

function validBdPhone(value) {
  return /^01[3-9]\d{8}$/.test(normalizeBdPhone(value));
}

function validAmount(value) {
  return Number.isInteger(value) && value >= 0 && value <= 2_000_000;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : '';
  const configuredOrigins = (process.env.ALLOWED_ORDER_NOTIFY_ORIGINS || '')
    .split(',').map((item) => item.trim()).filter(Boolean);
  if (configuredOrigins.length && origin && !configuredOrigins.includes(origin)) {
    return res.status(403).json({ ok: false, error: 'Origin not allowed' });
  }

  const forwarded = req.headers?.['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    req.socket?.remoteAddress || 'unknown';
  if (!allowRequest(ip)) {
    return res.status(429).json({ ok: false, error: 'Too many requests. Try again shortly.' });
  }

  const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
  if (contentType && !contentType.includes('application/json')) {
    return res.status(415).json({ ok: false, error: 'Content-Type must be application/json.' });
  }

  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
    if (!body) {
      return res.status(400).json({ ok: false, error: 'Invalid JSON request body.' });
    }

    const orderNumber = cleanText(body.orderNumber, MAX_LEN.orderNumber);
    const customerName = cleanText(body.customerName, MAX_LEN.customerName);
    const phone = normalizeBdPhone(cleanText(body.phone, MAX_LEN.phone));
    const address = cleanText(body.address, MAX_LEN.address);
    const district = cleanText(body.district, MAX_LEN.district);
    const zoneLabel = cleanText(body.zoneLabel, MAX_LEN.zoneLabel);
    const itemsText = cleanText(body.itemsText, MAX_LEN.itemsText);
    const discountBdt = body.discountBdt ?? 0;
    const shippingBdt = body.shippingBdt ?? 0;
    const totalBdt = body.totalBdt;

    if (!orderNumber || !customerName || customerName.length < 2 || !validBdPhone(phone)) {
      return res.status(400).json({ ok: false, error: 'Valid order number, customer name, and Bangladesh mobile number are required.' });
    }
    if (![discountBdt, shippingBdt, totalBdt].every(validAmount)) {
      return res.status(400).json({ ok: false, error: 'Amounts must be non-negative integer BDT values within the allowed range.' });
    }

    const subject = `New TREND BOX Order ${orderNumber} (৳${totalBdt})`;
    const lines = [
      '🛍️ NEW TREND BOX ORDER',
      `Order ID: ${orderNumber}`,
      `👤 ${customerName}`,
      `📞 ${phone}`,
      `📍 ${address || 'N/A'}${district ? `, ${district}` : ''}${zoneLabel ? ` (${zoneLabel})` : ''}`,
      `📦 Items:\n${itemsText || 'N/A'}`,
      discountBdt > 0 ? `🏷️ Combo Discount: -৳${discountBdt}` : null,
      `🚚 Shipping: ৳${shippingBdt}`,
      `💰 Total COD: ৳${totalBdt}`,
    ].filter(Boolean);
    const text = lines.join('\n');

    const [telegram, email, whatsapp] = await Promise.all([
      sendTelegramAlert(text),
      sendResendEmailAlert(subject, text),
      sendWhatsAppAlert(text),
    ]);

    const anyConfigured = telegram.configured || email.configured || whatsapp.configured;
    if (!anyConfigured) {
      return res.status(503).json({
        ok: false,
        error: 'No server notification channels (Telegram, Resend Email, or WhatsApp) are configured.',
      });
    }

    const anySucceeded = telegram.ok || email.ok || whatsapp.ok;
    return res.status(anySucceeded ? 200 : 502).json({
      ok: anySucceeded,
      channels: { telegram, email, whatsapp },
    });
  } catch {
    return res.status(500).json({ ok: false, error: 'Failed to process order notification.' });
  }
}
