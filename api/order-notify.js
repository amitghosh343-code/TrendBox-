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

export default async function handler(req, res) {
  const isTest = req.method === 'GET' && ((req.query && req.query.test === '1') || (typeof req.url === 'string' && req.url.includes('test=1')));
  if (req.method !== 'POST' && !isTest) {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) {
    return res.status(503).json({
      ok: false,
      error: 'Telegram notification service is not configured on the server.',
    });
  }

  try {
    let text = '✅ TREND BOX Telegram Alert Test Successful!';

    if (!isTest) {
      const body = req.body && typeof req.body === 'object' ? req.body : null;
      if (!body) {
        return res.status(400).json({ ok: false, error: 'Invalid JSON request body.' });
      }

      const orderNumber = cleanText(body.orderNumber, MAX_LEN.orderNumber);
      const customerName = cleanText(body.customerName, MAX_LEN.customerName);
      const phone = cleanText(body.phone, MAX_LEN.phone);
      const address = cleanText(body.address, MAX_LEN.address);
      const district = cleanText(body.district, MAX_LEN.district);
      const zoneLabel = cleanText(body.zoneLabel, MAX_LEN.zoneLabel);
      const itemsText = cleanText(body.itemsText, MAX_LEN.itemsText);
      const discountBdt = Math.max(0, Math.round(Number(body.discountBdt) || 0));
      const shippingBdt = Math.max(0, Math.round(Number(body.shippingBdt) || 0));
      const totalBdt = Math.max(0, Math.round(Number(body.totalBdt) || 0));

      if (!orderNumber || !customerName || !phone) {
        return res.status(400).json({
          ok: false,
          error: 'orderNumber, customerName, and phone are required.',
        });
      }

      const lines = [
        '🛍️ NEW TREND BOX ORDER',
        `Order ID: ${orderNumber}`,
        `👤 ${customerName}`,
        `📞 ${phone}`,
        `📍 ${address || 'N/A'}${district ? `, ${district}` : ''}${zoneLabel ? ` (${zoneLabel})` : ''}`,
        `📦 Items:\n${itemsText || 'N/A'}`,
        discountBdt > 0 ? `🏷️ 10% Combo Discount: -৳${discountBdt}` : null,
        `🚚 Shipping: ৳${shippingBdt}`,
        `💰 Total COD: ৳${totalBdt}`,
      ].filter(Boolean);
      text = lines.join('\n');
    }

    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
      }),
    });

    const tgData = await tgRes.json();
    if (!tgRes.ok || !tgData.ok) {
      return res.status(502).json({
        ok: false,
        error: tgData.description || 'Upstream Telegram API error.',
      });
    }

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: 'Failed to process order notification.' });
  }
}
