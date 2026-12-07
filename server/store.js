// SHAHINX EXCHANGE — own database layer.
// A JSON document store with atomic writes + a ledger that never applies the
// same transaction twice (idempotency keys). Demo/simulation data only: no real
// USD, no real BDT, no bank or MFS connection.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

/* ------------------------------ passwords ------------------------------ */

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hash] = parts;
  const known = Buffer.from(hash, 'hex');
  const calc = scryptSync(String(password), salt, 64);
  return known.length === calc.length && timingSafeEqual(known, calc);
}

export function newId(prefix) {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 14)}`;
}

/* -------------------------------- seed --------------------------------- */

const DEFAULT_SETTINGS = {
  brand: 'SHAHINX',
  fullName: 'ShahinX Exchange',
  slogan: 'USD Exchange & P2P Marketplace',
  accent: '#FCD535',
  theme: {
    bg: '#0B0E11',
    card: '#181A20',
    secondary: '#1E2329',
    accent: '#FCD535',
    text: '#FFFFFF',
    muted: '#848E9C',
    up: '#0ECB81',
    line: '#2B3139'
  },
  header: { search: true, notifications: true, support: true, profile: true },
  quickActions: [
    { key: 'deposit', label: 'Deposit', icon: 'deposit', enabled: true },
    { key: 'p2p?side=buy', label: 'Buy USD', icon: 'buy', enabled: true },
    { key: 'p2p?side=sell', label: 'Sell USD', icon: 'sell', enabled: true },
    { key: 'transfer', label: 'Transfer', icon: 'transfer', enabled: true },
    { key: 'more', label: 'More', icon: 'more', enabled: true }
  ],
  marketTabs: [
    { key: 'favorites', label: 'Favorites', enabled: true },
    { key: 'hot', label: 'Hot', enabled: true },
    { key: 'gainers', label: 'Gainers', enabled: true },
    { key: 'losers', label: 'Losers', enabled: true },
    { key: 'volume', label: '24H Volume', enabled: true }
  ],
  demoNotice: 'Experimental demo platform. No real money is charged, paid out or transferred.',
  supportEmail: 'support@shahinx.demo',
  supportPhone: '+880 1700 000000',
  buyRate: 121.2,
  sellRate: 120.1,
  feePercent: 1.5,
  minDeposit: 500,
  minWithdraw: 500,
  minTransfer: 1,
  maintenance: false,
  bonusAmount: 5,
  bonusEnabled: true,
  balanceHiddenByDefault: false,
  labels: { deposit: 'Deposit', withdraw: 'Withdraw', buy: 'Buy USD', sell: 'Sell USD', transfer: 'Transfer', more: 'More' },
  visibility: { balanceCard: true, quickActions: true, slider: true, marketTabs: true, favorites: true, p2p: true, deposit: true, withdraw: true, transfer: true, support: true },
  nav: [
    { key: 'home', label: 'Home', enabled: true },
    { key: 'markets', label: 'Markets', enabled: true },
    { key: 'trade', label: 'Trade', to: 'p2p', enabled: true },
    { key: 'orders', label: 'Orders', enabled: true },
    { key: 'wallet', label: 'Wallet', enabled: true }
  ]
};

function seedMethods() {
  return [
    { id: 'bkash', name: 'bKash', logoFileId: null, color: '#E2136E', enabled: true, order: 1 },
    { id: 'nagad', name: 'Nagad', logoFileId: null, color: '#F58220', enabled: true, order: 2 },
    { id: 'rocket', name: 'Rocket', logoFileId: null, color: '#8C3494', enabled: true, order: 3 },
    { id: 'bank', name: 'Bank Transfer', logoFileId: null, color: '#2E9E5B', enabled: true, order: 4 }
  ];
}

function seedAccounts() {
  return [
    { id: 'acc_bkash', methodId: 'bkash', accountName: 'ShahinX Collection', accountNumber: '01700-000001', instructions: 'Send the exact amount to this bKash number, then upload the receipt with the reference code.', enabled: true },
    { id: 'acc_nagad', methodId: 'nagad', accountName: 'ShahinX Collection', accountNumber: '01800-000002', instructions: 'Send the exact amount to this Nagad number and upload the receipt.', enabled: true },
    { id: 'acc_rocket', methodId: 'rocket', accountName: 'ShahinX Collection', accountNumber: '01900-000003-4', instructions: 'Send the exact amount to this Rocket number and upload the receipt.', enabled: true },
    { id: 'acc_bank', methodId: 'bank', accountName: 'ShahinX Exchange', accountNumber: 'Demo Bank • A/C 0000-1111-2222', instructions: 'Bank transfer takes one business day in production. This demo only records the request.', enabled: true }
  ];
}

function seedAgents() {
  return [
    { id: 'ag_nova', name: 'Nova Exchange', avatarFileId: null, color: '#F0B90B', verified: true, rate: 121.2, min: 50, max: 2000, available: 18500, trades: 12480, success: 99.8, methods: ['bkash', 'nagad'], side: 'both', enabled: true },
    { id: 'ag_orbit', name: 'Orbit Traders', avatarFileId: null, color: '#2E9E5B', verified: true, rate: 120.9, min: 25, max: 1500, available: 9200, trades: 8560, success: 99.5, methods: ['nagad', 'rocket'], side: 'both', enabled: true },
    { id: 'ag_atlas', name: 'Atlas Pay', avatarFileId: null, color: '#4A8CF7', verified: true, rate: 121.4, min: 100, max: 5000, available: 32000, trades: 21300, success: 99.9, methods: ['bank', 'bkash'], side: 'both', enabled: true },
    { id: 'ag_meridian', name: 'Meridian Desk', avatarFileId: null, color: '#8C3494', verified: false, rate: 120.6, min: 50, max: 1000, available: 4800, trades: 640, success: 98.4, methods: ['rocket', 'bank'], side: 'both', enabled: true }
  ];
}

function seedMarkets() {
  return [
    { id: 'usd', symbol: 'USD', name: 'US Dollar', price: 121.2, change: 0.42, volume: 4820000, color: '#26A17B', logoFileId: null, enabled: true, favoriteDefault: true },
    { id: 'usdt', symbol: 'USDT', name: 'Tether USD', price: 121.05, change: 0.18, volume: 3260000, color: '#26A17B', logoFileId: null, enabled: true, favoriteDefault: true },
    { id: 'usdc', symbol: 'USDC', name: 'USD Coin', price: 120.98, change: -0.11, volume: 1980000, color: '#2775CA', logoFileId: null, enabled: true, favoriteDefault: false },
    { id: 'eur', symbol: 'EUR', name: 'Euro', price: 131.4, change: 0.73, volume: 1420000, color: '#4A8CF7', logoFileId: null, enabled: true, favoriteDefault: false },
    { id: 'gbp', symbol: 'GBP', name: 'British Pound', price: 153.8, change: -0.36, volume: 980000, color: '#8C3494', logoFileId: null, enabled: true, favoriteDefault: false },
    { id: 'aed', symbol: 'AED', name: 'UAE Dirham', price: 33.02, change: 0.09, volume: 640000, color: '#2E9E5B', logoFileId: null, enabled: true, favoriteDefault: false },
    { id: 'sar', symbol: 'SAR', name: 'Saudi Riyal', price: 32.31, change: -0.22, volume: 410000, color: '#F0B90B', logoFileId: null, enabled: true, favoriteDefault: false }
  ];
}

function seedBanners() {
  return [
    { id: 'bn_1', title: 'Zero-fee USD deposits this week', subtitle: 'Top up your demo wallet with bKash, Nagad or Rocket in seconds.', imageFileId: null, cta: 'Deposit now', ctaLink: 'deposit', tone: 'gold', enabled: true, order: 1 },
    { id: 'bn_2', title: 'P2P rates from 120.10 BDT', subtitle: 'Compare verified merchants and lock the best demo rate.', imageFileId: null, cta: 'Open P2P', ctaLink: 'p2p', tone: 'dark', enabled: true, order: 2 },
    { id: 'bn_3', title: 'Refer a friend, earn demo bonus', subtitle: 'Verified accounts receive a one-time demo credit from the admin panel.', imageFileId: null, cta: 'Invite friends', ctaLink: 'profile', tone: 'teal', enabled: true, order: 3 }
  ];
}

function seedNotifications() {
  return [
    { id: 'nt_1', title: 'Welcome to ShahinX', body: 'Your demo wallet is ready. Explore P2P offers and the market board.', audience: 'all', enabled: true, createdAt: new Date().toISOString() },
    { id: 'nt_2', title: 'Faster KYC review', body: 'Upload one document and the demo admin approves it instantly.', audience: 'all', enabled: true, createdAt: new Date().toISOString() }
  ];
}

function seedAdmin(users) {
  const email = (process.env.ADMIN_EMAIL || 'admin@shahinx.demo').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'Admin@6126';
  if (users.some((u) => u.role === 'admin')) return users;
  users.push({
    id: 'adm_root',
    name: 'Platform Admin',
    email,
    passwordHash: hashPassword(password),
    role: 'admin',
    usd: 0,
    bdt: 0,
    frozenUsd: 0,
    frozenBdt: 0,
    kycStatus: 'Approved',
    kycReason: '',
    bonusCredited: false,
    blocked: false,
    createdAt: new Date().toISOString()
  });
  return users;
}

function freshDb() {
  const users = seedAdmin([]);
  return {
    version: 2,
    settings: { ...DEFAULT_SETTINGS, nav: DEFAULT_SETTINGS.nav.map((n) => ({ ...n })) },
    methods: seedMethods(),
    accounts: seedAccounts(),
    agents: seedAgents(),
    markets: seedMarkets(),
    banners: seedBanners(),
    notifications: seedNotifications(),
    users,
    sessions: [],
    orders: [],
    deposits: [],
    withdrawals: [],
    transfers: [],
    kyc: [],
    tickets: [],
    ledger: [],
    favorites: [],
    files: [],
    audit: [],
    idem: {}
  };
}

/* ------------------------------ persistence ---------------------------- */

let db = null;
let writeTimer = null;

function ensureDirs() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function normalize(data) {
  const base = freshDb();
  if (!data || typeof data !== 'object') return base;
  const out = { ...base };
  const arrays = ['methods', 'accounts', 'agents', 'markets', 'banners', 'notifications', 'users', 'sessions', 'orders', 'deposits', 'withdrawals', 'transfers', 'kyc', 'tickets', 'ledger', 'favorites', 'files', 'audit'];
  for (const key of arrays) {
    out[key] = Array.isArray(data[key]) ? data[key] : base[key];
  }
  out.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  out.settings.labels = { ...DEFAULT_SETTINGS.labels, ...((data.settings || {}).labels || {}) };
  out.settings.visibility = { ...DEFAULT_SETTINGS.visibility, ...((data.settings || {}).visibility || {}) };
  out.settings.theme = { ...DEFAULT_SETTINGS.theme, ...((data.settings || {}).theme || {}) };
  out.settings.header = { ...DEFAULT_SETTINGS.header, ...((data.settings || {}).header || {}) };
  out.settings.quickActions = Array.isArray((data.settings || {}).quickActions) && data.settings.quickActions.length ? data.settings.quickActions : DEFAULT_SETTINGS.quickActions.map((q) => ({ ...q }));
  out.settings.marketTabs = Array.isArray((data.settings || {}).marketTabs) && data.settings.marketTabs.length ? data.settings.marketTabs : DEFAULT_SETTINGS.marketTabs.map((t) => ({ ...t }));
  out.settings.nav = Array.isArray((data.settings || {}).nav) && data.settings.nav.length ? data.settings.nav : DEFAULT_SETTINGS.nav.map((n) => ({ ...n }));
  out.idem = data.idem && typeof data.idem === 'object' ? data.idem : {};
  out.audit = out.audit.slice(0, 800);
  out.ledger = out.ledger.slice(0, 4000);
  seedAdmin(out.users);
  return out;
}

export function getDb() {
  if (db) return db;
  ensureDirs();
  let parsed = null;
  try {
    parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    parsed = null;
  }
  db = normalize(parsed);
  db.sessions = db.sessions.filter((s) => s.expiresAt > Date.now());
  persistNow();
  return db;
}

export function persist() {
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    persistNow();
  }, 40);
}

export function persistNow() {
  if (!db) return;
  ensureDirs();
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

/* ------------------------------- sessions ------------------------------ */

export function createSession(userId) {
  const data = getDb();
  const token = randomBytes(32).toString('hex');
  data.sessions.push({ token, userId, createdAt: Date.now(), expiresAt: Date.now() + SESSION_TTL_MS });
  data.sessions = data.sessions.filter((s) => s.expiresAt > Date.now());
  persistNow();
  return token;
}

export function destroySession(token) {
  const data = getDb();
  if (!token) return;
  const before = data.sessions.length;
  data.sessions = data.sessions.filter((s) => s.token !== token);
  if (data.sessions.length !== before) persistNow();
}

export function destroyUserSessions(userId) {
  const data = getDb();
  data.sessions = data.sessions.filter((s) => s.userId !== userId);
  persistNow();
}

export function userFromToken(token) {
  if (!token) return null;
  const data = getDb();
  const session = data.sessions.find((s) => s.token === token && s.expiresAt > Date.now());
  if (!session) return null;
  const user = data.users.find((u) => u.id === session.userId);
  if (!user || user.blocked) return null;
  return user;
}

/* ------------------------------- helpers ------------------------------- */

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const round = (v) => Math.round(num(v) * 100) / 100;

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || 'user',
    usd: round(user.usd),
    bdt: round(user.bdt),
    frozenUsd: round(user.frozenUsd),
    frozenBdt: round(user.frozenBdt),
    kycStatus: user.kycStatus || 'Not submitted',
    kycReason: user.kycReason || '',
    blocked: Boolean(user.blocked),
    createdAt: user.createdAt
  };
}

export function publicMethod(m) {
  return { id: m.id, name: m.name, logoFileId: m.logoFileId || null, color: m.color || '#F0B90B', enabled: Boolean(m.enabled), order: num(m.order) };
}

export function publicAgent(a) {
  return {
    id: a.id,
    name: a.name,
    avatarFileId: a.avatarFileId || null,
    color: a.color || '#F0B90B',
    verified: Boolean(a.verified),
    rate: round(a.rate),
    min: num(a.min),
    max: num(a.max),
    available: round(a.available),
    trades: num(a.trades),
    success: num(a.success),
    methods: Array.isArray(a.methods) ? a.methods : [],
    side: a.side || 'both',
    enabled: Boolean(a.enabled)
  };
}

export function publicMarket(m) {
  return {
    id: m.id,
    symbol: m.symbol,
    name: m.name,
    price: round(m.price),
    change: round(m.change),
    volume: num(m.volume),
    color: m.color || '#F0B90B',
    logoFileId: m.logoFileId || null,
    enabled: Boolean(m.enabled)
  };
}

export function publicOrder(o) {
  return {
    id: o.id,
    kind: o.kind,
    userId: o.userId,
    userName: o.userName,
    agentId: o.agentId,
    agentName: o.agentName,
    amount: round(o.amount),
    rate: round(o.rate),
    total: round(o.total),
    method: o.method,
    status: o.status,
    slipFileId: o.slipFileId || null,
    note: o.note || '',
    created: o.createdAt,
    updated: o.updatedAt
  };
}

export function audit(actorId, action, detail) {
  const data = getDb();
  data.audit.unshift({ id: newId('au'), actorId, action, detail: detail || '', at: new Date().toISOString() });
  data.audit = data.audit.slice(0, 800);
  persist();
}

/* --------------------------- ledger / balances -------------------------- */

/**
 * Apply a balance change exactly once per idempotency key.
 * assets: 'usd' | 'bdt'. Direction is handled by the caller via signed delta.
 * Returns { ok, duplicated, entry, error }.
 */
export function applyLedger({ userId, asset, delta, type, ref, note, idemKey }) {
  const data = getDb();
  const user = data.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: 'User not found' };
  if (idemKey) {
    const seen = data.idem[idemKey];
    if (seen) return { ok: true, duplicated: true, entry: seen };
  }
  const field = asset === 'usd' ? 'usd' : 'bdt';
  const frozenField = asset === 'usd' ? 'frozenUsd' : 'frozenBdt';
  const next = round(num(user[field]) + num(delta));
  if (next < -0.001) return { ok: false, error: 'Insufficient balance' };
  user[field] = Math.max(0, next);
  const entry = {
    id: newId('tx'),
    userId,
    asset,
    delta: round(delta),
    balance: round(user[field]),
    frozen: round(user[frozenField]),
    type,
    ref: ref || '',
    note: note || '',
    at: new Date().toISOString()
  };
  data.ledger.unshift(entry);
  data.ledger = data.ledger.slice(0, 4000);
  if (idemKey) data.idem[idemKey] = entry;
  persistNow();
  return { ok: true, entry };
}

/** Move money between available and frozen for the same asset. */
export function freeze({ userId, asset, amount }) {
  const data = getDb();
  const user = data.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: 'User not found' };
  const field = asset === 'usd' ? 'usd' : 'bdt';
  const frozenField = asset === 'usd' ? 'frozenUsd' : 'frozenBdt';
  const amt = round(amount);
  if (num(user[field]) + 0.001 < amt) return { ok: false, error: 'Insufficient available balance' };
  user[field] = round(num(user[field]) - amt);
  user[frozenField] = round(num(user[frozenField]) + amt);
  persistNow();
  return { ok: true };
}

export function unfreeze({ userId, asset, amount, release = false }) {
  const data = getDb();
  const user = data.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: 'User not found' };
  const field = asset === 'usd' ? 'usd' : 'bdt';
  const frozenField = asset === 'usd' ? 'frozenUsd' : 'frozenBdt';
  const amt = round(amount);
  user[frozenField] = round(Math.max(0, num(user[frozenField]) - amt));
  if (release) user[field] = round(num(user[field]) + amt);
  persistNow();
  return { ok: true };
}

/** Consume frozen funds permanently (approved withdrawal). */
export function settleFrozen({ userId, asset, amount }) {
  const data = getDb();
  const user = data.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: 'User not found' };
  const frozenField = asset === 'usd' ? 'frozenUsd' : 'frozenBdt';
  user[frozenField] = round(Math.max(0, num(user[frozenField]) - round(amount)));
  persistNow();
  return { ok: true };
}

/** Record a ledger row without changing available balance (used with freeze). */
export function recordLedger({ userId, asset, delta = 0, type, ref, note, idemKey }) {
  const data = getDb();
  const user = data.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: 'User not found' };
  if (idemKey && data.idem[idemKey]) return { ok: true, duplicated: true, entry: data.idem[idemKey] };
  const entry = {
    id: newId('tx'),
    userId,
    asset,
    delta: round(delta),
    balance: round(num(user[asset === 'usd' ? 'usd' : 'bdt'])),
    frozen: round(num(user[asset === 'usd' ? 'frozenUsd' : 'frozenBdt'])),
    type,
    ref: ref || '',
    note: note || '',
    at: new Date().toISOString()
  };
  data.ledger.unshift(entry);
  data.ledger = data.ledger.slice(0, 4000);
  if (idemKey) data.idem[idemKey] = entry;
  persistNow();
  return { ok: true, entry };
}

/* -------------------------------- files -------------------------------- */

export function saveFile({ ownerId, purpose, name, mime, buffer }) {
  const data = getDb();
  const id = newId('file');
  const ext = (String(mime).split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 8);
  const fileName = `${id}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, fileName), buffer);
  const record = {
    id,
    ownerId,
    purpose,
    name: String(name || 'upload').slice(0, 120),
    mime,
    size: buffer.length,
    file: fileName,
    createdAt: new Date().toISOString()
  };
  data.files.push(record);
  persistNow();
  return record;
}

export function readFile(record) {
  try {
    return fs.readFileSync(path.join(UPLOAD_DIR, record.file));
  } catch {
    return null;
  }
}

export function findFile(id) {
  return getDb().files.find((f) => f.id === id) || null;
}

export function removeFile(id) {
  const data = getDb();
  const idx = data.files.findIndex((f) => f.id === id);
  if (idx < 0) return false;
  const rec = data.files[idx];
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, rec.file));
  } catch {
    /* ignore */
  }
  data.files.splice(idx, 1);
  persistNow();
  return true;
}

export const STORAGE = { DATA_DIR, UPLOAD_DIR, DB_FILE };
export { DEFAULT_SETTINGS };
