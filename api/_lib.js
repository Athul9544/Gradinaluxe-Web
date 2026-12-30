/* Shared server-side helpers for Gradina checkout (Vercel serverless functions). */
const crypto = require('crypto');

const SHIPROCKET_BASE = 'https://apiv2.shiprocket.in/v1/external';
const RAZORPAY_BASE = 'https://api.razorpay.com/v1';

/* Trusted product catalogue used for pricing + Shiprocket item data.
   Override with the PRODUCT_CATALOG_JSON environment variable when products change.
   Each entry: name, price (INR), sku, hsn, tax (%), weight (kg), length/breadth/height (cm). */
const DEFAULT_CATALOG = {
  'softra-facial-tissue': {
    name: 'Gradina Facial Tissue Box', price: 120, sku: 'GRD-FT-01',
    hsn: '4818', tax: 0, weight: 0.35, length: 20, breadth: 12, height: 8
  },
  'softra-toilet-roll': {
    name: 'Gradina Facial Tissue Box', price: 120, sku: 'GRD-TR-01',
    hsn: '4818', tax: 0, weight: 0.45, length: 20, breadth: 12, height: 12
  }
};

function getCatalog() {
  try {
    if (process.env.PRODUCT_CATALOG_JSON) {
      const parsed = JSON.parse(process.env.PRODUCT_CATALOG_JSON);
      if (parsed && typeof parsed === 'object' && Object.keys(parsed).length) return parsed;
    }
  } catch (e) {}
  return DEFAULT_CATALOG;
}

function getConfig() {
  return {
    shiprocketEmail: (process.env.SHIPROCKET_EMAIL || '').trim(),
    shiprocketPassword: (process.env.SHIPROCKET_PASSWORD || '').trim(),
    pickupLocation: (process.env.SHIPROCKET_PICKUP_LOCATION || '').trim(),
    razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
    razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
    signingSecret: (process.env.ORDER_SIGNING_SECRET || '').trim() || 'gradina-local-dev-secret-change-in-vercel',
    shippingFee: Math.max(0, Number(process.env.SHIPPING_FEE || 40)),
    freeShippingAbove: Math.max(0, Number(process.env.FREE_SHIPPING_ABOVE || 0)),
    codEnabled: String(process.env.COD_ENABLED || 'true').toLowerCase() === 'true',
    codAdvance: Math.max(0, Number(process.env.COD_ADVANCE != null ? process.env.COD_ADVANCE : 50)),
    upiId: (process.env.UPI_ID || '').trim(),
    sheetWebhookUrl: (process.env.GOOGLE_SHEET_WEBAPP_URL || '').trim(),
    sheetToken: (process.env.GOOGLE_SHEET_TOKEN || '').trim()
  };
}

function publicConfig(cfg) {
  const shippingReady = !!(cfg.shiprocketEmail && cfg.shiprocketPassword && cfg.pickupLocation);
  const paymentReady = !!(cfg.razorpayKeyId && cfg.razorpayKeySecret);
  return {
    storeName: 'Gradina',
    currency: 'INR',
    razorpayKeyId: cfg.razorpayKeyId,
    onlineEnabled: paymentReady,
    shippingEnabled: shippingReady,
    codEnabled: cfg.codEnabled,
    codAdvance: cfg.codAdvance,
    upiId: cfg.upiId,
    configured: paymentReady && shippingReady,
    shippingFee: cfg.shippingFee,
    freeShippingAbove: cfg.freeShippingAbove,
    sheetsEnabled: !!(cfg.sheetWebhookUrl && /^https:\/\/script\.google\.com\//i.test(cfg.sheetWebhookUrl))
  };
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With',
    'Content-Type': 'application/json; charset=utf-8'
  };
}

function applyHeaders(res, headers) {
  if (typeof res.set === 'function') return res.set(headers);
  for (const key of Object.keys(headers)) res.setHeader(key, headers[key]);
  return res;
}

function send(res, status, body) {
  if (typeof res.set === 'function' && typeof res.json === 'function') {
    return res.status(status).set(corsHeaders()).json(body);
  }
  applyHeaders(res, corsHeaders());
  res.statusCode = status;
  res.end(body === undefined ? '' : JSON.stringify(body));
}

function handleOptions(req, res) {
  if (req.method === 'OPTIONS') {
    if (typeof res.set === 'function' && typeof res.status === 'function') {
      res.status(204).set(corsHeaders()).end();
    } else {
      applyHeaders(res, corsHeaders());
      res.statusCode = 204;
      res.end();
    }
    return true;
  }
  return false;
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try { return JSON.parse(raw || '{}'); } catch (e) { throw new Error('Invalid JSON body'); }
}

function validateCustomer(c) {
  if (!c || typeof c !== 'object') throw new Error('Customer details are required.');
  const name = String(c.name || '').trim();
  const phoneDigits = String(c.phone || '').replace(/\D/g, '').slice(-10);
  const email = String(c.email || '').trim();
  const address1 = String(c.address1 || '').trim();
  const address2 = String(c.address2 || '').trim();
  const city = String(c.city || '').trim();
  const state = String(c.state || '').trim();
  const pincode = String(c.pincode || '').trim();

  if (name.length < 2) throw new Error('Please enter your full name.');
  if (!/^[6-9]\d{9}$/.test(phoneDigits)) throw new Error('Please enter a valid 10-digit Indian mobile number.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Please enter a valid email address (required by Shiprocket).');
  if (address1.length < 5) throw new Error('Please enter your full delivery address.');
  if (!city) throw new Error('Please enter your city.');
  if (!state) throw new Error('Please select your state.');
  if (!/^[1-9]\d{5}$/.test(pincode)) throw new Error('Please enter a valid 6-digit pincode.');

  const parts = name.split(/\s+/);
  return {
    name,
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
    phone: phoneDigits,
    email,
    address1,
    address2,
    city,
    state,
    pincode,
    note: String(c.note || '').trim().slice(0, 300)
  };
}

function validateItems(rawItems, catalog) {
  if (!Array.isArray(rawItems) || !rawItems.length) throw new Error('Your cart is empty.');
  const merged = [];
  for (const entry of rawItems) {
    if (!entry || !Object.prototype.hasOwnProperty.call(catalog, entry.id) || catalog[entry.id].status === 'hidden') throw new Error('One of the items is not available in the catalogue.');
    const qty = Number(entry.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) throw new Error('Invalid quantity for ' + catalog[entry.id].name);
    const existing = merged.find(m => m.id === entry.id);
    if (existing) existing.qty += qty;
    else merged.push({ id: entry.id, qty });
  }
  return merged.map(m => {
    const p = catalog[m.id];
    if (p.stock != null && m.qty > Number(p.stock)) throw new Error(Number(p.stock) > 0 ? 'Only ' + p.stock + ' of ' + p.name + ' available.' : p.name + ' is out of stock.');
    return {
      id: m.id,
      name: p.name,
      price: Number(p.price),
      qty: m.qty,
      sku: p.sku || m.id,
      hsn: p.hsn || '4818',
      tax: Number(p.tax || 0),
      weight: Number(p.weight || 0.5),
      length: Number(p.length || 15),
      breadth: Number(p.breadth || 12),
      height: Number(p.height || 10)
    };
  });
}

const COUPONS = {
  WELCOME10: { type: 'percent', value: 10, min: 0 },
  GRADINA50: { type: 'flat', value: 50, min: 300 }
};

function calculateDiscount(subtotal, coupon) {
  const c = COUPONS[String(coupon || '').trim().toUpperCase()];
  if (!c || subtotal < (c.min || 0)) return 0;
  return Math.min(c.type === 'percent' ? Math.round(subtotal * c.value / 100) : c.value, subtotal);
}

function calculateTotals(items, cfg, coupon) {
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const discount = calculateDiscount(subtotal, coupon);
  const taxable = Math.max(0, subtotal - discount);
  const shipping = (cfg.freeShippingAbove > 0 && taxable >= cfg.freeShippingAbove) ? 0 : cfg.shippingFee;
  const tax = 0;
  return { subtotal, discount, shipping, tax, total: taxable + shipping + tax };
}

function makeOrderId() {
  const d = new Date();
  const ymd = d.toISOString().slice(0, 10).replace(/-/g, '').slice(2);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return 'GRD-' + ymd + '-' + rand;
}

function signOrderRef(payload, secret) {
  const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(b64).digest('base64url');
  return b64 + '.' + sig;
}

function verifyOrderRef(ref, secret) {
  const parts = String(ref || '').split('.');
  if (parts.length !== 2) throw new Error('Invalid order reference.');
  const [b64, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(b64).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('Invalid order signature.');
  try { return JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')); }
  catch (e) { throw new Error('Could not read order reference.'); }
}

/* -------------------- Shiprocket -------------------- */
let tokenCache = { token: '', expiresAt: 0 };

async function shiprocketLogin(cfg) {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt) return tokenCache.token;
  if (!cfg.shiprocketEmail || !cfg.shiprocketPassword) throw new Error('Shiprocket API credentials are not configured.');
  const res = await fetch(SHIPROCKET_BASE + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cfg.shiprocketEmail, password: cfg.shiprocketPassword })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) throw new Error('Shiprocket authentication failed: ' + (data.message || res.status));
  tokenCache = { token: data.token, expiresAt: Date.now() + 9 * 24 * 60 * 60 * 1000 };
  return data.token;
}

async function shiprocketRequest(path, method, body, cfg) {
  let token = await shiprocketLogin(cfg);
  let res = await fetch(SHIPROCKET_BASE + path, {
    method,
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  if (res.status === 401) {
    tokenCache = { token: '', expiresAt: 0 };
    token = await shiprocketLogin(cfg);
    res = await fetch(SHIPROCKET_BASE + path, {
      method,
      headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Shiprocket error (' + res.status + '): ' + (data.message || JSON.stringify(data)));
  return data;
}

async function createShiprocketShipment(order, cfg) {
  if (!cfg.shiprocketEmail || !cfg.shiprocketPassword || !cfg.pickupLocation) {
    return { skipped: true, warning: 'Shiprocket is not configured yet; order recorded without shipment.' };
  }
  const c = order.customer;
  const payload = {
    order_id: order.orderId,
    order_date: new Date().toISOString().slice(0, 10),
    pickup_location: cfg.pickupLocation,
    billing_customer_name: c.firstName,
    billing_last_name: c.lastName,
    billing_address: c.address1,
    billing_address_2: c.address2,
    billing_city: c.city,
    billing_pincode: Number(c.pincode),
    billing_state: c.state,
    billing_country: 'India',
    billing_email: c.email,
    billing_phone: Number(c.phone),
    shipping_is_billing: true,
    order_items: order.items.map(i => ({
      name: i.name,
      sku: i.sku,
      units: String(i.qty),
      selling_price: String(i.price),
      tax: String(i.tax),
      hsn: String(i.hsn)
    })),
    payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid',
    sub_total: Math.round(order.totals.total - order.totals.shipping),
    shipping_charges: Math.round(order.totals.shipping),
    length: Math.max(...order.items.map(i => i.length), 1),
    breadth: Math.max(...order.items.map(i => i.breadth), 1),
    height: Math.max(...order.items.map(i => i.height), 1),
    weight: Math.max(order.items.reduce((s, i) => s + i.weight * i.qty, 0), 0.1)
  };

  const created = await shiprocketRequest('/orders/create/adhoc', 'POST', payload, cfg);
  const result = {
    shiprocketOrderId: created.order_id || order.orderId,
    shipmentId: created.shipment_id || null,
    awbCode: null,
    courierName: null,
    warning: null
  };

  if (result.shipmentId) {
    try {
      const awb = await shiprocketRequest('/courier/assign/awb', 'POST', { shipment_id: result.shipmentId }, cfg);
      result.awbCode = awb.awb_code || awb.response && awb.response.awb_code || null;
      result.courierName = awb.courier_name || awb.response && awb.response.courier_name || null;
    } catch (e) {
      result.warning = 'Shipment created, but AWB assignment failed: ' + e.message;
    }
  }
  return result;
}

/* -------------------- Razorpay -------------------- */
function razorpayAuth(cfg) {
  return 'Basic ' + Buffer.from(cfg.razorpayKeyId + ':' + cfg.razorpayKeySecret).toString('base64');
}

async function createRazorpayOrder(amountPaise, receipt, cfg) {
  if (!cfg.razorpayKeyId || !cfg.razorpayKeySecret) throw new Error('Razorpay keys are not configured.');
  const res = await fetch(RAZORPAY_BASE + '/orders', {
    method: 'POST',
    headers: { 'Authorization': razorpayAuth(cfg), 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt: receipt.slice(0, 40) })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) throw new Error('Razorpay order creation failed: ' + (data.error && data.error.description || res.status));
  return data;
}

function verifyRazorpaySignature(orderId, paymentId, signature, cfg) {
  const expected = crypto.createHmac('sha256', cfg.razorpayKeySecret)
    .update(orderId + '|' + paymentId).digest('hex');
  const a = Buffer.from(String(signature || '')), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('Payment signature verification failed.');
}

async function ensurePaymentCaptured(paymentId, cfg) {
  const res = await fetch(RAZORPAY_BASE + '/payments/' + encodeURIComponent(paymentId), {
    headers: { 'Authorization': razorpayAuth(cfg) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Could not fetch payment status from Razorpay.');
  if (data.status === 'captured') return data;
  if (data.status === 'authorized') {
    const cap = await fetch(RAZORPAY_BASE + '/payments/' + encodeURIComponent(paymentId) + '/capture', {
      method: 'POST',
      headers: { 'Authorization': razorpayAuth(cfg), 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: data.amount })
    });
    const capData = await cap.json().catch(() => ({}));
    if (!cap.ok || capData.status !== 'captured') throw new Error('Payment could not be captured: ' + (capData.error && capData.error.description || cap.status));
    return capData;
  }
  throw new Error('Payment is not successful (status: ' + data.status + ').');
}

/* Append order details to Google Sheet via Apps Script Web App (never blocks checkout). */
async function appendOrderToSheet(order, cfg) {
  const url = cfg && cfg.sheetWebhookUrl;
  if (!url || !/^https:\/\/script\.google\.com\//i.test(url)) return { skipped: true };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        token: cfg.sheetToken || '',
        createdAt: new Date().toISOString(),
        orderId: order.orderId,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus || (order.paymentMethod === 'cod' ? 'COD' : 'Paid'),
        paymentId: order.paymentId || '',
        advanceAmount: Number(order.advanceAmount || 0),
        advancePaid: !!order.advancePaid,
        advanceReference: order.advanceReference || '',
        balanceDue: order.balanceDue != null ? Number(order.balanceDue) : 0,
        customer: order.customer,
        items: order.items,
        totals: order.totals,
        shipment: order.shipment || {}
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || ('HTTP ' + res.status));
    return { ok: true };
  } catch (e) {
    console.error('Google Sheet logging failed:', e.message || e);
    return { ok: false, error: e.message || 'Sheet logging failed' };
  }
}

module.exports = {
  getCatalog, getConfig, publicConfig, corsHeaders, send, handleOptions, readBody,
  validateCustomer, validateItems, calculateTotals, calculateDiscount, makeOrderId,
  signOrderRef, verifyOrderRef,
  createShiprocketShipment, shiprocketRequest, shiprocketLogin,
  createRazorpayOrder, verifyRazorpaySignature, ensurePaymentCaptured, appendOrderToSheet
};
