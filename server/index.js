// SHAHIN USD EXCHANGE — demo-only backend (AppJet).
// Own database (JSON document store), own authentication (scrypt + HttpOnly
// session cookies), own file storage (KYC documents / demo payment slips) and
// a REST API used by every screen of the original design.
// No real currency, no real payment rails: every order is a simulation.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import * as store from './store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const ORDER_STATUSES = [
  'Awaiting Demo Confirmation',
  'Payment Marked (Demo)',
  'Completed (Demo)',
  'Cancelled (Demo)'
];

const MAX_JSON = 8 * 1024 * 1024; // 8MB, enough for a base64 demo slip
const MAX_UPLOAD = 3 * 1024 * 1024; // 3MB decoded image
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

/* ------------------------------- utilities ------------------------------ */

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body)
  });
  res.end(body);
}

function fail(res, status, message) {
  sendJson(res, status, { ok: false, error: message });
}

function readBody(req, limit = MAX_JSON) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.length) return {};
  try {
    const parsed = JSON.parse(raw.toString('utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    throw Object.assign(new Error('Invalid JSON body'), { status: 400 });
  }
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie;
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function isSecure(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return proto === 'https';
}

function sessionCookie(req, token, maxAgeSeconds) {
  const parts = [
    `sid=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`
  ];
  if (isSecure(req)) parts.push('Secure');
  return parts.join('; ');
}

function clearCookie(req) {
  return sessionCookie(req, '', 0);
}

function currentUser(req) {
  const cookies = parseCookies(req);
  return store.userFromToken(cookies.sid);
}

function str(value, max = 200) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function round2(n) {
  return Math.round(num(n) * 100) / 100;
}

function slug(value) {
  return str(value, 40).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'method';
}

/* --------------------------- login rate limiting ------------------------ */

const attempts = new Map();
function tooManyAttempts(key) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry) return false;
  if (entry.reset < now) {
    attempts.delete(key);
    return false;
  }
  return entry.count >= 10;
}
function noteAttempt(key) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.reset < now) {
    attempts.set(key, { count: 1, reset: now + 5 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}
function clearAttempts(key) {
  attempts.delete(key);
}

/* ------------------------------ public views ---------------------------- */

function configView() {
  const db = store.getDb();
  return {
    brand: db.settings.brand,
    rate: Number(db.settings.rate),
    bonus: Number(db.settings.bonus),
    bonusEnabled: Boolean(db.settings.bonusEnabled),
    banner: db.settings.banner,
    demo: true,
    methods: db.methods.map((m) => ({ id: m.id, name: m.name, enabled: Boolean(m.enabled) }))
  };
}

function orderView(order) {
  const db = store.getDb();
  const user = db.users.find((u) => u.id === order.userId);
  return {
    ...store.publicOrder(order),
    userName: user ? user.name : 'Unknown user',
    userEmail: user ? user.email : ''
  };
}

function creditBonusIfEligible(user) {
  const db = store.getDb();
  if (!user || user.role === 'admin') return false;
  if (!db.settings.bonusEnabled) return false;
  if (user.bonusCredited) return false;
  const bonus = round2(db.settings.bonus);
  user.bonus = round2(num(user.bonus) + bonus);
  user.balance = round2(num(user.balance) + bonus);
  user.pendingBonus = 0;
  user.bonusCredited = true;
  return true;
}

/* --------------------------------- routes ------------------------------- */

const routes = [];
function route(method, pattern, handler, opts = {}) {
  const segments = pattern.split('/').filter(Boolean);
  routes.push({ method, segments, handler, admin: Boolean(opts.admin), auth: Boolean(opts.auth) });
}

function matchRoute(method, pathname) {
  const parts = pathname.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method) continue;
    if (r.segments.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < r.segments.length; i += 1) {
      const seg = r.segments[i];
      if (seg.startsWith(':')) params[seg.slice(1)] = decodeURIComponent(parts[i]);
      else if (seg !== parts[i]) {
        ok = false;
        break;
      }
    }
    if (ok) return { route: r, params };
  }
  return null;
}

/* ---- meta ---- */
route('GET', '/api/health', (req, res) => {
  sendJson(res, 200, { ok: true, demo: true, service: 'shahin-usd-exchange' });
});

route('GET', '/api/config', (req, res) => {
  sendJson(res, 200, { ok: true, config: configView() });
});

route('GET', '/api/agents', (req, res) => {
  const db = store.getDb();
  const enabledMethods = new Set(db.methods.filter((m) => m.enabled).map((m) => m.name));
  const agents = db.agents
    .filter((a) => a.enabled && enabledMethods.has(a.method))
    .map(store.publicAgent);
  sendJson(res, 200, { ok: true, agents });
});

/* ---- auth ---- */
route('POST', '/api/auth/signup', async (req, res) => {
  const body = await readJson(req);
  const name = str(body.name, 80);
  const email = str(body.email, 160).toLowerCase();
  const password = String(body.password || '');
  if (name.length < 2) return fail(res, 400, 'Enter your full name');
  if (!/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(email)) return fail(res, 400, 'Enter a valid email address');
  if (password.length < 6) return fail(res, 400, 'Password must be at least 6 characters');

  const db = store.getDb();
  if (db.users.some((u) => u.email === email)) return fail(res, 409, 'Email already registered');

  const user = {
    id: 'U' + randomUUID().replace(/-/g, '').slice(0, 12),
    name,
    email,
    passwordHash: store.hashPassword(password),
    role: 'user',
    balance: 0,
    bonus: 0,
    pendingBonus: db.settings.bonusEnabled ? round2(db.settings.bonus) : 0,
    bonusCredited: false,
    kycStatus: 'Not submitted',
    createdAt: new Date().toISOString()
  };
  db.users.push(user);
  store.audit(user.id, 'signup', email);
  const token = store.createSession(user.id);
  store.persistNow();
  res.setHeader('set-cookie', sessionCookie(req, token, store.SESSION_TTL_MS / 1000));
  sendJson(res, 201, { ok: true, user: store.publicUser(user), config: configView() });
});

route('POST', '/api/auth/login', async (req, res) => {
  const body = await readJson(req);
  const email = str(body.email, 160).toLowerCase();
  const password = String(body.password || '');
  const key = `${req.socket.remoteAddress || 'ip'}:${email}`;
  if (tooManyAttempts(key)) return fail(res, 429, 'Too many attempts, try again in a few minutes');

  const db = store.getDb();
  const user = db.users.find((u) => u.email === email);
  if (!user || !store.verifyPassword(password, user.passwordHash)) {
    noteAttempt(key);
    return fail(res, 401, 'Invalid email or password');
  }
  clearAttempts(key);
  const token = store.createSession(user.id);
  store.audit(user.id, 'login', email);
  res.setHeader('set-cookie', sessionCookie(req, token, store.SESSION_TTL_MS / 1000));
  sendJson(res, 200, { ok: true, user: store.publicUser(user), config: configView() });
});

route('POST', '/api/auth/logout', (req, res) => {
  const cookies = parseCookies(req);
  store.destroySession(cookies.sid);
  res.setHeader('set-cookie', clearCookie(req));
  sendJson(res, 200, { ok: true });
});

route('GET', '/api/auth/me', (req, res) => {
  const user = currentUser(req);
  sendJson(res, 200, { ok: true, user: store.publicUser(user), config: configView() });
});

route('POST', '/api/auth/password', async (req, res, params, user) => {
  const body = await readJson(req);
  const current = String(body.currentPassword || '');
  const next = String(body.newPassword || '');
  if (next.length < 6) return fail(res, 400, 'New password must be at least 6 characters');
  if (!store.verifyPassword(current, user.passwordHash)) return fail(res, 401, 'Current password is incorrect');
  user.passwordHash = store.hashPassword(next);
  store.audit(user.id, 'password-change', '');
  store.persistNow();
  sendJson(res, 200, { ok: true });
}, { auth: true });

/* ---- user wallet / orders ---- */
route('GET', '/api/wallet', (req, res, params, user) => {
  const db = store.getDb();
  const orders = db.orders.filter((o) => o.userId === user.id).map(store.publicOrder);
  sendJson(res, 200, {
    ok: true,
    wallet: {
      balance: round2(user.balance),
      bonus: round2(user.bonus),
      pendingBonus: round2(user.pendingBonus),
      kycStatus: user.kycStatus,
      orders
    }
  });
}, { auth: true });

route('GET', '/api/orders', (req, res, params, user) => {
  const db = store.getDb();
  const orders = db.orders.filter((o) => o.userId === user.id).map(store.publicOrder);
  sendJson(res, 200, { ok: true, orders });
}, { auth: true });

route('POST', '/api/orders', async (req, res, params, user) => {
  const body = await readJson(req);
  const db = store.getDb();
  const agent = db.agents.find((a) => a.id === String(body.agentId || '') && a.enabled);
  if (!agent) return fail(res, 404, 'This demo offer is no longer available');

  const amount = round2(body.amount);
  if (!amount || amount < num(agent.min) || amount > num(agent.max)) {
    return fail(res, 400, 'Amount is outside the demo offer limits');
  }
  if (amount > num(agent.available)) return fail(res, 400, 'Demo agent does not have that much available');

  const method = str(body.method, 40) || agent.method;
  const order = {
    id: store.nextOrderId(),
    userId: user.id,
    agentId: agent.id,
    agentName: agent.name,
    amount,
    rate: round2(agent.rate),
    total: round2(amount * num(agent.rate)),
    method,
    status: 'Awaiting Demo Confirmation',
    slipFileId: null,
    credited: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  db.orders.unshift(order);
  agent.trades = num(agent.trades) + 1;
  store.audit(user.id, 'order-create', `${order.id} ${amount} USD`);
  store.persistNow();
  sendJson(res, 201, { ok: true, order: store.publicOrder(order) });
}, { auth: true });

route('GET', '/api/orders/:id', (req, res, params, user) => {
  const db = store.getDb();
  const order = db.orders.find((o) => o.id === params.id);
  if (!order) return fail(res, 404, 'Order not found');
  if (order.userId !== user.id && user.role !== 'admin') return fail(res, 403, 'Not allowed');
  sendJson(res, 200, { ok: true, order: store.publicOrder(order) });
}, { auth: true });

route('POST', '/api/orders/:id/confirm', (req, res, params, user) => {
  const db = store.getDb();
  const order = db.orders.find((o) => o.id === params.id && o.userId === user.id);
  if (!order) return fail(res, 404, 'Order not found');
  if (order.status === 'Completed (Demo)') return fail(res, 400, 'This demo order is already completed');
  if (order.status === 'Cancelled (Demo)') return fail(res, 400, 'This demo order was cancelled');
  order.status = 'Payment Marked (Demo)';
  order.updatedAt = new Date().toISOString();
  store.audit(user.id, 'order-confirm', order.id);
  store.persistNow();
  sendJson(res, 200, { ok: true, order: store.publicOrder(order) });
}, { auth: true });

route('POST', '/api/orders/:id/slip', async (req, res, params, user) => {
  const body = await readJson(req);
  const db = store.getDb();
  const order = db.orders.find((o) => o.id === params.id && o.userId === user.id);
  if (!order) return fail(res, 404, 'Order not found');

  const data = String(body.data || '');
  const mime = str(body.mime, 60).toLowerCase();
  const base64 = data.includes(',') ? data.slice(data.indexOf(',') + 1) : data;
  if (!base64) return fail(res, 400, 'Choose a demo slip image first');
  if (!ALLOWED_MIME.has(mime)) return fail(res, 415, 'Only PNG, JPEG, WEBP or GIF images are allowed');
  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch {
    return fail(res, 400, 'Could not read that image');
  }
  if (!buffer.length) return fail(res, 400, 'Could not read that image');
  if (buffer.length > MAX_UPLOAD) return fail(res, 413, 'Image must be smaller than 3MB');

  const file = store.saveFile({
    ownerId: user.id,
    purpose: `slip:${order.id}`,
    name: str(body.name, 120) || 'demo-slip',
    mime,
    buffer
  });
  order.slipFileId = file.id;
  order.status = 'Payment Marked (Demo)';
  order.updatedAt = new Date().toISOString();
  store.audit(user.id, 'order-slip', order.id);
  store.persistNow();
  sendJson(res, 200, { ok: true, order: store.publicOrder(order), file: { id: file.id } });
}, { auth: true });

/* ---- KYC ---- */
route('GET', '/api/kyc', (req, res, params, user) => {
  const db = store.getDb();
  const submissions = db.kyc.filter((k) => k.userId === user.id);
  sendJson(res, 200, { ok: true, submissions, status: user.kycStatus });
}, { auth: true });

route('POST', '/api/kyc', async (req, res, params, user) => {
  const body = await readJson(req);
  const db = store.getDb();
  const docType = str(body.docType, 60) || 'Sample ID Card';
  const docRef = str(body.docRef, 60);

  let fileId = null;
  if (body.file && body.file.data) {
    const mime = str(body.file.mime, 60).toLowerCase();
    if (!ALLOWED_MIME.has(mime)) return fail(res, 415, 'Only PNG, JPEG, WEBP or GIF images are allowed');
    const base64 = String(body.file.data).includes(',')
      ? String(body.file.data).slice(String(body.file.data).indexOf(',') + 1)
      : String(body.file.data);
    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length > MAX_UPLOAD) return fail(res, 413, 'Image must be smaller than 3MB');
    if (buffer.length) {
      const file = store.saveFile({
        ownerId: user.id,
        purpose: 'kyc',
        name: str(body.file.name, 120) || 'demo-kyc',
        mime,
        buffer
      });
      fileId = file.id;
    }
  }

  const submission = {
    id: 'KYC-' + randomUUID().replace(/-/g, '').slice(0, 10),
    userId: user.id,
    docType,
    docRef,
    fileId,
    status: 'Pending',
    note: '',
    createdAt: new Date().toISOString(),
    reviewedAt: null
  };
  db.kyc.unshift(submission);
  user.kycStatus = 'Pending';
  store.audit(user.id, 'kyc-submit', submission.id);
  store.persistNow();
  sendJson(res, 201, { ok: true, submission, status: user.kycStatus });
}, { auth: true });

/* ---- stored files (owner or admin) ---- */
route('GET', '/api/files/:id', (req, res, params, user) => {
  const record = store.findFile(params.id);
  if (!record) return fail(res, 404, 'File not found');
  if (record.ownerId !== user.id && user.role !== 'admin') return fail(res, 403, 'Not allowed');
  const buffer = store.readFile(record);
  if (!buffer) return fail(res, 404, 'File missing from storage');
  res.writeHead(200, {
    'content-type': record.mime,
    'content-length': buffer.length,
    'cache-control': 'private, max-age=60',
    'x-content-type-options': 'nosniff'
  });
  res.end(buffer);
}, { auth: true });

/* ---- admin ---- */
route('GET', '/api/admin/overview', (req, res) => {
  const db = store.getDb();
  const completed = db.orders.filter((o) => o.status === 'Completed (Demo)');
  const stats = {
    users: db.users.filter((u) => u.role !== 'admin').length,
    agents: db.agents.length,
    activeAgents: db.agents.filter((a) => a.enabled).length,
    orders: db.orders.length,
    completedOrders: completed.length,
    pendingOrders: db.orders.filter((o) => o.status !== 'Completed (Demo)' && o.status !== 'Cancelled (Demo)').length,
    volumeUsd: round2(completed.reduce((sum, o) => sum + num(o.amount), 0)),
    volumeBdt: round2(completed.reduce((sum, o) => sum + num(o.total), 0)),
    kycPending: db.kyc.filter((k) => k.status === 'Pending').length,
    demoBalance: round2(db.users.reduce((sum, u) => sum + num(u.balance), 0)),
    bonusSetting: round2(db.settings.bonus),
    bonusEnabled: Boolean(db.settings.bonusEnabled)
  };
  const recentOrders = db.orders.slice(0, 5).map(orderView);
  sendJson(res, 200, { ok: true, stats, recentOrders, audit: db.audit.slice(0, 8) });
}, { admin: true });

route('GET', '/api/admin/agents', (req, res) => {
  const db = store.getDb();
  sendJson(res, 200, { ok: true, agents: db.agents.map(store.publicAgent) });
}, { admin: true });

route('POST', '/api/admin/agents', async (req, res) => {
  const body = await readJson(req);
  const db = store.getDb();
  const name = str(body.name, 60);
  if (!name) return fail(res, 400, 'Agent name is required');
  const rate = round2(body.rate);
  const min = round2(body.min);
  const max = round2(body.max);
  if (rate <= 0) return fail(res, 400, 'Rate must be greater than zero');
  if (min < 0 || max <= 0 || max < min) return fail(res, 400, 'Limits are invalid');
  const method = str(body.method, 40) || db.methods[0]?.name || 'Nagad';
  const agent = {
    id: 'ag_' + randomUUID().replace(/-/g, '').slice(0, 10),
    name,
    verified: Boolean(body.verified),
    rate,
    min,
    max,
    available: Math.max(0, round2(body.available)),
    trades: 0,
    success: 100,
    method,
    number: str(body.number, 60) || '01XXXXXXXXX',
    enabled: body.enabled === undefined ? true : Boolean(body.enabled)
  };
  db.agents.push(agent);
  store.audit(null, 'agent-create', name);
  store.persistNow();
  sendJson(res, 201, { ok: true, agent: store.publicAgent(agent) });
}, { admin: true });

route('PATCH', '/api/admin/agents/:id', async (req, res, params) => {
  const body = await readJson(req);
  const db = store.getDb();
  const agent = db.agents.find((a) => a.id === params.id);
  if (!agent) return fail(res, 404, 'Agent not found');
  if (body.name !== undefined) agent.name = str(body.name, 60) || agent.name;
  if (body.rate !== undefined) agent.rate = round2(body.rate) || agent.rate;
  if (body.min !== undefined) agent.min = round2(body.min);
  if (body.max !== undefined) agent.max = round2(body.max);
  if (body.available !== undefined) agent.available = Math.max(0, round2(body.available));
  if (body.method !== undefined) agent.method = str(body.method, 40) || agent.method;
  if (body.number !== undefined) agent.number = str(body.number, 60);
  if (body.verified !== undefined) agent.verified = Boolean(body.verified);
  if (body.enabled !== undefined) agent.enabled = Boolean(body.enabled);
  if (agent.max < agent.min) agent.max = agent.min;
  store.audit(null, 'agent-update', agent.name);
  store.persistNow();
  sendJson(res, 200, { ok: true, agent: store.publicAgent(agent) });
}, { admin: true });

route('DELETE', '/api/admin/agents/:id', (req, res, params) => {
  const db = store.getDb();
  const idx = db.agents.findIndex((a) => a.id === params.id);
  if (idx < 0) return fail(res, 404, 'Agent not found');
  const [removed] = db.agents.splice(idx, 1);
  store.audit(null, 'agent-delete', removed.name);
  store.persistNow();
  sendJson(res, 200, { ok: true });
}, { admin: true });

route('GET', '/api/admin/settings', (req, res) => {
  const db = store.getDb();
  sendJson(res, 200, {
    ok: true,
    settings: {
      brand: db.settings.brand,
      rate: Number(db.settings.rate),
      bonus: Number(db.settings.bonus),
      bonusEnabled: Boolean(db.settings.bonusEnabled),
      banner: db.settings.banner
    },
    methods: db.methods
  });
}, { admin: true });

route('PUT', '/api/admin/settings', async (req, res) => {
  const body = await readJson(req);
  const db = store.getDb();
  if (body.brand !== undefined) {
    const brand = str(body.brand, 60);
    if (!brand) return fail(res, 400, 'Website name is required');
    db.settings.brand = brand;
  }
  if (body.rate !== undefined) {
    const rate = round2(body.rate);
    if (rate <= 0) return fail(res, 400, 'Rate must be greater than zero');
    db.settings.rate = rate;
  }
  if (body.bonus !== undefined) {
    const bonus = round2(body.bonus);
    if (bonus < 0) return fail(res, 400, 'Bonus cannot be negative');
    db.settings.bonus = bonus;
  }
  if (body.bonusEnabled !== undefined) db.settings.bonusEnabled = Boolean(body.bonusEnabled);
  if (body.banner !== undefined) db.settings.banner = str(body.banner, 300);
  store.audit(null, 'settings-update', db.settings.brand);
  store.persistNow();
  sendJson(res, 200, { ok: true, settings: db.settings, config: configView() });
}, { admin: true });

route('POST', '/api/admin/methods', async (req, res) => {
  const body = await readJson(req);
  const db = store.getDb();
  const name = str(body.name, 40);
  if (!name) return fail(res, 400, 'Method name is required');
  if (db.methods.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
    return fail(res, 409, 'That method already exists');
  }
  const method = { id: slug(name), name, enabled: true };
  if (db.methods.some((m) => m.id === method.id)) method.id = `${method.id}-${Date.now().toString().slice(-4)}`;
  db.methods.push(method);
  store.audit(null, 'method-create', name);
  store.persistNow();
  sendJson(res, 201, { ok: true, method });
}, { admin: true });

route('PATCH', '/api/admin/methods/:id', async (req, res, params) => {
  const body = await readJson(req);
  const db = store.getDb();
  const method = db.methods.find((m) => m.id === params.id);
  if (!method) return fail(res, 404, 'Method not found');
  if (body.enabled !== undefined) method.enabled = Boolean(body.enabled);
  if (body.name !== undefined) {
    const name = str(body.name, 40);
    if (name) method.name = name;
  }
  store.persistNow();
  sendJson(res, 200, { ok: true, method });
}, { admin: true });

route('DELETE', '/api/admin/methods/:id', (req, res, params) => {
  const db = store.getDb();
  const idx = db.methods.findIndex((m) => m.id === params.id);
  if (idx < 0) return fail(res, 404, 'Method not found');
  const [removed] = db.methods.splice(idx, 1);
  store.audit(null, 'method-delete', removed.name);
  store.persistNow();
  sendJson(res, 200, { ok: true });
}, { admin: true });

route('GET', '/api/admin/users', (req, res) => {
  const db = store.getDb();
  const users = db.users.map((u) => ({
    ...store.publicUser(u),
    orders: db.orders.filter((o) => o.userId === u.id).length,
    kycSubmissions: db.kyc.filter((k) => k.userId === u.id).length
  }));
  sendJson(res, 200, { ok: true, users });
}, { admin: true });

route('PATCH', '/api/admin/users/:id', async (req, res, params) => {
  const body = await readJson(req);
  const db = store.getDb();
  const user = db.users.find((u) => u.id === params.id);
  if (!user) return fail(res, 404, 'User not found');
  if (body.name !== undefined) user.name = str(body.name, 80) || user.name;
  if (body.kycStatus !== undefined) {
    const status = str(body.kycStatus, 30);
    if (!['Not submitted', 'Pending', 'Approved', 'Rejected'].includes(status)) {
      return fail(res, 400, 'Unknown KYC status');
    }
    user.kycStatus = status;
    if (status === 'Approved') creditBonusIfEligible(user);
    if (status === 'Rejected') user.pendingBonus = 0;
  }
  if (body.balance !== undefined) user.balance = Math.max(0, round2(body.balance));
  if (body.bonus !== undefined) user.bonus = Math.max(0, round2(body.bonus));
  if (body.pendingBonus !== undefined) user.pendingBonus = Math.max(0, round2(body.pendingBonus));
  if (body.role !== undefined) {
    const role = str(body.role, 10);
    if (!['user', 'admin'].includes(role)) return fail(res, 400, 'Unknown role');
    if (user.role === 'admin' && role === 'user' && db.users.filter((u) => u.role === 'admin').length <= 1) {
      return fail(res, 400, 'At least one admin account is required');
    }
    user.role = role;
  }
  store.audit(null, 'user-update', user.email);
  store.persistNow();
  sendJson(res, 200, { ok: true, user: store.publicUser(user) });
}, { admin: true });

route('GET', '/api/admin/orders', (req, res) => {
  const db = store.getDb();
  sendJson(res, 200, { ok: true, orders: db.orders.map(orderView) });
}, { admin: true });

route('PATCH', '/api/admin/orders/:id', async (req, res, params) => {
  const body = await readJson(req);
  const db = store.getDb();
  const order = db.orders.find((o) => o.id === params.id);
  if (!order) return fail(res, 404, 'Order not found');
  const status = str(body.status, 40);
  if (status && !ORDER_STATUSES.includes(status)) return fail(res, 400, 'Unknown order status');

  if (status) order.status = status;
  if (body.amount !== undefined) {
    order.amount = round2(body.amount);
    order.total = round2(order.amount * num(order.rate));
  }

  if (order.status === 'Completed (Demo)' && !order.credited) {
    const owner = db.users.find((u) => u.id === order.userId);
    if (owner) {
      owner.balance = round2(num(owner.balance) + num(order.amount));
      order.credited = true;
    }
  }
  if (order.status !== 'Completed (Demo)' && order.credited) {
    const owner = db.users.find((u) => u.id === order.userId);
    if (owner) owner.balance = Math.max(0, round2(num(owner.balance) - num(order.amount)));
    order.credited = false;
  }
  order.updatedAt = new Date().toISOString();
  store.audit(null, 'order-update', `${order.id} → ${order.status}`);
  store.persistNow();
  sendJson(res, 200, { ok: true, order: store.publicOrder(order) });
}, { admin: true });

route('GET', '/api/admin/kyc', (req, res) => {
  const db = store.getDb();
  const submissions = db.kyc.map((k) => {
    const user = db.users.find((u) => u.id === k.userId);
    return {
      ...k,
      userName: user ? user.name : 'Unknown user',
      userEmail: user ? user.email : '',
      userKycStatus: user ? user.kycStatus : ''
    };
  });
  sendJson(res, 200, { ok: true, submissions });
}, { admin: true });

route('PATCH', '/api/admin/kyc/:id', async (req, res, params) => {
  const body = await readJson(req);
  const db = store.getDb();
  const submission = db.kyc.find((k) => k.id === params.id);
  if (!submission) return fail(res, 404, 'KYC submission not found');
  const status = str(body.status, 20);
  if (!['Pending', 'Approved', 'Rejected'].includes(status)) return fail(res, 400, 'Unknown KYC status');
  submission.status = status;
  submission.note = str(body.note, 200);
  submission.reviewedAt = new Date().toISOString();
  const user = db.users.find((u) => u.id === submission.userId);
  if (user) {
    user.kycStatus = status;
    if (status === 'Approved') creditBonusIfEligible(user);
    if (status === 'Rejected') user.pendingBonus = 0;
  }
  store.audit(null, 'kyc-review', `${submission.id} → ${status}`);
  store.persistNow();
  sendJson(res, 200, { ok: true, submission, user: store.publicUser(user) });
}, { admin: true });

/* ------------------------------ static files ---------------------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  if (rel.includes('..')) return fail(res, 400, 'Bad path');
  const filePath = path.join(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR)) return fail(res, 400, 'Bad path');

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // SPA fallback for hash-routed client pages
      const fallback = path.join(PUBLIC_DIR, 'index.html');
      return fs.readFile(fallback, (e2, html) => {
        if (e2) return fail(res, 404, 'Not found');
        res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' });
        res.end(html);
      });
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const cache = ext === '.html' ? 'no-cache' : 'public, max-age=300';
    res.writeHead(200, {
      'content-type': type,
      'content-length': stat.size,
      'cache-control': cache
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

/* -------------------------------- server -------------------------------- */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('x-frame-options', 'SAMEORIGIN');
  res.setHeader(
    'content-security-policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'"
  );

  if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);

  const matched = matchRoute(req.method, pathname);
  if (!matched) return fail(res, 404, 'Unknown endpoint');

  try {
    const user = currentUser(req);
    if (matched.route.auth && !user) return fail(res, 401, 'Please log in to continue');
    if (matched.route.admin && (!user || user.role !== 'admin')) return fail(res, 403, 'Admin access required');
    await matched.route.handler(req, res, matched.params, user);
  } catch (error) {
    const status = error && error.status ? error.status : 500;
    if (status >= 500) console.error('[api]', req.method, pathname, error);
    if (!res.headersSent) fail(res, status, status >= 500 ? 'Something went wrong' : error.message);
  }
});

store.getDb();
server.listen(PORT, HOST, () => {
  console.log(`SHAHIN USD EXCHANGE demo server listening on http://${HOST}:${PORT}`);
  console.log(`Demo data directory: ${store.STORAGE.DATA_DIR}`);
});
