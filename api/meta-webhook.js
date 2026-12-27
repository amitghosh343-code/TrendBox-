import crypto from 'node:crypto';
import { getCleanSupabaseConfig, runAiSellerAgent } from './ai-agent.js';

function verifyMetaSignature(req) {
  const appSecret = (process.env.META_APP_SECRET || '').trim();
  if (!appSecret) return true;
  const sig = req.headers['x-hub-signature-256'];
  if (!sig || typeof sig !== 'string') return false;
  const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

async function supabaseRest(path, method = 'GET', body = null) {
  const { supabaseUrl, serviceKey } = getCleanSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    console.error('[meta-webhook] Missing Supabase URL or SUPABASE_SERVICE_ROLE_KEY');
    return null;
  }

  const headers = {
    apikey: serviceKey,
    'Content-Type': 'application/json',
    Prefer: method === 'POST' ? 'return=representation,resolution=merge-duplicates' : 'return=representation',
  };
  if (!serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }

  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(`[meta-webhook] Supabase ${method} ${path} failed (${res.status}):`, errText.slice(0, 300));
    return null;
  }
  return res.json().catch(() => null);
}

async function sendMessengerReply(psid, text, imageUrl) {
  const pageToken = (process.env.META_PAGE_ACCESS_TOKEN || '').trim();
  if (!pageToken || !psid) {
    console.error('[meta-webhook] Missing META_PAGE_ACCESS_TOKEN or psid');
    return;
  }

  const textRes = await fetch(`https://graph.facebook.com/v20.0/me/messages?access_token=${encodeURIComponent(pageToken)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipient: { id: psid },
      messaging_type: 'RESPONSE',
      message: { text },
    }),
  });
  if (!textRes.ok) {
    const errText = await textRes.text().catch(() => '');
    console.error(`[meta-webhook] Messenger text reply failed (${textRes.status}):`, errText.slice(0, 300));
  }

  if (imageUrl) {
    const imgRes = await fetch(`https://graph.facebook.com/v20.0/me/messages?access_token=${encodeURIComponent(pageToken)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: psid },
        messaging_type: 'RESPONSE',
        message: {
          attachment: {
            type: 'image',
            payload: { url: imageUrl, is_reusable: true },
          },
        },
      }),
    });
    if (!imgRes.ok) {
      const errText = await imgRes.text().catch(() => '');
      console.error(`[meta-webhook] Messenger image reply failed (${imgRes.status}):`, errText.slice(0, 300));
    }
  }
}

async function sendWhatsAppReply(toPhone, text, imageUrl) {
  const waToken = (process.env.WHATSAPP_CLOUD_TOKEN || '').trim();
  const waPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  if (!waToken || !waPhoneId || !toPhone) return;

  await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${waToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: toPhone,
      type: 'text',
      text: { body: text },
    }),
  });

  if (imageUrl) {
    await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${waToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toPhone,
        type: 'image',
        image: { link: imageUrl },
      }),
    });
  }
}

async function handleIncomingMessage({ channel, externalUserId, customerName, customerPhone, text }) {
  if (!text || !externalUserId) return;

  // 1. Upsert conversation
  const convRows = await supabaseRest(
    'chat_conversations?on_conflict=channel,external_user_id',
    'POST',
    {
      channel,
      external_user_id: externalUserId,
      ...(customerName ? { customer_name: customerName } : {}),
      ...(customerPhone ? { customer_phone: customerPhone } : {}),
      last_message: text.slice(0, 300),
      last_message_at: new Date().toISOString(),
    }
  );
  const conv = Array.isArray(convRows) ? convRows[0] : null;

  if (conv?.id) {
    await supabaseRest('chat_messages', 'POST', {
      conversation_id: conv.id,
      sender: 'customer',
      message_text: text,
    });
  }

  // 2. Check global AI toggle & per-conversation pause
  const settingsRows = await supabaseRest('ai_agent_settings?id=eq.1&select=ai_enabled,tone_instructions');
  const globalAiEnabled = settingsRows?.[0]?.ai_enabled ?? true;
  if (!globalAiEnabled || conv?.ai_paused) {
    return;
  }

  // 3. Load recent history
  let history = [];
  if (conv?.id) {
    const msgs = await supabaseRest(
      `chat_messages?conversation_id=eq.${conv.id}&order=created_at.desc&limit=8`
    );
    if (Array.isArray(msgs)) history = msgs.reverse();
  }

  // 4. Run AI Seller Agent
  const aiResult = await runAiSellerAgent({
    userMessage: text,
    history,
    customInstructions: settingsRows?.[0]?.tone_instructions || '',
    persistOrder: true,
  });

  if (!aiResult?.reply) return;

  const finalReply = aiResult.orderCreated?.created
    ? `${aiResult.reply}\n\n✅ Order Confirmed: #${aiResult.orderCreated.orderNumber} (Total COD: ৳${aiResult.orderCreated.totalBdt})`
    : aiResult.reply;

  // 5. Log AI reply
  if (conv?.id) {
    await supabaseRest('chat_messages', 'POST', {
      conversation_id: conv.id,
      sender: 'ai',
      message_text: finalReply,
      image_url: aiResult.imageUrl || null,
    });
    await supabaseRest(`chat_conversations?id=eq.${conv.id}`, 'PATCH', {
      last_message: finalReply.slice(0, 300),
      last_message_at: new Date().toISOString(),
    });
  }

  // 6. Send reply back to Meta channel
  if (channel === 'messenger') {
    await sendMessengerReply(externalUserId, finalReply, aiResult.imageUrl);
  } else if (channel === 'whatsapp') {
    await sendWhatsAppReply(externalUserId, finalReply, aiResult.imageUrl);
  }
}

export default async function handler(req, res) {
  // Meta Webhook Verification (GET)
  if (req.method === 'GET') {
    const mode = req.query?.['hub.mode'];
    const token = req.query?.['hub.verify_token'];
    const challenge = req.query?.['hub.challenge'];
    const expectedToken = (process.env.META_VERIFY_TOKEN || 'trendbox_meta_verify_2026').trim();

    if (mode === 'subscribe' && token === expectedToken) {
      return res.status(200).send(String(challenge || ''));
    }
    return res.status(403).json({ ok: false, error: 'Webhook verification failed.' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  if (!verifyMetaSignature(req)) {
    return res.status(401).json({ ok: false, error: 'Invalid Meta signature.' });
  }

  const payload = req.body && typeof req.body === 'object' ? req.body : {};

  try {
    // Facebook Messenger Events
    if (payload.object === 'page' && Array.isArray(payload.entry)) {
      for (const entry of payload.entry) {
        const events = Array.isArray(entry.messaging) ? entry.messaging : [];
        for (const ev of events) {
          if (ev.message && !ev.message.is_echo && ev.message.text && ev.sender?.id) {
            await handleIncomingMessage({
              channel: 'messenger',
              externalUserId: String(ev.sender.id),
              text: String(ev.message.text),
            });
          }
        }
      }
      return res.status(200).send('EVENT_RECEIVED');
    }

    // WhatsApp Business Cloud API Events
    if (payload.object === 'whatsapp_business_account' && Array.isArray(payload.entry)) {
      for (const entry of payload.entry) {
        const changes = Array.isArray(entry.changes) ? entry.changes : [];
        for (const ch of changes) {
          const val = ch.value || {};
          const messages = Array.isArray(val.messages) ? val.messages : [];
          const contactName = val.contacts?.[0]?.profile?.name || '';
          for (const msg of messages) {
            if (msg.type === 'text' && msg.text?.body && msg.from) {
              await handleIncomingMessage({
                channel: 'whatsapp',
                externalUserId: String(msg.from),
                customerName: contactName,
                customerPhone: String(msg.from),
                text: String(msg.text.body),
              });
            }
          }
        }
      }
      return res.status(200).send('EVENT_RECEIVED');
    }

    return res.status(200).send('IGNORED');
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Webhook processing error.' });
  }
}
