const PACKZY_BASE_URL = 'https://portal.packzy.com/api/v1';

function cleanText(value, maxLen) {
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
  if (!token) {
    return { ok: false, status: 401, error: 'Invalid authorization token.' };
  }

  const rawSupabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const urlMatch = rawSupabaseUrl.match(/https:\/\/[a-zA-Z0-9-]+\.supabase\.co/);
  const supabaseUrl = (urlMatch ? urlMatch[0] : rawSupabaseUrl).replace(/\/+$/, '');
  const supabaseAnonKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return { ok: false, status: 503, error: 'Supabase environment variables are not configured on the server.' };
  }

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!userRes.ok) {
    return { ok: false, status: 401, error: 'Admin session expired or invalid. Please sign in again.' };
  }
  const user = await userRes.json();
  if (!user || !user.id) {
    return { ok: false, status: 401, error: 'Unable to verify admin user.' };
  }

  const adminRes = await fetch(
    `${supabaseUrl}/rest/v1/admin_users?user_id=eq.${encodeURIComponent(user.id)}&select=user_id`,
    {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (!adminRes.ok) {
    return { ok: false, status: 403, error: 'Could not verify admin privileges.' };
  }
  const rows = await adminRes.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, status: 403, error: 'Forbidden: account is not an authorized TREND BOX admin.' };
  }

  return { ok: true, userId: user.id };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const apiKey = (process.env.STEADFAST_API_KEY || '').trim();
  const secretKey = (process.env.STEADFAST_SECRET_KEY || '').trim();
  if (!apiKey || !secretKey) {
    return res.status(503).json({
      ok: false,
      error: 'STEADFAST_API_KEY and STEADFAST_SECRET_KEY are not configured in Vercel Environment Variables.',
    });
  }

  try {
    const authCheck = await verifyAdminSession(req.headers?.authorization || req.headers?.Authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ ok: false, error: authCheck.error });
    }

    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const action = body.action === 'balance' ? 'balance' : 'create_order';

    if (action === 'balance') {
      const balRes = await fetch(`${PACKZY_BASE_URL}/get_balance`, {
        method: 'GET',
        headers: {
          'Api-Key': apiKey,
          'Secret-Key': secretKey,
          'Content-Type': 'application/json',
        },
      });
      const balData = await balRes.json().catch(() => ({}));
      if (!balRes.ok || (balData.status && balData.status !== 200)) {
        return res.status(502).json({
          ok: false,
          error: balData.message || `Steadfast balance check failed (${balRes.status}).`,
        });
      }
      return res.status(200).json({
        ok: true,
        current_balance: balData.current_balance ?? 0,
      });
    }

    const invoice = cleanText(body.orderNumber || body.invoice, 64);
    const recipientName = cleanText(body.customerName || body.recipient_name, 100);
    const recipientPhone = normalizeBdPhone(cleanText(body.phone || body.recipient_phone, 24));
    const recipientAddress = cleanText(body.address || body.recipient_address, 250);
    const codAmount = Math.round(Number(body.totalBdt ?? body.cod_amount));
    const note = cleanText(body.note, 480);

    if (!invoice || !recipientName || !validBdPhone(recipientPhone) || !recipientAddress) {
      return res.status(400).json({
        ok: false,
        error: 'Valid invoice/orderNumber, recipient_name, 11-digit BD phone, and address are required.',
      });
    }
    if (!Number.isInteger(codAmount) || codAmount < 0 || codAmount > 2_000_000) {
      return res.status(400).json({
        ok: false,
        error: 'cod_amount must be a valid non-negative BDT integer.',
      });
    }

    const sfRes = await fetch(`${PACKZY_BASE_URL}/create_order`, {
      method: 'POST',
      headers: {
        'Api-Key': apiKey,
        'Secret-Key': secretKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        invoice,
        recipient_name: recipientName,
        recipient_phone: recipientPhone,
        recipient_address: recipientAddress,
        cod_amount: codAmount,
        ...(note ? { note } : {}),
      }),
    });

    const sfData = await sfRes.json().catch(() => ({}));
    if (!sfRes.ok || (sfData.status && sfData.status !== 200) || !sfData.consignment) {
      return res.status(502).json({
        ok: false,
        error: sfData.message || `Steadfast booking failed (${sfRes.status}).`,
        details: sfData.errors || null,
      });
    }

    return res.status(200).json({
      ok: true,
      consignment_id: String(sfData.consignment.consignment_id || ''),
      tracking_code: String(sfData.consignment.tracking_code || ''),
      invoice: String(sfData.consignment.invoice || invoice),
      status: String(sfData.consignment.status || 'in_review'),
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Internal error communicating with Steadfast.',
    });
  }
}
