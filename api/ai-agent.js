const SITE_URL = (process.env.VITE_SITE_URL || 'https://trend-box-green.vercel.app').replace(/\/+$/, '');
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();

const FALLBACK_CATALOG = [
  {
    sku: 'TB-BAG-PW-BRN',
    productName: 'Two-Tone Patchwork Crossbody & Top-Handle Bag',
    color: 'Coffee Brown',
    priceBdt: 650,
    stock: 15,
    imageUrl: `${SITE_URL}/images/bag_pw_brown.jpg`,
  },
  {
    sku: 'TB-BAG-PW-BLU',
    productName: 'Two-Tone Patchwork Crossbody & Top-Handle Bag',
    color: 'Glacier Blue',
    priceBdt: 650,
    stock: 12,
    imageUrl: `${SITE_URL}/images/bag_pw_blue.jpg`,
  },
  {
    sku: 'TB-BAG-PW-BLK',
    productName: 'Two-Tone Patchwork Crossbody & Top-Handle Bag',
    color: 'Classic Black',
    priceBdt: 650,
    stock: 14,
    imageUrl: `${SITE_URL}/images/bag_pw_black.jpg`,
  },
  {
    sku: 'TB-BAG-PW-WHT',
    productName: 'Two-Tone Patchwork Crossbody & Top-Handle Bag',
    color: 'Ivory White',
    priceBdt: 650,
    stock: 10,
    imageUrl: `${SITE_URL}/images/bag_pw_white.jpg`,
  },
  {
    sku: 'TB-BAG-FB-KHK',
    productName: 'Mini Saddle Crossbody Bag (with Fur Ball Charm)',
    color: 'Khaki',
    priceBdt: 650,
    stock: 15,
    imageUrl: `${SITE_URL}/images/bag_fb_khaki.jpg`,
  },
  {
    sku: 'TB-BAG-FB-BRN',
    productName: 'Mini Saddle Crossbody Bag (with Fur Ball Charm)',
    color: 'Brown',
    priceBdt: 650,
    stock: 10,
    imageUrl: `${SITE_URL}/images/bag_pw_brown_alt.jpg`,
  },
  {
    sku: 'TB-BAG-FB-BLK',
    productName: 'Mini Saddle Crossbody Bag (with Fur Ball Charm)',
    color: 'Black',
    priceBdt: 650,
    stock: 12,
    imageUrl: `${SITE_URL}/images/bag_pw_black.jpg`,
  },
  {
    sku: 'TB-BAG-FB-WHT',
    productName: 'Mini Saddle Crossbody Bag (with Fur Ball Charm)',
    color: 'White',
    priceBdt: 650,
    stock: 8,
    imageUrl: `${SITE_URL}/images/bag_pw_white.jpg`,
  },
];

export function getCleanSupabaseConfig() {
  const rawUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const urlMatch = rawUrl.match(/https:\/\/[a-zA-Z0-9-]+\.supabase\.co/);
  const supabaseUrl = (urlMatch ? urlMatch[0] : rawUrl).replace(/\/+$/, '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { supabaseUrl, anonKey, serviceKey };
}

function cleanText(value, maxLen = 1000) {
  return String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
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

async function verifyAdminSession(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing admin authorization token.' };
  }
  const token = authHeader.slice(7).trim();
  const { supabaseUrl, anonKey } = getCleanSupabaseConfig();
  if (!supabaseUrl || !anonKey) {
    return { ok: false, status: 503, error: 'Supabase environment variables are not configured.' };
  }

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return { ok: false, status: 401, error: 'Admin session expired or invalid.' };
  const user = await userRes.json();
  if (!user?.id) return { ok: false, status: 401, error: 'Unable to verify admin user.' };

  const adminRes = await fetch(
    `${supabaseUrl}/rest/v1/admin_users?user_id=eq.${encodeURIComponent(user.id)}&select=user_id`,
    { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } }
  );
  const rows = adminRes.ok ? await adminRes.json() : [];
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, status: 403, error: 'Forbidden: account is not an authorized TREND BOX admin.' };
  }
  return { ok: true, userId: user.id };
}

async function loadLiveCatalogAndSettings() {
  const { supabaseUrl, serviceKey, anonKey } = getCleanSupabaseConfig();
  const key = serviceKey || anonKey;
  if (!supabaseUrl || !key) {
    return { catalog: FALLBACK_CATALOG, settings: null };
  }

  let catalog = FALLBACK_CATALOG;
  let settings = null;

  try {
    const [varRes, setRes] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/product_variants?select=id,sku,color_name,price_bdt,stock_qty,image_url,products(id,name,is_active)`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } }
      ),
      serviceKey
        ? fetch(`${supabaseUrl}/rest/v1/ai_agent_settings?id=eq.1&select=*`, {
            headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          })
        : Promise.resolve(null),
    ]);

    if (varRes.ok) {
      const rows = await varRes.json();
      if (Array.isArray(rows) && rows.length > 0) {
        const mapped = rows
          .filter((r) => r.products && r.products.is_active !== false)
          .map((r) => ({
            productId: r.products.id,
            variantId: r.id,
            sku: r.sku,
            productName: r.products.name,
            color: r.color_name,
            priceBdt: r.price_bdt,
            stock: r.stock_qty,
            imageUrl: r.image_url?.startsWith('http') ? r.image_url : `${SITE_URL}${r.image_url || ''}`,
          }));
        if (mapped.length > 0) catalog = mapped;
      }
    }

    if (setRes && setRes.ok) {
      const sRows = await setRes.json();
      if (Array.isArray(sRows) && sRows[0]) settings = sRows[0];
    }
  } catch {
    // Fallback gracefully to static catalog
  }

  return { catalog, settings };
}

async function createOrderFromAi({ customerName, phone, address, district, items, catalog }) {
  const { supabaseUrl, serviceKey } = getCleanSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return { created: false, reason: 'SUPABASE_SERVICE_ROLE_KEY not configured for auto-order saving.' };
  }

  const normalizedPhone = normalizeBdPhone(phone);
  if (!validBdPhone(normalizedPhone)) {
    return { created: false, reason: 'Invalid BD phone number.' };
  }

  const resolvedItems = (Array.isArray(items) ? items : [])
    .map((it) => {
      const match = catalog.find((c) => c.sku === it.sku) || catalog[0];
      const qty = Math.max(1, Math.min(10, Math.round(Number(it.qty) || 1)));
      return { ...match, qty };
    })
    .filter((it) => it.productId && it.variantId);

  if (resolvedItems.length === 0) {
    return { created: false, reason: 'Product IDs not linked from Supabase.' };
  }

  const totalQty = resolvedItems.reduce((sum, i) => sum + i.qty, 0);
  const subtotalBdt = resolvedItems.reduce((sum, i) => sum + i.priceBdt * i.qty, 0);
  const discountBdt = totalQty >= 2 ? Math.round(subtotalBdt * 0.1) : 0;
  const isDhaka = /dhaka/i.test(`${district} ${address}`);
  const shippingZoneId = isDhaka ? 'inside_dhaka' : 'outside_dhaka';
  const shippingBdt = isDhaka ? 70 : 130;
  const totalBdt = subtotalBdt - discountBdt + shippingBdt;
  const orderNumber = `TB-${Date.now().toString().slice(-6)}`;

  const orderRes = await fetch(`${supabaseUrl}/rest/v1/orders`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      order_number: orderNumber,
      customer_name: cleanText(customerName, 80),
      phone: normalizedPhone,
      shipping_zone_id: shippingZoneId,
      district: cleanText(district || (isDhaka ? 'Dhaka' : 'Outside Dhaka'), 50),
      street_address: cleanText(address, 240),
      delivery_note: 'Auto-captured by TREND BOX AI Seller Agent',
      subtotal_bdt: subtotalBdt,
      discount_bdt: discountBdt,
      shipping_bdt: shippingBdt,
      total_bdt: totalBdt,
      payment_method: 'cod',
      payment_status: 'pending',
      order_status: 'pending_confirmation',
    }),
  });

  if (!orderRes.ok) {
    const errText = await orderRes.text();
    return { created: false, reason: errText };
  }
  const [orderRow] = await orderRes.json();

  await fetch(`${supabaseUrl}/rest/v1/order_items`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(
      resolvedItems.map((it) => ({
        order_id: orderRow.id,
        product_id: it.productId,
        variant_id: it.variantId,
        sku: it.sku,
        product_name: it.productName,
        color_name: it.color,
        quantity: it.qty,
        unit_price_bdt: it.priceBdt,
        line_total_bdt: it.priceBdt * it.qty,
      }))
    ),
  });

  // Best-effort Telegram alert
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (botToken && chatId) {
    const summary = resolvedItems.map((i) => `${i.productName} (${i.color}) x${i.qty}`).join(', ');
    fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `🤖 AI Order Captured!\nOrder: ${orderNumber}\nName: ${customerName}\nPhone: ${normalizedPhone}\nAddress: ${address}\nItems: ${summary}\nTotal COD: ৳${totalBdt}`,
      }),
    }).catch(() => {});
  }

  return { created: true, orderNumber, totalBdt };
}

export async function runAiSellerAgent({
  userMessage,
  history = [],
  customInstructions = '',
  persistOrder = true,
}) {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const { catalog, settings } = await loadLiveCatalogAndSettings();

  if (!geminiKey) {
    return {
      ok: true,
      reply:
        'Assalamu Alaikum! TREND BOX-e apnake shagotom. Amader sob ladies bag ৳650 kore, ar 2+ bag nile 10% combo discount! (Note: Vercel-e GEMINI_API_KEY set korle AI smartly reply o auto-order nite parbe.)',
      matchedSku: catalog[0]?.sku || null,
      imageUrl: catalog[0]?.imageUrl || null,
      orderCreated: null,
    };
  }

  const rules =
    customInstructions ||
    settings?.tone_instructions ||
    'Reply warmly in natural Bangla or Banglish matching the customer. Keep replies concise (2-4 lines).';

  const catalogSummary = catalog
    .map(
      (c) =>
        `- SKU: ${c.sku} | ${c.productName} (${c.color}) | Price: ৳${c.priceBdt} | Stock: ${c.stock}`
    )
    .join('\n');

  const systemPrompt = `You are "${settings?.bot_name || 'TREND BOX Assistant'}", the friendly AI Seller Agent for TREND BOX (Bangladesh ladies' bag store, Uttara, Dhaka-1230, Phone: +880 1616-396889, Website: ${SITE_URL}).

LIVE CATALOG:
${catalogSummary}

POLICIES:
- All bags are ৳650 each.
- Automatic 10% Combo Discount when ordering 2 or more bags.
- Cash on Delivery (COD) all over Bangladesh: Inside Dhaka ৳70 (24-48h), Outside Dhaka ৳130 (48-72h).
- Custom Instructions: ${rules}

OUTPUT FORMAT (STRICT JSON ONLY, no markdown fences):
{
  "reply": "Your helpful reply in Bangla or Banglish matching the customer's language",
  "matched_sku": "Exact SKU from catalog if discussing/showing a specific bag, else null",
  "order_ready": false,
  "order": {
    "customer_name": "",
    "phone": "",
    "address": "",
    "district": "",
    "items": [{ "sku": "TB-BAG-PW-BRN", "qty": 1 }]
  }
}
Set "order_ready": true ONLY when the customer has explicitly confirmed they want to order AND provided their Name, valid 11-digit BD Phone (01XXXXXXXXX), and full Delivery Address.`;

  const contents = [
    ...history.slice(-8).map((m) => ({
      role: m.sender === 'customer' ? 'user' : 'model',
      parts: [{ text: String(m.message_text || m.text || '') }],
    })),
    { role: 'user', parts: [{ text: cleanText(userMessage, 800) }] },
  ];

  const aiRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
      geminiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!aiRes.ok) {
    const errBody = await aiRes.text();
    throw new Error(`Gemini API error (${aiRes.status}): ${errBody.slice(0, 200)}`);
  }

  const aiData = await aiRes.json();
  const rawText = aiData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  let parsed = {};
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = { reply: rawText };
  }

  const matchedItem = catalog.find((c) => c.sku === parsed.matched_sku) || null;
  let orderCreated = null;

  if (persistOrder && parsed.order_ready && parsed.order?.phone && parsed.order?.address) {
    orderCreated = await createOrderFromAi({
      customerName: parsed.order.customer_name || 'Facebook/WhatsApp Customer',
      phone: parsed.order.phone,
      address: parsed.order.address,
      district: parsed.order.district || '',
      items: parsed.order.items || (matchedItem ? [{ sku: matchedItem.sku, qty: 1 }] : []),
      catalog,
    });
  }

  return {
    ok: true,
    reply: String(parsed.reply || 'Ji apu, kivabe shahajjo korte pari?'),
    matchedSku: matchedItem?.sku || null,
    imageUrl: matchedItem?.imageUrl || null,
    orderCreated,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const authCheck = await verifyAdminSession(req.headers?.authorization || req.headers?.Authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ ok: false, error: authCheck.error });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const message = cleanText(body.message, 800);
    if (!message) {
      return res.status(400).json({ ok: false, error: 'Message is required.' });
    }

    const result = await runAiSellerAgent({
      userMessage: message,
      history: Array.isArray(body.history) ? body.history : [],
      customInstructions: cleanText(body.customInstructions || '', 1000),
      persistOrder: Boolean(body.persistOrder),
    });

    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'AI agent failed.' });
  }
}
