// SHAHIN USD EXCHANGE — demo-only data store.
// Own database layer: a JSON document store with atomic writes, plus a file
// storage directory for KYC documents and demo payment slips.
// Everything here is simulation data: no real USD, no real payments.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT, 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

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

/* -------------------------------- seed --------------------------------- */

function seedAgents() {
  return [
    { id: 'ag_alpha', name: 'Demo Agent Alpha', verified: true, rate: 120.5, min: 50, max: 1000, available: 2500, trades: 1245, success: 99.8, method: 'Nagad', number: '01XXXXXXXXX', enabled: true },
    { id: 'ag_beta', name: 'Demo Agent Beta', verified: true, rate: 120.6, min: 25, max: 800, available: 1250, trades: 856, success: 99.5, method: 'Rocket', number: '01XXXXXXXXX', enabled: true },
    { id: 'ag_gamma', name: 'Demo Agent Gamma', verified: false, rate: 120.65, min: 100, max: 1500, available: 3200, trades: 623, success: 98.9, method: 'Bank Transfer', number: 'SAMPLE-ACCOUNT', enabled: true }
  ];
}

function seedMethods() {
  return [
    { id: 'nagad', name: 'Nagad', enabled: true },
    { id: 'rocket', name: 'Rocket', enabled: true },
    { id: 'bank', name: 'Bank Transfer', enabled: true }
  ];
}

function seedSettings() {
  return {
    brand: 'SHAHIN EXCHANGE',
    rate: 120.5,
    bonus: 100,
    bonusEnabled: true,
    banner: 'Explore the demo marketplace, sample agent offers and simulated order flow.'
  };
}

function seedAdmin(users) {
  const email = (process.env.ADMIN_EMAIL || 'admin@shahin.demo').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'Admin@6126';
  if (users.some((u) => u.role === 'admin')) return users;
  users.push({
    id: 'adm_root',
    name: 'Demo Admin',
    email,
    passwordHash: hashPassword(password),
    role: 'admin',
    balance: 0,
    bonus: 0,
    pendingBonus: 0,
    bonusCredited: false,
    kycStatus: 'Approved',
    createdAt: new Date().toISOString()
  });
  return users;
}

function freshDb() {
  const users = seedAdmin([]);
  return {
    version: 1,
    settings: seedSettings(),
    methods: seedMethods(),
    agents: seedAgents(),
    users,
    sessions: [],
    orders: [],
    kyc: [],
    files: [],
    audit: []
  };
}

/* ------------------------------ persistence ---------------------------- */

let db = null;
let writeTimer = null;

function ensureDirs() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function readFromDisk() {
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return normalize(parsed);
  } catch {
    return null;
  }
}

function normalize(data) {
  const base = freshDb();
  if (!data || typeof data !== 'object') return base;
  const out = {
    version: 1,
    settings: { ...base.settings, ...(data.settings || {}) },
    methods: Array.isArray(data.methods) && data.methods.length ? data.methods : base.methods,
    agents: Array.isArray(data.agents) ? data.agents : base.agents,
    users: Array.isArray(data.users) ? data.users : base.users,
    sessions: Array.isArray(data.sessions) ? data.sessions : [],
    orders: Array.isArray(data.orders) ? data.orders : [],
    kyc: Array.isArray(data.kyc) ? data.kyc : [],
    files: Array.isArray(data.files) ? data.files : [],
    audit: Array.isArray(data.audit) ? data.audit.slice(0, 500) : []
  };
  seedAdmin(out.users);
  return out;
}

export function getDb() {
  if (db) return db;
  ensureDirs();
  db = readFromDisk() || freshDb();
  db.sessions = (db.sessions || []).filter((s) => s.expiresAt > Date.now());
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
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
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

export function userFromToken(token) {
  if (!token) return null;
  const data = getDb();
  const session = data.sessions.find((s) => s.token === token && s.expiresAt > Date.now());
  if (!session) return null;
  return data.users.find((u) => u.id === session.userId) || null;
}

/* ------------------------------- helpers ------------------------------- */

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || 'user',
    balance: Number(user.balance || 0),
    bonus: Number(user.bonus || 0),
    pendingBonus: Number(user.pendingBonus || 0),
    kycStatus: user.kycStatus || 'Not submitted',
    createdAt: user.createdAt
  };
}

export function publicAgent(agent) {
  return {
    id: agent.id,
    name: agent.name,
    verified: Boolean(agent.verified),
    rate: Number(agent.rate || 0),
    min: Number(agent.min || 0),
    max: Number(agent.max || 0),
    available: Number(agent.available || 0),
    trades: Number(agent.trades || 0),
    success: Number(agent.success || 0),
    method: agent.method,
    number: agent.number,
    enabled: Boolean(agent.enabled)
  };
}

export function publicOrder(order) {
  return {
    id: order.id,
    userId: order.userId,
    agent: order.agentName,
    agentId: order.agentId,
    amount: Number(order.amount || 0),
    rate: Number(order.rate || 0),
    total: Number(order.total || 0),
    method: order.method,
    status: order.status,
    hasSlip: Boolean(order.slipFileId),
    slipFileId: order.slipFileId || null,
    credited: Boolean(order.credited),
    created: order.createdAt,
    updated: order.updatedAt
  };
}

export function audit(actorId, action, detail) {
  const data = getDb();
  data.audit.unshift({ id: randomUUID(), actorId, action, detail: detail || '', at: new Date().toISOString() });
  data.audit = data.audit.slice(0, 500);
  persist();
}

export function nextOrderId() {
  const data = getDb();
  let id;
  do {
    id = 'DEMO-' + Date.now().toString().slice(-10);
  } while (data.orders.some((o) => o.id === id));
  return id;
}

export function saveFile({ ownerId, purpose, name, mime, buffer }) {
  const data = getDb();
  const id = 'file_' + randomUUID().replace(/-/g, '').slice(0, 16);
  const ext = (mime.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 8);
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
  persist();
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

export const STORAGE = { DATA_DIR, UPLOAD_DIR, DB_FILE };
export { SESSION_TTL_MS };
