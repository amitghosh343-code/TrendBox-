export default async function handler(req, res) {
  const isTest = req.method === 'GET' && req.query && req.query.test === '1';
  if (req.method !== 'POST' && !isTest) {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const botToken =
      process.env.TELEGRAM_BOT_TOKEN ||
      '9116463352:AAErjrP4LsJqXMjDnpKUENJX5bEpJnIZ9JI';
    const chatId = process.env.TELEGRAM_CHAT_ID || '7870308254';

    let text = '✅ TREND BOX Telegram Alert Test Successful!';
    if (!isTest) {
      const {
        orderNumber,
        customerName,
        phone,
        address,
        district,
        zoneLabel,
        itemsText,
        discountBdt,
        shippingBdt,
        totalBdt,
      } = req.body || {};

      const lines = [
        '🛍️ NEW TREND BOX ORDER',
        `Order ID: ${orderNumber || 'N/A'}`,
        `👤 ${customerName || ''}`,
        `📞 ${phone || ''}`,
        `📍 ${address || ''}, ${district || ''} (${zoneLabel || ''})`,
        `📦 Items:\n${itemsText || ''}`,
        Number(discountBdt) > 0 ? `🏷️ 10% Combo Discount: -৳${discountBdt}` : null,
        `🚚 Shipping: ৳${shippingBdt || 0}`,
        `💰 Total COD: ৳${totalBdt || 0}`,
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
    return res.status(200).json({ ok: Boolean(tgData.ok), telegram: tgData });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err) });
  }
}
