import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Load actual src/lib/commerce.ts by stripping TypeScript-only syntax cleanly
function loadCommerceModule() {
  const tsPath = path.join(rootDir, 'src', 'lib', 'commerce.ts');
  let code = fs.readFileSync(tsPath, 'utf8');
  code = code
    .replace(/export\s+type\s+[\s\S]*?;\n/g, '')
    .replace(/export\s+interface\s+\w+\s*\{[\s\S]*?\n\}\n/g, '')
    .replace(/:\s*Record<[^>]+>/g, '')
    .replace(/:\s*OrderPricingSummary/g, '')
    .replace(/:\s*DeliveryZoneId/g, '')
    .replace(/:\s*PriceLineItem\[\]/g, '')
    .replace(/:\s*string\b/g, '')
    .replace(/:\s*(number|boolean)\b/g, '')
    .replace(/\s+as\s+DbOrderStatus/g, '')
    .replace(/export\s+const\s+/g, 'const ')
    .replace(/export\s+function\s+/g, 'function ');

  code += `\nmodule.exports = { DELIVERY_ZONES, formatBDT, normalizeBdPhone, validateBdPhone, calculateOrderPricing, mapDbStatusToLabel, generateIdempotencyKey };`;

  const sandbox = { module: { exports: {} }, crypto: globalThis.crypto };
  vm.runInNewContext(code, sandbox);
  return sandbox.module.exports;
}

const commerce = loadCommerceModule();
const { default: orderNotifyHandler } = await import(path.join(rootDir, 'api', 'order-notify.js'));
const { default: steadfastHandler } = await import(path.join(rootDir, 'api', 'steadfast-book.js'));

function createMockRes() {
  const state = { statusCode: 200, body: null };
  return {
    state,
    status(code) {
      state.statusCode = code;
      return this;
    },
    json(payload) {
      state.body = payload;
      return this;
    },
  };
}

test('calculateOrderPricing: 1 bag Inside Dhaka = ৳650 + ৳70 = ৳720 (no discount)', () => {
  const res = commerce.calculateOrderPricing([{ priceBdt: 650, quantity: 1 }], 'inside_dhaka');
  assert.equal(res.itemCount, 1);
  assert.equal(res.subtotalBdt, 650);
  assert.equal(res.hasComboDiscount, false);
  assert.equal(res.discountBdt, 0);
  assert.equal(res.shippingBdt, 70);
  assert.equal(res.totalBdt, 720);
});

test('calculateOrderPricing: 2 bags Dhaka Sub-Area = ৳1,300 - 10% (৳130) + ৳100 = ৳1,270', () => {
  const res = commerce.calculateOrderPricing(
    [
      { priceBdt: 650, quantity: 1 },
      { priceBdt: 650, quantity: 1 },
    ],
    'dhaka_sub'
  );
  assert.equal(res.itemCount, 2);
  assert.equal(res.subtotalBdt, 1300);
  assert.equal(res.hasComboDiscount, true);
  assert.equal(res.discountBdt, 130);
  assert.equal(res.shippingBdt, 100);
  assert.equal(res.totalBdt, 1270);
});

test('calculateOrderPricing: 3 bags Outside Dhaka = ৳1,950 - ৳195 + ৳130 = ৳1,885', () => {
  const res = commerce.calculateOrderPricing([{ priceBdt: 650, quantity: 3 }], 'outside_dhaka');
  assert.equal(res.itemCount, 3);
  assert.equal(res.subtotalBdt, 1950);
  assert.equal(res.discountBdt, 195);
  assert.equal(res.shippingBdt, 130);
  assert.equal(res.totalBdt, 1885);
});

test('calculateOrderPricing: empty cart charges ৳0 shipping and ৳0 total', () => {
  const res = commerce.calculateOrderPricing([], 'outside_dhaka');
  assert.equal(res.itemCount, 0);
  assert.equal(res.shippingBdt, 0);
  assert.equal(res.totalBdt, 0);
});

test('validateBdPhone & normalizeBdPhone handle BD formats accurately', () => {
  assert.equal(commerce.validateBdPhone('01616396889'), true);
  assert.equal(commerce.validateBdPhone('+880 1616-396889'), true);
  assert.equal(commerce.normalizeBdPhone('+880 1616-396889'), '01616396889');
  assert.equal(commerce.validateBdPhone('01212345678'), false);
  assert.equal(commerce.validateBdPhone('12345'), false);
});

test('mapDbStatusToLabel maps database statuses cleanly', () => {
  assert.equal(commerce.mapDbStatusToLabel('pending_confirmation'), 'Pending Confirmation');
  assert.equal(commerce.mapDbStatusToLabel('in_transit'), 'In Transit');
  assert.equal(commerce.mapDbStatusToLabel('delivered'), 'Delivered');
});

test('generateIdempotencyKey produces distinct keys', () => {
  const k1 = commerce.generateIdempotencyKey();
  const k2 = commerce.generateIdempotencyKey();
  assert.ok(k1.length >= 10);
  assert.notEqual(k1, k2);
});

test('api/order-notify: rejects unsupported methods with 405', async () => {
  const res = createMockRes();
  await orderNotifyHandler({ method: 'PUT', query: {} }, res);
  assert.equal(res.state.statusCode, 405);
  assert.equal(res.state.body.ok, false);
});

test('api/order-notify: returns 503 when Telegram env vars are not set (no hardcoded fallback)', async () => {
  const prevToken = process.env.TELEGRAM_BOT_TOKEN;
  const prevChat = process.env.TELEGRAM_CHAT_ID;
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;

  const res = createMockRes();
  await orderNotifyHandler({ method: 'POST', body: { orderNumber: 'TB-1', customerName: 'Test Customer', phone: '01711111111', discountBdt: 0, shippingBdt: 70, totalBdt: 720 } }, res);
  assert.equal(res.state.statusCode, 503);
  assert.equal(res.state.body.ok, false);

  if (prevToken !== undefined) process.env.TELEGRAM_BOT_TOKEN = prevToken;
  if (prevChat !== undefined) process.env.TELEGRAM_CHAT_ID = prevChat;
});

test('api/order-notify: validates required fields and forwards sanitized payload', async () => {
  process.env.TELEGRAM_BOT_TOKEN = 'dummy-token';
  process.env.TELEGRAM_CHAT_ID = '123456';

  const badRes = createMockRes();
  await orderNotifyHandler({ method: 'POST', body: { orderNumber: 'TB-1' } }, badRes);
  assert.equal(badRes.state.statusCode, 400);

  const origFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedPayload = null;
  globalThis.fetch = async (url, init) => {
    capturedUrl = url;
    capturedPayload = JSON.parse(init.body);
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const okRes = createMockRes();
  await orderNotifyHandler(
    {
      method: 'POST',
      body: {
        orderNumber: 'TB-202612-ABC123',
        customerName: 'Nusrat Jahan',
        phone: '01711111111',
        address: 'House 12, Uttara',
        district: 'Dhaka',
        zoneLabel: 'Inside Dhaka City',
        itemsText: 'Two-Tone Patchwork Bag x2',
        discountBdt: 130,
        shippingBdt: 70,
        totalBdt: 1240,
      },
    },
    okRes
  );

  globalThis.fetch = origFetch;
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;

  assert.equal(okRes.state.statusCode, 200);
  assert.equal(okRes.state.body.ok, true);
  assert.equal(okRes.state.body.channels.telegram.ok, true);
  assert.ok(capturedUrl.includes('botdummy-token/sendMessage'));
  assert.equal(capturedPayload.chat_id, '123456');
  assert.ok(capturedPayload.text.includes('TB-202612-ABC123'));
  assert.ok(capturedPayload.text.includes('1240'));
});

test('api/order-notify: supports CallMeBot WhatsApp and Resend Email channels on POST', async () => {
  process.env.CALLMEBOT_API_KEY = 'cb-key-123';
  process.env.WHATSAPP_ALERT_PHONE = '8801616396889';
  process.env.RESEND_API_KEY = 're_test_123';

  const origFetch = globalThis.fetch;
  const calledUrls = [];
  globalThis.fetch = async (url) => {
    calledUrls.push(String(url));
    return { ok: true, status: 200, json: async () => ({ id: 'ok' }) };
  };

  const res = createMockRes();
  await orderNotifyHandler({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { orderNumber: 'TB-202612-ABC123', customerName: 'Test Customer', phone: '01711111111', totalBdt: 720, shippingBdt: 70, discountBdt: 0 } }, res);

  globalThis.fetch = origFetch;
  delete process.env.CALLMEBOT_API_KEY;
  delete process.env.WHATSAPP_ALERT_PHONE;
  delete process.env.RESEND_API_KEY;

  assert.equal(res.state.statusCode, 200);
  assert.equal(res.state.body.ok, true);
  assert.equal(res.state.body.channels.whatsapp.ok, true);
  assert.equal(res.state.body.channels.email.ok, true);
  assert.ok(calledUrls.some((u) => u.includes('api.callmebot.com/whatsapp.php')));
  assert.ok(calledUrls.some((u) => u.includes('api.resend.com/emails')));
});

test('api/order-notify: blocks GET test trigger and validates BD phone and amount', async () => {
  const getRes = createMockRes();
  await orderNotifyHandler({ method: 'GET', query: { test: '1' }, url: '/api/order-notify?test=1' }, getRes);
  assert.equal(getRes.state.statusCode, 405);

  const badPhone = createMockRes();
  await orderNotifyHandler({ method: 'POST', body: { orderNumber: 'TB-1', customerName: 'Test', phone: '01212345678', totalBdt: 500 } }, badPhone);
  assert.equal(badPhone.state.statusCode, 400);

  const badAmount = createMockRes();
  await orderNotifyHandler({ method: 'POST', body: { orderNumber: 'TB-1', customerName: 'Test', phone: '01711111111', totalBdt: -1 } }, badAmount);
  assert.equal(badAmount.state.statusCode, 400);
});

function loadAdminUtilsModule() {
  const tsPath = path.join(rootDir, 'src', 'lib', 'adminUtils.ts');
  let code = fs.readFileSync(tsPath, 'utf8');
  code = code
    .replace(/export\s+interface\s+\w+\s*\{[\s\S]*?\n\}\n/g, '')
    .replace(/:\s*AdminOrderRow\[\]/g, '')
    .replace(/:\s*AdminDashboardStats/g, '')
    .replace(/:\s*unknown\b/g, '')
    .replace(/:\s*string\b/g, '')
    .replace(/export\s+function\s+/g, 'function ');

  code += `\nmodule.exports = { computeAdminStats, buildOrdersCsv };`;
  const sandbox = { module: { exports: {} } };
  vm.runInNewContext(code, sandbox);
  return sandbox.module.exports;
}

const { computeAdminStats, buildOrdersCsv } = loadAdminUtilsModule();

test('computeAdminStats calculates revenue, pending, delivered, and cancelled counts accurately', () => {
  const stats = computeAdminStats([
    { id: '1', order_number: 'TB-1', customer_name: 'A', phone: '01711111111', shipping_zone_id: 'inside_dhaka', district: 'Dhaka', street_address: 'Uttara', subtotal_bdt: 650, shipping_bdt: 70, total_bdt: 720, order_status: 'pending_confirmation' },
    { id: '2', order_number: 'TB-2', customer_name: 'B', phone: '01711111112', shipping_zone_id: 'inside_dhaka', district: 'Dhaka', street_address: 'Banani', subtotal_bdt: 1300, discount_bdt: 130, shipping_bdt: 70, total_bdt: 1240, order_status: 'delivered' },
    { id: '3', order_number: 'TB-3', customer_name: 'C', phone: '01711111113', shipping_zone_id: 'outside_dhaka', district: 'Sylhet', street_address: 'Zindabazar', subtotal_bdt: 650, shipping_bdt: 130, total_bdt: 780, order_status: 'cancelled' },
  ]);

  assert.equal(stats.totalOrders, 3);
  assert.equal(stats.totalRevenueBdt, 1960);
  assert.equal(stats.pendingOrders, 1);
  assert.equal(stats.deliveredOrders, 1);
  assert.equal(stats.cancelledOrders, 1);
});

test('buildOrdersCsv formats CSV rows and neutralizes spreadsheet formula injection', () => {
  const csv = buildOrdersCsv([
    {
      id: '1',
      order_number: 'TB-2026-999',
      created_at: '2026-12-14',
      customer_name: '=CMD("calc")',
      phone: '+8801711111111',
      district: 'Dhaka',
      street_address: 'House 10, "Block B"',
      shipping_zone_id: 'inside_dhaka',
      subtotal_bdt: 650,
      discount_bdt: 0,
      shipping_bdt: 70,
      total_bdt: 720,
      order_status: 'confirmed',
    },
  ]);

  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('Order Number,Date,Customer Name'));
  assert.ok(lines[1].includes("'=CMD"));
  assert.ok(lines[1].includes("'+8801711111111"));
  assert.ok(lines[1].includes('"House 10, ""Block B"""'));
});

test('api/steadfast-book: rejects non-POST methods with 405', async () => {
  const res = createMockRes();
  await steadfastHandler({ method: 'GET' }, res);
  assert.equal(res.state.statusCode, 405);
});

test('api/steadfast-book: returns 503 when Steadfast credentials are missing', async () => {
  delete process.env.STEADFAST_API_KEY;
  delete process.env.STEADFAST_SECRET_KEY;
  const res = createMockRes();
  await steadfastHandler({ method: 'POST', headers: {}, body: {} }, res);
  assert.equal(res.state.statusCode, 503);
});

test('api/steadfast-book: rejects unauthenticated callers with 401', async () => {
  process.env.STEADFAST_API_KEY = 'sf-key';
  process.env.STEADFAST_SECRET_KEY = 'sf-secret';
  const res = createMockRes();
  await steadfastHandler({ method: 'POST', headers: {}, body: {} }, res);
  delete process.env.STEADFAST_API_KEY;
  delete process.env.STEADFAST_SECRET_KEY;
  assert.equal(res.state.statusCode, 401);
});

test('api/steadfast-book: verifies admin JWT and creates Steadfast consignment', async () => {
  process.env.STEADFAST_API_KEY = 'sf-key';
  process.env.STEADFAST_SECRET_KEY = 'sf-secret';
  process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
  process.env.VITE_SUPABASE_ANON_KEY = 'anon-key';

  const origFetch = globalThis.fetch;
  let sfPayload = null;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('/auth/v1/user')) {
      return { ok: true, status: 200, json: async () => ({ id: 'admin-uuid-1' }) };
    }
    if (u.includes('/rest/v1/admin_users')) {
      return { ok: true, status: 200, json: async () => [{ user_id: 'admin-uuid-1' }] };
    }
    if (u.includes('portal.packzy.com/api/v1/create_order')) {
      sfPayload = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 200,
          consignment: {
            consignment_id: 987654,
            invoice: 'TB-202612-001',
            tracking_code: 'SFTRACK99',
            status: 'in_review',
          },
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const res = createMockRes();
  await steadfastHandler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer valid-admin-jwt' },
      body: {
        orderNumber: 'TB-202612-001',
        customerName: 'Nusrat Jahan',
        phone: '+8801712345678',
        address: 'House 12, Uttara, Dhaka',
        totalBdt: 1240,
      },
    },
    res
  );

  globalThis.fetch = origFetch;
  delete process.env.STEADFAST_API_KEY;
  delete process.env.STEADFAST_SECRET_KEY;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;

  assert.equal(res.state.statusCode, 200);
  assert.equal(res.state.body.ok, true);
  assert.equal(res.state.body.tracking_code, 'SFTRACK99');
  assert.equal(res.state.body.consignment_id, '987654');
  assert.equal(sfPayload.recipient_phone, '01712345678');
  assert.equal(sfPayload.cod_amount, 1240);
});
