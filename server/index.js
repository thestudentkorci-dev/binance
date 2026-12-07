// SHAHINX EXCHANGE — API server + static host for the PWA.
// Demo/simulation only: every balance movement is recorded in a local ledger and
// no real money, bank or mobile-financial-service connection is used.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const MAX_JSON = 8 * 1024 * 1024;
const COOKIE = 'sx_sid';
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']);
const PUBLIC_PURPOSES = new Set(['logo', 'favicon', 'banner', 'payment_logo', 'avatar', 'market_logo']);
const UPLOAD_PURPOSES = new Set(['slip', 'kyc', 'logo', 'favicon', 'banner', 'payment_logo', 'avatar', 'market_logo']);

/* ------------------------------- utilities ------------------------------ */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const round = (v) => Math.round((Number(v) || 0) * 100) / 100;
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v, max = 200) => String(v == null ? '' : v).trim().slice(0, max);
const now = () => new Date().toISOString();

function json(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...extraHeaders
  });
  res.end(body);
}

function readBody(req, limit = MAX_JSON) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, 'Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function sessionCookie(req, token, maxAge) {
  const secure = String(req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '';
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function clearCookie(req) {
  return sessionCookie(req, '', 0);
}

function currentUser(req) {
  return store.userFromToken(parseCookies(req)[COOKIE]);
}

function requireUser(ctx) {
  if (!ctx.user) throw new HttpError(401, 'Please sign in to continue');
  return ctx.user;
}

function requireAdmin(ctx) {
  const user = requireUser(ctx);
  if (user.role !== 'admin') throw new HttpError(403, 'Admin access only');
  return user;
}

/* ------------------------------ public data ----------------------------- */

function publicConfig() {
  const db = store.getDb();
  const s = db.settings;
  return {
    brand: s.brand,
    fullName: s.fullName,
    slogan: s.slogan,
    accent: s.accent,
    logoFileId: s.logoFileId || null,
    faviconFileId: s.faviconFileId || null,
    demoNotice: s.demoNotice,
    supportEmail: s.supportEmail,
    supportPhone: s.supportPhone,
    buyRate: round(s.buyRate),
    sellRate: round(s.sellRate),
    feePercent: round(s.feePercent),
    minDeposit: num(s.minDeposit),
    minWithdraw: num(s.minWithdraw),
    minTransfer: num(s.minTransfer),
    maintenance: Boolean(s.maintenance),
    bonusAmount: num(s.bonusAmount),
    bonusEnabled: Boolean(s.bonusEnabled),
    balanceHiddenByDefault: Boolean(s.balanceHiddenByDefault),
    autoSettle: s.autoSettle !== false,
    labels: s.labels,
    visibility: s.visibility,
    theme: s.theme,
    header: s.header,
    quickActions: s.quickActions,
    marketTabs: s.marketTabs,
    nav: s.nav,
    methods: db.methods.filter((m) => m.enabled).sort((a, b) => num(a.order) - num(b.order)).map(store.publicMethod),
    accounts: db.accounts.filter((a) => a.enabled).map((a) => ({
      id: a.id,
      methodId: a.methodId,
      accountName: a.accountName,
      accountNumber: a.accountNumber,
      instructions: a.instructions
    })),
    banners: db.banners.filter((b) => b.enabled).sort((a, b) => num(a.order) - num(b.order)),
    markets: db.markets.filter((m) => m.enabled).map(store.publicMarket),
    notifications: db.notifications.filter((n) => n.enabled).slice(0, 12).map((n) => ({
      id: n.id, title: n.title, body: n.body, at: n.createdAt
    }))
  };
}

/* --------------------------------- auth -------------------------------- */

const loginAttempts = new Map();

function throttle(key) {
  const row = loginAttempts.get(key) || { count: 0, until: 0 };
  if (row.until > Date.now()) throw new HttpError(429, 'Too many attempts. Try again later.');
  row.count += 1;
  if (row.count > 10) {
    row.count = 0;
    row.until = Date.now() + 5 * 60 * 1000;
    loginAttempts.set(key, row);
    throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
  }
  loginAttempts.set(key, row);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

function signup(ctx) {
  const db = store.getDb();
  const name = str(ctx.body.name, 60);
  const email = str(ctx.body.email, 120).toLowerCase();
  const password = String(ctx.body.password || '');
  if (name.length < 2) throw new HttpError(400, 'Please enter your full name');
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address');
  if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  if (db.users.some((u) => u.email === email)) throw new HttpError(409, 'This email is already registered');
  const user = {
    id: store.newId('usr'),
    name,
    email,
    passwordHash: store.hashPassword(password),
    role: 'user',
    usd: 0,
    bdt: 0,
    frozenUsd: 0,
    frozenBdt: 0,
    kycStatus: 'Not submitted',
    kycReason: '',
    bonusCredited: false,
    blocked: false,
    createdAt: now()
  };
  db.users.push(user);
  store.persistNow();
  store.audit(user.id, 'signup', email);
  const token = store.createSession(user.id);
  json(ctx.res, 201, { user: store.publicUser(user), config: publicConfig() }, {
    'set-cookie': sessionCookie(ctx.req, token, store.SESSION_TTL_MS / 1000)
  });
}

function login(ctx) {
  const db = store.getDb();
  const email = str(ctx.body.email, 120).toLowerCase();
  const password = String(ctx.body.password || '');
  throttle(`${ctx.req.socket.remoteAddress}:${email}`);
  const user = db.users.find((u) => u.email === email);
  if (!user || !store.verifyPassword(password, user.passwordHash)) {
    throw new HttpError(401, 'Wrong email or password');
  }
  if (user.blocked) throw new HttpError(403, 'This account is blocked. Contact support.');
  const token = store.createSession(user.id);
  store.audit(user.id, 'login', email);
  json(ctx.res, 200, { user: store.publicUser(user), config: publicConfig() }, {
    'set-cookie': sessionCookie(ctx.req, token, store.SESSION_TTL_MS / 1000)
  });
}

function logout(ctx) {
  store.destroySession(parseCookies(ctx.req)[COOKIE]);
  json(ctx.res, 200, { ok: true }, { 'set-cookie': clearCookie(ctx.req) });
}

/* -------------------------------- markets ------------------------------- */

function markets(ctx) {
  const db = store.getDb();
  const user = ctx.user;
  const favs = user ? db.favorites.filter((f) => f.userId === user.id).map((f) => f.marketId) : [];
  json(ctx.res, 200, {
    markets: db.markets.filter((m) => m.enabled).map((m) => ({
      ...store.publicMarket(m),
      favorite: favs.includes(m.id) || (!user && m.favoriteDefault)
    }))
  });
}

function toggleFavorite(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const market = db.markets.find((m) => m.id === ctx.params.id);
  if (!market) throw new HttpError(404, 'Market not found');
  const idx = db.favorites.findIndex((f) => f.userId === user.id && f.marketId === market.id);
  if (idx >= 0) db.favorites.splice(idx, 1);
  else db.favorites.push({ userId: user.id, marketId: market.id });
  store.persistNow();
  json(ctx.res, 200, { favorite: idx < 0 });
}

/* --------------------------------- agents ------------------------------- */

function agents(ctx) {
  const db = store.getDb();
  const side = str(ctx.query.side, 10) || 'buy';
  const method = str(ctx.query.method, 30);
  const list = db.agents
    .filter((a) => a.enabled)
    .filter((a) => a.side === 'both' || a.side === side)
    .filter((a) => !method || (a.methods || []).includes(method))
    .map(store.publicAgent)
    .sort((a, b) => (side === 'buy' ? a.rate - b.rate : b.rate - a.rate));
  json(ctx.res, 200, { agents: list, methods: db.methods.filter((m) => m.enabled).map(store.publicMethod) });
}

/* --------------------------------- orders ------------------------------- */

function orderList(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const rows = db.orders.filter((o) => o.userId === user.id).map(store.publicOrder);
  json(ctx.res, 200, { orders: rows });
}

function orderDetail(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const order = db.orders.find((o) => o.id === ctx.params.id);
  if (!order) throw new HttpError(404, 'Order not found');
  if (order.userId !== user.id && user.role !== 'admin') throw new HttpError(403, 'Not your order');
  json(ctx.res, 200, { order: store.publicOrder(order) });
}

function createOrder(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const kind = ctx.body.kind === 'sell' ? 'sell' : 'buy';
  const amount = round(ctx.body.amount);
  const agent = db.agents.find((a) => a.id === ctx.body.agentId && a.enabled);
  if (!agent) throw new HttpError(404, 'Agent not available');
  if (!(amount > 0)) throw new HttpError(400, 'Enter a valid USD amount');
  if (amount < num(agent.min)) throw new HttpError(400, `Minimum for this agent is ${num(agent.min)} USD`);
  if (amount > num(agent.max)) throw new HttpError(400, `Maximum for this agent is ${num(agent.max)} USD`);
  if (kind === 'buy' && amount > num(agent.available)) throw new HttpError(400, 'Agent stock is not enough for this amount');
  const method = db.methods.find((m) => m.id === ctx.body.method && m.enabled);
  if (!method) throw new HttpError(400, 'Choose a payment method');
  if (!(agent.methods || []).includes(method.id)) throw new HttpError(400, 'This agent does not accept that payment method');
  if (user.blocked) throw new HttpError(403, 'Account blocked');
  const rate = round(agent.rate);
  const total = round(amount * rate);
  const id = `SX-${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 90 + 10)}`;
  const autoSettle = db.settings.autoSettle !== false;

  if (kind === 'buy') {
    if (round(user.bdt) + 0.001 < total) throw new HttpError(400, `You need ${total.toFixed(2)} BDT in your balance. Deposit first.`);
    const debit = store.applyLedger({ userId: user.id, asset: 'bdt', delta: -total, type: 'buy_order', ref: id, note: `Buy ${amount} USD @ ${rate}`, idemKey: `ord:${id}:bdt` });
    if (!debit.ok) throw new HttpError(400, debit.error);
    agent.available = round(num(agent.available) - amount);
  } else {
    if (round(user.usd) + 0.001 < amount) throw new HttpError(400, `You need ${amount} USD available to sell`);
    const debit = store.applyLedger({ userId: user.id, asset: 'usd', delta: -amount, type: 'sell_order', ref: id, note: `Sell ${amount} USD @ ${rate}`, idemKey: `ord:${id}:usd` });
    if (!debit.ok) throw new HttpError(400, debit.error);
    agent.available = round(num(agent.available) + amount);
  }

  const order = {
    id,
    kind,
    userId: user.id,
    userName: user.name,
    agentId: agent.id,
    agentName: agent.name,
    amount,
    rate,
    total,
    method: method.name,
    methodId: method.id,
    status: kind === 'buy' ? 'Pending payment' : 'Processing',
    slipFileId: null,
    note: '',
    createdAt: now(),
    updatedAt: now()
  };
  db.orders.unshift(order);

  if (kind === 'sell' && autoSettle) settleOrder(order, 'sell');
  store.persistNow();
  store.audit(user.id, 'order.create', `${kind} ${amount} USD @ ${rate}`);
  json(ctx.res, 201, { order: store.publicOrder(order), user: store.publicUser(user) });
}

function settleOrder(order, kind) {
  const db = store.getDb();
  if (order.status === 'Completed' || order.status === 'Rejected') return false;
  const user = db.users.find((u) => u.id === order.userId);
  if (!user) return false;
  if (kind === 'buy') {
    store.applyLedger({ userId: user.id, asset: 'usd', delta: order.amount, type: 'buy_fill', ref: order.id, note: `Received ${order.amount} USD`, idemKey: `ord:${order.id}:usd` });
  } else {
    store.applyLedger({ userId: user.id, asset: 'bdt', delta: order.total, type: 'sell_fill', ref: order.id, note: `Received ${order.total} BDT`, idemKey: `ord:${order.id}:bdt` });
  }
  const agent = db.agents.find((a) => a.id === order.agentId);
  if (agent) {
    agent.trades = num(agent.trades) + 1;
    if (kind === 'sell') agent.available = round(num(agent.available) - order.amount);
  }
  order.status = 'Completed';
  order.updatedAt = now();
  store.persistNow();
  return true;
}

function refundOrder(order) {
  const db = store.getDb();
  const user = db.users.find((u) => u.id === order.userId);
  if (!user) return;
  if (order.status === 'Completed') {
    // reverse the credited side
    if (order.kind === 'buy') store.applyLedger({ userId: user.id, asset: 'usd', delta: -order.amount, type: 'order_reversal', ref: order.id, note: 'Order reversed', idemKey: `rev:${order.id}:usd` });
    else store.applyLedger({ userId: user.id, asset: 'bdt', delta: -order.total, type: 'order_reversal', ref: order.id, note: 'Order reversed', idemKey: `rev:${order.id}:bdt` });
  }
  // return the debited side
  if (order.kind === 'buy') store.applyLedger({ userId: user.id, asset: 'bdt', delta: order.total, type: 'order_refund', ref: order.id, note: 'Refund for cancelled order', idemKey: `ref:${order.id}:bdt` });
  else store.applyLedger({ userId: user.id, asset: 'usd', delta: order.amount, type: 'order_refund', ref: order.id, note: 'Refund for cancelled order', idemKey: `ref:${order.id}:usd` });
  const agent = db.agents.find((a) => a.id === order.agentId);
  if (agent) {
    agent.available = round(num(agent.available) + (order.kind === 'buy' ? order.amount : -order.amount));
  }
  order.status = 'Rejected';
  order.updatedAt = now();
  store.persistNow();
}

function orderSlip(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const order = db.orders.find((o) => o.id === ctx.params.id && o.userId === user.id);
  if (!order) throw new HttpError(404, 'Order not found');
  const file = store.findFile(str(ctx.body.fileId, 60));
  if (!file || file.ownerId !== user.id) throw new HttpError(400, 'Upload the receipt first');
  order.slipFileId = file.id;
  order.status = 'Under review';
  order.updatedAt = now();
  store.persistNow();
  json(ctx.res, 200, { order: store.publicOrder(order) });
}

function orderPaid(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const order = db.orders.find((o) => o.id === ctx.params.id && o.userId === user.id);
  if (!order) throw new HttpError(404, 'Order not found');
  if (order.status === 'Completed') throw new HttpError(400, 'This order is already completed');
  if (db.settings.autoSettle !== false) settleOrder(order, order.kind);
  else {
    order.status = 'Under review';
    order.updatedAt = now();
    store.persistNow();
  }
  json(ctx.res, 200, { order: store.publicOrder(order), user: store.publicUser(db.users.find((u) => u.id === user.id)) });
}

function orderCancel(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const order = db.orders.find((o) => o.id === ctx.params.id && o.userId === user.id);
  if (!order) throw new HttpError(404, 'Order not found');
  if (order.status === 'Completed' || order.status === 'Rejected') throw new HttpError(400, 'This order can no longer be cancelled');
  refundOrder(order);
  json(ctx.res, 200, { order: store.publicOrder(order) });
}

/* -------------------------------- deposits ------------------------------ */

function listDeposits(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  json(ctx.res, 200, { deposits: db.deposits.filter((d) => d.userId === user.id).map(publicDeposit) });
}

function publicDeposit(d) {
  return { id: d.id, amount: round(d.amount), method: d.method, methodId: d.methodId, reference: d.reference, fileId: d.fileId || null, status: d.status, note: d.note || '', created: d.createdAt };
}

function createDeposit(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const amount = round(ctx.body.amount);
  const method = db.methods.find((m) => m.id === ctx.body.methodId && m.enabled);
  if (!method) throw new HttpError(400, 'Choose a payment method');
  if (amount < num(db.settings.minDeposit)) throw new HttpError(400, `Minimum deposit is ${num(db.settings.minDeposit)} BDT`);
  const file = ctx.body.fileId ? store.findFile(str(ctx.body.fileId, 60)) : null;
  if (file && file.ownerId !== user.id) throw new HttpError(403, 'Invalid receipt');
  const dep = {
    id: `DP-${Date.now().toString().slice(-8)}`,
    userId: user.id,
    userName: user.name,
    amount,
    method: method.name,
    methodId: method.id,
    reference: str(ctx.body.reference, 60),
    fileId: file ? file.id : null,
    status: 'Pending',
    note: '',
    createdAt: now(),
    updatedAt: now()
  };
  db.deposits.unshift(dep);
  store.persistNow();
  store.audit(user.id, 'deposit.create', `${amount} BDT via ${method.name}`);
  json(ctx.res, 201, { deposit: publicDeposit(dep) });
}

function approveDeposit(dep, admin, action, note) {
  const db = store.getDb();
  if (dep.status !== 'Pending') throw new HttpError(400, 'Already reviewed');
  if (action === 'approve') {
    const res = store.applyLedger({ userId: dep.userId, asset: 'bdt', delta: dep.amount, type: 'deposit', ref: dep.id, note: `Deposit via ${dep.method}`, idemKey: `dep:${dep.id}` });
    if (!res.ok) throw new HttpError(400, res.error);
    dep.status = 'Approved';
  } else {
    dep.status = 'Rejected';
  }
  dep.note = str(note, 200);
  dep.reviewedBy = admin.id;
  dep.updatedAt = now();
  store.persistNow();
  store.audit(admin.id, `deposit.${action}`, dep.id);
}

/* ------------------------------- withdrawals ---------------------------- */

function publicWithdrawal(w) {
  return { id: w.id, amount: round(w.amount), fee: round(w.fee), net: round(w.net), method: w.method, methodId: w.methodId, account: w.account, status: w.status, note: w.note || '', created: w.createdAt };
}

function listWithdrawals(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  json(ctx.res, 200, { withdrawals: db.withdrawals.filter((w) => w.userId === user.id).map(publicWithdrawal) });
}

function createWithdrawal(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const amount = round(ctx.body.amount);
  const method = db.methods.find((m) => m.id === ctx.body.methodId && m.enabled);
  const account = str(ctx.body.account, 120);
  if (!method) throw new HttpError(400, 'Choose a withdrawal method');
  if (account.length < 4) throw new HttpError(400, 'Enter the account number to receive the money');
  if (amount < num(db.settings.minWithdraw)) throw new HttpError(400, `Minimum withdrawal is ${num(db.settings.minWithdraw)} BDT`);
  if (round(user.bdt) + 0.001 < amount) throw new HttpError(400, 'Not enough available BDT balance');
  const fee = round(amount * num(db.settings.feePercent) / 100);
  const net = round(amount - fee);
  const id = `WD-${Date.now().toString().slice(-8)}`;
  const frozen = store.freeze({ userId: user.id, asset: 'bdt', amount });
  if (!frozen.ok) throw new HttpError(400, frozen.error);
  store.recordLedger({ userId: user.id, asset: 'bdt', delta: -amount, type: 'withdraw_request', ref: id, note: `Held ${amount} BDT (fee ${fee})`, idemKey: `wd:${id}:hold` });
  const wd = {
    id,
    userId: user.id,
    userName: user.name,
    amount,
    fee,
    net,
    method: method.name,
    methodId: method.id,
    account,
    status: 'Pending',
    note: '',
    createdAt: now(),
    updatedAt: now()
  };
  db.withdrawals.unshift(wd);
  store.persistNow();
  store.audit(user.id, 'withdraw.create', `${amount} BDT via ${method.name}`);
  json(ctx.res, 201, { withdrawal: publicWithdrawal(wd), user: store.publicUser(db.users.find((u) => u.id === user.id)) });
}

function reviewWithdrawal(wd, admin, action, note) {
  if (wd.status !== 'Pending') throw new HttpError(400, 'Already reviewed');
  if (action === 'approve') {
    store.settleFrozen({ userId: wd.userId, asset: 'bdt', amount: wd.amount });
    store.recordLedger({ userId: wd.userId, asset: 'bdt', delta: 0, type: 'withdraw_paid', ref: wd.id, note: `Paid ${wd.net} BDT after ${wd.fee} BDT fee`, idemKey: `wd:${wd.id}:paid` });
    wd.status = 'Approved';
  } else {
    store.unfreeze({ userId: wd.userId, asset: 'bdt', amount: wd.amount, release: true });
    store.recordLedger({ userId: wd.userId, asset: 'bdt', delta: wd.amount, type: 'withdraw_refund', ref: wd.id, note: 'Withdrawal rejected, funds returned', idemKey: `wd:${wd.id}:refund` });
    wd.status = 'Rejected';
  }
  wd.note = str(note, 200);
  wd.updatedAt = now();
  store.persistNow();
  store.audit(admin.id, `withdraw.${action}`, wd.id);
}

/* -------------------------------- transfers ----------------------------- */

function publicTransfer(t) {
  return { id: t.id, toName: t.toName, toEmail: t.toEmail, amount: round(t.amount), note: t.note || '', status: t.status, direction: t.direction, created: t.createdAt };
}

function listTransfers(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const rows = db.transfers
    .filter((t) => t.fromId === user.id || t.toId === user.id)
    .map((t) => ({ ...publicTransfer(t), direction: t.fromId === user.id ? 'out' : 'in' }));
  json(ctx.res, 200, { transfers: rows });
}

function createTransfer(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const target = str(ctx.body.receiver, 120).toLowerCase();
  const amount = round(ctx.body.amount);
  if (amount < num(db.settings.minTransfer)) throw new HttpError(400, `Minimum transfer is ${num(db.settings.minTransfer)} USD`);
  const to = db.users.find((u) => u.email.toLowerCase() === target || u.id.toLowerCase() === target);
  if (!to) throw new HttpError(404, 'No account found for that user ID or email');
  if (to.id === user.id) throw new HttpError(400, 'You cannot transfer to yourself');
  if (round(user.usd) + 0.001 < amount) throw new HttpError(400, 'Not enough available USD balance');
  const id = `TX-${Date.now().toString().slice(-9)}`;
  const out = store.applyLedger({ userId: user.id, asset: 'usd', delta: -amount, type: 'transfer_out', ref: id, note: `To ${to.email}`, idemKey: `tr:${id}:out` });
  if (!out.ok) throw new HttpError(400, out.error);
  store.applyLedger({ userId: to.id, asset: 'usd', delta: amount, type: 'transfer_in', ref: id, note: `From ${user.email}`, idemKey: `tr:${id}:in` });
  const tr = {
    id,
    fromId: user.id,
    fromName: user.name,
    fromEmail: user.email,
    toId: to.id,
    toName: to.name,
    toEmail: to.email,
    amount,
    note: str(ctx.body.note, 120),
    status: 'Completed',
    direction: 'out',
    createdAt: now()
  };
  db.transfers.unshift(tr);
  store.persistNow();
  store.audit(user.id, 'transfer', `${amount} USD to ${to.email}`);
  json(ctx.res, 201, { transfer: publicTransfer(tr), user: store.publicUser(db.users.find((u) => u.id === user.id)) });
}

/* --------------------------------- wallet ------------------------------- */

function wallet(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const fresh = db.users.find((u) => u.id === user.id);
  json(ctx.res, 200, {
    user: store.publicUser(fresh),
    ledger: db.ledger.filter((l) => l.userId === user.id).slice(0, 60),
    assets: [
      { id: 'usd', symbol: 'USD', name: 'US Dollar', available: round(fresh.usd), frozen: round(fresh.frozenUsd), color: '#26A17B' },
      { id: 'bdt', symbol: 'BDT', name: 'Bangladeshi Taka', available: round(fresh.bdt), frozen: round(fresh.frozenBdt), color: '#F0B90B' }
    ]
  });
}

/* ---------------------------------- kyc --------------------------------- */

function kycStatus(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const rows = db.kyc.filter((k) => k.userId === user.id).map((k) => ({
    id: k.id, fullName: k.fullName, docType: k.docType, docNumber: k.docNumber, fileId: k.fileId, status: k.status, reason: k.reason || '', created: k.createdAt
  }));
  json(ctx.res, 200, { kyc: rows, status: user.kycStatus, reason: user.kycReason || '' });
}

function submitKyc(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const fullName = str(ctx.body.fullName, 80);
  const docType = str(ctx.body.docType, 40) || 'National ID';
  const docNumber = str(ctx.body.docNumber, 60);
  const fileId = str(ctx.body.fileId, 60);
  if (fullName.length < 3) throw new HttpError(400, 'Enter the name printed on the document');
  if (docNumber.length < 4) throw new HttpError(400, 'Enter the document number');
  const file = store.findFile(fileId);
  if (!file || file.ownerId !== user.id) throw new HttpError(400, 'Upload a photo of the document');
  const row = { id: store.newId('kyc'), userId: user.id, userName: user.name, email: user.email, fullName, docType, docNumber, fileId, status: 'Pending', reason: '', createdAt: now() };
  db.kyc.unshift(row);
  user.kycStatus = 'Pending';
  user.kycReason = '';
  store.persistNow();
  store.audit(user.id, 'kyc.submit', docType);
  json(ctx.res, 201, { kyc: row, user: store.publicUser(user) });
}

function reviewKyc(row, admin, action, reason) {
  const db = store.getDb();
  const user = db.users.find((u) => u.id === row.userId);
  if (!user) throw new HttpError(404, 'User not found');
  if (row.status !== 'Pending') throw new HttpError(400, 'Already reviewed');
  if (action === 'approve') {
    row.status = 'Approved';
    user.kycStatus = 'Approved';
    user.kycReason = '';
    if (db.settings.bonusEnabled && !user.bonusCredited) {
      store.applyLedger({ userId: user.id, asset: 'usd', delta: num(db.settings.bonusAmount), type: 'bonus', ref: row.id, note: 'Verified account bonus', idemKey: `bonus:${user.id}` });
      user.bonusCredited = true;
    }
  } else {
    row.status = 'Rejected';
    row.reason = str(reason, 200) || 'Document could not be verified';
    user.kycStatus = 'Rejected';
    user.kycReason = row.reason;
  }
  row.reviewedBy = admin.id;
  row.updatedAt = now();
  store.persistNow();
  store.audit(admin.id, `kyc.${action}`, row.id);
}

/* --------------------------------- support ------------------------------ */

function listTickets(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  json(ctx.res, 200, { tickets: db.tickets.filter((t) => t.userId === user.id) });
}

function createTicket(ctx) {
  const user = requireUser(ctx);
  const db = store.getDb();
  const subject = str(ctx.body.subject, 100);
  const message = str(ctx.body.message, 1000);
  if (subject.length < 3) throw new HttpError(400, 'Enter a subject');
  if (message.length < 5) throw new HttpError(400, 'Describe your issue');
  const row = { id: store.newId('tk'), userId: user.id, userName: user.name, email: user.email, subject, message, reply: '', status: 'Open', createdAt: now() };
  db.tickets.unshift(row);
  store.persistNow();
  json(ctx.res, 201, { ticket: row });
}

/* ---------------------------------- files ------------------------------- */

function uploadFile(ctx) {
  const user = requireUser(ctx);
  const mime = str(ctx.body.mime, 60).toLowerCase();
  const purpose = str(ctx.body.purpose, 30) || 'slip';
  if (!UPLOAD_PURPOSES.has(purpose)) throw new HttpError(400, 'Unknown upload purpose');
  if (!IMAGE_TYPES.has(mime)) throw new HttpError(415, 'Only PNG, JPEG, WEBP, GIF or SVG images are allowed');
  if (purpose !== 'slip' && purpose !== 'kyc' && user.role !== 'admin') throw new HttpError(403, 'Admin only upload');
  const raw = String(ctx.body.data || '');
  const base64 = raw.includes(',') ? raw.slice(raw.indexOf(',') + 1) : raw;
  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch {
    throw new HttpError(400, 'Invalid file data');
  }
  if (!buffer.length) throw new HttpError(400, 'Empty file');
  if (buffer.length > 4 * 1024 * 1024) throw new HttpError(413, 'Image must be 4 MB or smaller');
  const record = store.saveFile({ ownerId: user.id, purpose, name: str(ctx.body.name, 120) || 'upload', mime, buffer });
  json(ctx.res, 201, { file: { id: record.id, name: record.name, mime: record.mime, size: record.size } });
}

function sendFile(ctx) {
  const record = store.findFile(ctx.params.id);
  if (!record) throw new HttpError(404, 'File not found');
  const user = ctx.user;
  const isPublic = PUBLIC_PURPOSES.has(record.purpose);
  if (!isPublic && (!user || (user.id !== record.ownerId && user.role !== 'admin'))) {
    throw new HttpError(403, 'Not allowed');
  }
  const buf = store.readFile(record);
  if (!buf) throw new HttpError(404, 'File missing');
  ctx.res.writeHead(200, {
    'content-type': record.mime,
    'content-length': buf.length,
    'cache-control': isPublic ? 'public, max-age=3600' : 'private, no-store',
    'x-content-type-options': 'nosniff',
    'content-disposition': `inline; filename="${record.name.replace(/[^\w.\-]/g, '_')}"`
  });
  ctx.res.end(buf);
}

/* -------------------------------- account ------------------------------- */

function changePassword(ctx) {
  const user = requireUser(ctx);
  const current = String(ctx.body.current || '');
  const next = String(ctx.body.next || '');
  if (!store.verifyPassword(current, user.passwordHash)) throw new HttpError(400, 'Current password is wrong');
  if (next.length < 8) throw new HttpError(400, 'New password must be at least 8 characters');
  user.passwordHash = store.hashPassword(next);
  store.destroyUserSessions(user.id);
  store.persistNow();
  const token = store.createSession(user.id);
  store.audit(user.id, 'password.change', '');
  json(ctx.res, 200, { ok: true }, { 'set-cookie': sessionCookie(ctx.req, token, store.SESSION_TTL_MS / 1000) });
}

/* --------------------------------- admin -------------------------------- */

const COLLECTION_SPEC = {
  agents: { prefix: 'ag', fields: { name: 's', avatarFileId: 's', color: 's', verified: 'b', rate: 'n', min: 'n', max: 'n', available: 'n', trades: 'n', success: 'n', methods: 'a', side: 's', enabled: 'b' } },
  methods: { prefix: 'pm', fields: { name: 's', logoFileId: 's', color: 's', enabled: 'b', order: 'n' } },
  accounts: { prefix: 'acc', fields: { methodId: 's', accountName: 's', accountNumber: 's', instructions: 's', enabled: 'b' } },
  markets: { prefix: 'mk', fields: { symbol: 's', name: 's', price: 'n', change: 'n', volume: 'n', color: 's', enabled: 'b', favoriteDefault: 'b' } },
  banners: { prefix: 'bn', fields: { title: 's', subtitle: 's', imageFileId: 's', tone: 's', enabled: 'b', order: 'n' } },
  notifications: { prefix: 'nt', fields: { title: 's', body: 's', audience: 's', enabled: 'b' } },
  users: { prefix: 'usr', fields: { name: 's', email: 's', role: 's', usd: 'n', bdt: 'n', frozenUsd: 'n', frozenBdt: 'n', kycStatus: 's', kycReason: 's', blocked: 'b' } },
  tickets: { prefix: 'tk', fields: { status: 's', reply: 's' } }
};

const READ_ONLY = new Set(['orders', 'deposits', 'withdrawals', 'transfers', 'kyc', 'ledger', 'audit']);

function coerce(spec, body, existing = {}) {
  const out = {};
  for (const [key, type] of Object.entries(spec.fields)) {
    if (!(key in body)) continue;
    const v = body[key];
    if (type === 'n') out[key] = round(v);
    else if (type === 'b') out[key] = v === true || v === 'true' || v === 1 || v === '1';
    else if (type === 'a') out[key] = Array.isArray(v) ? v.map((x) => str(x, 40)).filter(Boolean) : [];
    else out[key] = str(v, 400);
  }
  return { ...existing, ...out };
}

function adminList(ctx) {
  requireAdmin(ctx);
  const db = store.getDb();
  const name = ctx.params.name;
  if (name === 'users') return json(ctx.res, 200, { rows: db.users.map((u) => ({ ...store.publicUser(u), bonusCredited: Boolean(u.bonusCredited) })) });
  if (name === 'orders') return json(ctx.res, 200, { rows: db.orders.map(store.publicOrder) });
  if (name === 'deposits') return json(ctx.res, 200, { rows: db.deposits.map(publicDeposit) });
  if (name === 'withdrawals') return json(ctx.res, 200, { rows: db.withdrawals.map(publicWithdrawal) });
  if (name === 'transfers') return json(ctx.res, 200, { rows: db.transfers });
  if (name === 'kyc') return json(ctx.res, 200, { rows: db.kyc });
  if (name === 'ledger') {
    const rows = db.ledger.slice(0, 300).map((l) => ({ ...l, email: (db.users.find((u) => u.id === l.userId) || {}).email || '' }));
    return json(ctx.res, 200, { rows });
  }
  if (name === 'audit') return json(ctx.res, 200, { rows: db.audit.slice(0, 300) });
  if (!Array.isArray(db[name])) throw new HttpError(404, 'Unknown collection');
  json(ctx.res, 200, { rows: db[name] });
}

function adminCreate(ctx) {
  const admin = requireAdmin(ctx);
  const name = ctx.params.name;
  const spec = COLLECTION_SPEC[name];
  if (!spec) throw new HttpError(400, 'This collection does not support adding rows');
  const db = store.getDb();
  const row = { id: store.newId(spec.prefix), ...coerce(spec, ctx.body) };
  // A row created from the admin panel is live by default unless the admin
  // explicitly created it disabled (the panel sends the switch value).
  if ('enabled' in spec.fields && !('enabled' in ctx.body)) row.enabled = true;
  if (name === 'banners' && !row.order) row.order = db.banners.length + 1;
  if (name === 'agents') {
    if (!row.side) row.side = 'both';
    if (!row.success) row.success = 98;
    if (!row.color) row.color = '#fcd535';
  }
  if (name === 'notifications' && !row.audience) row.audience = 'all';
  if (name === 'users') {
    if (!row.email || !EMAIL_RE.test(row.email)) throw new HttpError(400, 'Valid email required');
    if (db.users.some((u) => u.email === row.email.toLowerCase())) throw new HttpError(409, 'Email already exists');
    row.email = row.email.toLowerCase();
    row.passwordHash = store.hashPassword(String(ctx.body.password || 'User@6126'));
    row.createdAt = now();
    row.kycStatus = row.kycStatus || 'Not submitted';
  }
  if (name === 'methods' && !row.order) row.order = db.methods.length + 1;
  db[name].push(row);
  store.persistNow();
  store.audit(admin.id, `admin.create.${name}`, row.id);
  json(ctx.res, 201, { row });
}

function adminUpdate(ctx) {
  const admin = requireAdmin(ctx);
  const name = ctx.params.name;
  const spec = COLLECTION_SPEC[name];
  const db = store.getDb();
  if (!Array.isArray(db[name])) throw new HttpError(404, 'Unknown collection');
  const row = db[name].find((r) => r.id === ctx.params.id);
  if (!row) throw new HttpError(404, 'Row not found');
  if (READ_ONLY.has(name)) {
    // limited editable fields for transactional rows
    if (name === 'orders' && ctx.body.status) row.status = str(ctx.body.status, 40);
    if (name === 'deposits' && ctx.body.note) row.note = str(ctx.body.note, 200);
    if (name === 'withdrawals' && ctx.body.note) row.note = str(ctx.body.note, 200);
    if (name === 'tickets') { if (ctx.body.status) row.status = str(ctx.body.status, 20); if (ctx.body.reply) row.reply = str(ctx.body.reply, 1000); }
    row.updatedAt = now();
    store.persistNow();
    return json(ctx.res, 200, { row });
  }
  if (!spec) throw new HttpError(400, 'Not editable');
  if (name === 'users') {
    if (ctx.body.email) {
      const email = str(ctx.body.email, 120).toLowerCase();
      if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Valid email required');
      if (db.users.some((u) => u.email === email && u.id !== row.id)) throw new HttpError(409, 'Email already exists');
      row.email = email;
    }
    if (ctx.body.role && row.role === 'admin' && ctx.body.role !== 'admin') {
      const admins = db.users.filter((u) => u.role === 'admin');
      if (admins.length <= 1) throw new HttpError(400, 'At least one admin account is required');
    }
    if (row.id === admin.id && ctx.body.blocked === true) throw new HttpError(400, 'You cannot block your own account');
  }
  Object.assign(row, coerce(spec, ctx.body, row));
  if (name === 'users' && ctx.body.password) row.passwordHash = store.hashPassword(String(ctx.body.password));
  store.persistNow();
  store.audit(admin.id, `admin.update.${name}`, row.id);
  json(ctx.res, 200, { row });
}

function adminDelete(ctx) {
  const admin = requireAdmin(ctx);
  const name = ctx.params.name;
  const db = store.getDb();
  if (!Array.isArray(db[name])) throw new HttpError(404, 'Unknown collection');
  const idx = db[name].findIndex((r) => r.id === ctx.params.id);
  if (idx < 0) throw new HttpError(404, 'Row not found');
  const row = db[name][idx];
  if (name === 'users') {
    if (row.id === admin.id) throw new HttpError(400, 'You cannot delete your own account');
    if (row.role === 'admin' && db.users.filter((u) => u.role === 'admin').length <= 1) throw new HttpError(400, 'At least one admin account is required');
  }
  db[name].splice(idx, 1);
  store.persistNow();
  store.audit(admin.id, `admin.delete.${name}`, ctx.params.id);
  json(ctx.res, 200, { ok: true });
}

function adminSettings(ctx) {
  const admin = requireAdmin(ctx);
  const db = store.getDb();
  const body = ctx.body || {};
  const s = db.settings;
  const numeric = ['buyRate', 'sellRate', 'feePercent', 'minDeposit', 'minWithdraw', 'minTransfer', 'bonusAmount'];
  const strings = ['brand', 'fullName', 'slogan', 'accent', 'demoNotice', 'supportEmail', 'supportPhone', 'logoFileId', 'faviconFileId'];
  const booleans = ['maintenance', 'bonusEnabled', 'balanceHiddenByDefault', 'autoSettle'];
  for (const k of numeric) if (k in body) s[k] = round(body[k]);
  for (const k of strings) if (k in body) s[k] = str(body[k], 300);
  for (const k of booleans) if (k in body) s[k] = body[k] === true || body[k] === 'true';
  if (body.labels && typeof body.labels === 'object') s.labels = { ...s.labels, ...body.labels };
  if (body.visibility && typeof body.visibility === 'object') s.visibility = { ...s.visibility, ...body.visibility };
  if (body.theme && typeof body.theme === 'object') {
    const theme = {};
    for (const [k, v] of Object.entries(body.theme)) {
      const val = str(v, 24);
      if (/^#[0-9a-f]{3,8}$/i.test(val)) theme[k] = val;
    }
    s.theme = { ...s.theme, ...theme };
  }
  if (body.header && typeof body.header === 'object') {
    const header = {};
    for (const k of ['search', 'notifications', 'support', 'profile']) {
      if (k in body.header) header[k] = body.header[k] === true || body.header[k] === 'true';
    }
    s.header = { ...s.header, ...header };
  }
  if (Array.isArray(body.quickActions)) {
    s.quickActions = body.quickActions.slice(0, 6).map((q) => ({
      key: str(q.key, 40),
      label: str(q.label, 24),
      icon: str(q.icon || 'more', 20),
      enabled: q.enabled !== false
    }));
  }
  if (Array.isArray(body.marketTabs)) {
    s.marketTabs = body.marketTabs.slice(0, 6).map((t) => ({
      key: str(t.key, 20),
      label: str(t.label, 24),
      enabled: t.enabled !== false
    }));
  }
  if (Array.isArray(body.quickActions)) {
    s.quickActions = body.quickActions
      .map((q) => ({ key: str(q.key, 60), label: str(q.label, 20), icon: str(q.icon, 20) || 'more', enabled: q.enabled !== false }))
      .filter((q) => q.key && q.label);
  }
  if (Array.isArray(body.marketTabs)) {
    s.marketTabs = body.marketTabs
      .map((t) => ({ key: str(t.key, 20), label: str(t.label, 24), enabled: t.enabled !== false }))
      .filter((t) => t.key && t.label);
  }
  if (Array.isArray(body.nav)) s.nav = body.nav.map((n) => ({
    key: str(n.key, 20),
    label: str(n.label, 20),
    to: n.to ? str(n.to, 20) : undefined,
    enabled: n.enabled !== false
  }));
  store.persistNow();
  store.audit(admin.id, 'admin.settings', Object.keys(body).join(','));
  json(ctx.res, 200, { settings: s, config: publicConfig() });
}

function adminOverview(ctx) {
  requireAdmin(ctx);
  const db = store.getDb();
  const sum = (arr, fn) => arr.reduce((a, b) => a + fn(b), 0);
  json(ctx.res, 200, {
    users: db.users.length,
    verifiedUsers: db.users.filter((u) => u.kycStatus === 'Approved').length,
    agents: db.agents.filter((a) => a.enabled).length,
    pendingKyc: db.kyc.filter((k) => k.status === 'Pending').length,
    pendingDeposits: db.deposits.filter((d) => d.status === 'Pending').length,
    pendingWithdrawals: db.withdrawals.filter((w) => w.status === 'Pending').length,
    orders: db.orders.length,
    volumeUsd: round(sum(db.orders.filter((o) => o.status === 'Completed'), (o) => o.amount)),
    depositedBdt: round(sum(db.deposits.filter((d) => d.status === 'Approved'), (d) => d.amount)),
    withdrawnBdt: round(sum(db.withdrawals.filter((w) => w.status === 'Approved'), (w) => w.amount)),
    openTickets: db.tickets.filter((t) => t.status === 'Open').length,
    recentOrders: db.orders.slice(0, 6).map(store.publicOrder),
    recentAudit: db.audit.slice(0, 12)
  });
}

function adminOrderAction(ctx) {
  const admin = requireAdmin(ctx);
  const db = store.getDb();
  const order = db.orders.find((o) => o.id === ctx.params.id);
  if (!order) throw new HttpError(404, 'Order not found');
  const action = ctx.params.action;
  if (action === 'complete') {
    if (order.status === 'Completed') throw new HttpError(400, 'Already completed');
    settleOrder(order, order.kind);
  } else if (action === 'reject') {
    refundOrder(order);
  } else {
    throw new HttpError(400, 'Unknown action');
  }
  store.audit(admin.id, `order.${action}`, order.id);
  json(ctx.res, 200, { order: store.publicOrder(order) });
}

function adminDepositAction(ctx) {
  const admin = requireAdmin(ctx);
  const db = store.getDb();
  const dep = db.deposits.find((d) => d.id === ctx.params.id);
  if (!dep) throw new HttpError(404, 'Deposit not found');
  approveDeposit(dep, admin, ctx.params.action === 'approve' ? 'approve' : 'reject', ctx.body.note);
  json(ctx.res, 200, { deposit: publicDeposit(dep) });
}

function adminWithdrawAction(ctx) {
  const admin = requireAdmin(ctx);
  const db = store.getDb();
  const wd = db.withdrawals.find((w) => w.id === ctx.params.id);
  if (!wd) throw new HttpError(404, 'Withdrawal not found');
  reviewWithdrawal(wd, admin, ctx.params.action === 'approve' ? 'approve' : 'reject', ctx.body.note);
  json(ctx.res, 200, { withdrawal: publicWithdrawal(wd) });
}

function adminKycAction(ctx) {
  const admin = requireAdmin(ctx);
  const db = store.getDb();
  const row = db.kyc.find((k) => k.id === ctx.params.id);
  if (!row) throw new HttpError(404, 'KYC request not found');
  reviewKyc(row, admin, ctx.params.action === 'approve' ? 'approve' : 'reject', ctx.body.reason);
  json(ctx.res, 200, { kyc: row });
}

function adminBonus(ctx) {
  const admin = requireAdmin(ctx);
  const db = store.getDb();
  const user = db.users.find((u) => u.id === ctx.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  const amount = round(ctx.body.amount);
  if (!(amount > 0)) throw new HttpError(400, 'Enter a bonus amount');
  const idemKey = str(ctx.body.idemKey, 60) || `manual:${user.id}:${Date.now()}`;
  const res = store.applyLedger({ userId: user.id, asset: 'usd', delta: amount, type: 'bonus', ref: 'manual', note: str(ctx.body.note, 120) || 'Manual demo bonus', idemKey });
  if (!res.ok) throw new HttpError(400, res.error);
  user.bonusCredited = true;
  store.persistNow();
  store.audit(admin.id, 'user.bonus', `${amount} USD to ${user.email}`);
  json(ctx.res, 200, { user: store.publicUser(user), duplicated: Boolean(res.duplicated) });
}

function adminPassword(ctx) {
  const admin = requireAdmin(ctx);
  const current = String(ctx.body.current || '');
  const next = String(ctx.body.next || '');
  if (!store.verifyPassword(current, admin.passwordHash)) throw new HttpError(400, 'Current password is wrong');
  if (next.length < 8) throw new HttpError(400, 'New password must be at least 8 characters');
  admin.passwordHash = store.hashPassword(next);
  store.destroyUserSessions(admin.id);
  store.persistNow();
  const token = store.createSession(admin.id);
  store.audit(admin.id, 'admin.password', '');
  json(ctx.res, 200, { ok: true }, { 'set-cookie': sessionCookie(ctx.req, token, store.SESSION_TTL_MS / 1000) });
}

/* --------------------------------- router ------------------------------- */

/* Bootstrap payload for the installable shell: the brand is mirrored at the
   top level so lightweight clients (service worker, embeds, install prompt)
   can read the platform identity without parsing the full settings object.
   `config` keeps the complete public settings and `user` the current session. */
function bootstrapPayload(ctx) {
  const config = publicConfig();
  return { brand: config.brand, config, user: ctx.user ? store.publicUser(ctx.user) : null };
}

const routes = [];
function on(method, pattern, handler) {
  routes.push({ method, parts: pattern.split('/').filter(Boolean), handler });
}

on('GET', '/api/health', (ctx) => json(ctx.res, 200, { ok: true, mode: 'demo', service: 'shahinx', time: now() }));
on('GET', '/api/config', (ctx) => json(ctx.res, 200, bootstrapPayload(ctx)));
on('POST', '/api/auth/signup', signup);
on('POST', '/api/auth/login', login);
on('POST', '/api/auth/logout', logout);
on('GET', '/api/auth/me', (ctx) => json(ctx.res, 200, { user: ctx.user ? store.publicUser(ctx.user) : null, config: publicConfig() }));
on('GET', '/api/markets', markets);
on('POST', '/api/markets/:id/favorite', toggleFavorite);
on('GET', '/api/agents', agents);
on('GET', '/api/orders', orderList);
on('POST', '/api/orders', createOrder);
on('GET', '/api/orders/:id', orderDetail);
on('POST', '/api/orders/:id/slip', orderSlip);
on('POST', '/api/orders/:id/paid', orderPaid);
on('POST', '/api/orders/:id/cancel', orderCancel);
on('GET', '/api/deposits', listDeposits);
on('POST', '/api/deposits', createDeposit);
on('GET', '/api/withdrawals', listWithdrawals);
on('POST', '/api/withdrawals', createWithdrawal);
on('GET', '/api/transfers', listTransfers);
on('POST', '/api/transfers', createTransfer);
on('GET', '/api/wallet', wallet);
on('GET', '/api/kyc', kycStatus);
on('POST', '/api/kyc', submitKyc);
on('GET', '/api/support', listTickets);
on('POST', '/api/support', createTicket);
on('POST', '/api/files', uploadFile);
on('GET', '/api/files/:id', sendFile);
on('POST', '/api/account/password', changePassword);
on('GET', '/api/admin/overview', adminOverview);
on('PATCH', '/api/admin/settings', adminSettings);
on('GET', '/api/admin/collection/:name', adminList);
on('POST', '/api/admin/collection/:name', adminCreate);
on('PATCH', '/api/admin/collection/:name/:id', adminUpdate);
on('DELETE', '/api/admin/collection/:name/:id', adminDelete);
on('POST', '/api/admin/orders/:id/:action', adminOrderAction);
on('POST', '/api/admin/deposits/:id/:action', adminDepositAction);
on('POST', '/api/admin/withdrawals/:id/:action', adminWithdrawAction);
on('POST', '/api/admin/kyc/:id/:action', adminKycAction);
on('POST', '/api/admin/users/:id/bonus', adminBonus);
on('POST', '/api/admin/password', adminPassword);

function matchRoute(method, pathname) {
  const parts = pathname.split('/').filter(Boolean);
  for (const route of routes) {
    if (route.method !== method || route.parts.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < parts.length; i += 1) {
      const p = route.parts[i];
      if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(parts[i]);
      else if (p !== parts[i]) { ok = false; break; }
    }
    if (ok) return { route, params };
  }
  return null;
}

/* -------------------------------- static -------------------------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const safe = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(PUBLIC_DIR, safe);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  let stat = null;
  try {
    stat = fs.statSync(filePath);
  } catch {
    stat = null;
  }
  if (!stat || !stat.isFile()) {
    const hasExt = path.extname(filePath) !== '';
    if (hasExt) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    filePath = path.join(PUBLIC_DIR, 'index.html');
    try {
      stat = fs.statSync(filePath);
    } catch {
      res.writeHead(404);
      return res.end('Not found');
    }
  }
  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'content-type': MIME[ext] || 'application/octet-stream',
    'content-length': stat.size,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'SAMEORIGIN'
  };
  if (ext === '.html' || ext === '.webmanifest' || filePath.endsWith('sw.js')) {
    headers['cache-control'] = 'no-cache';
  } else {
    headers['cache-control'] = 'public, max-age=3600';
  }
  if (filePath.endsWith('sw.js')) headers['service-worker-allowed'] = '/';
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}

/* -------------------------------- server -------------------------------- */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (!pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      return res.end('Method not allowed');
    }
    return serveStatic(req, res, pathname);
  }

  const match = matchRoute(req.method, pathname);
  if (!match) return json(res, 404, { error: 'Endpoint not found' });

  const ctx = {
    req,
    res,
    params: match.params,
    query: Object.fromEntries(url.searchParams.entries()),
    body: {},
    user: currentUser(req)
  };

  try {
    if (req.method !== 'GET' && req.method !== 'DELETE') {
      ctx.body = await readBody(req);
    }
    await match.route.handler(ctx);
  } catch (err) {
    if (res.headersSent) return;
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500) console.error('[api]', req.method, pathname, err);
    json(res, status, { error: status >= 500 ? 'Something went wrong. Please try again.' : err.message });
  }
});

server.listen(PORT, HOST, () => {
  store.getDb();
  console.log(`ShahinX exchange server listening on http://${HOST}:${PORT}`);
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
