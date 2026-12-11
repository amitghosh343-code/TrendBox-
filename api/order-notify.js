export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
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

    const botToken =
      process.env.TELEGRAM_BOT_TOKEN ||
      '9165301042:AAFKtFOgY__H4nwvadMIczaAvXsefd_d9lc';
    const chatId = process.env.TELEGRAM_CHAT_ID || '7870308254';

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

    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join('\n'),
      }),
    });

    const tgData = await tgRes.json();
    return res.status(200).json({ ok: Boolean(tgData.ok), description: tgData.description || null });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err) });
  }
}
