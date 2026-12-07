/* SHAHIN USD EXCHANGE — demo-only frontend.
   The markup, CSS classes and page structure below follow the supplied design
   reference file exactly; only the data source changed (AppJet backend API).
   Every activity stays a simulation: no real USD and no real payment. */

const $ = (s) => document.querySelector(s);
const app = $('#app');

const state = {
  config: { brand: 'SHAHIN EXCHANGE', rate: 120.5, bonus: 100, bonusEnabled: true, banner: '', methods: [] },
  user: null,
  wallet: null,
  agents: [],
  adminTab: 'overview',
  editingAgent: null,
  lastOrderId: sessionStorage.getItem('lastOrder') || null,
  selectedAgentId: sessionStorage.getItem('selectedAgent') || null
};

/* ------------------------------- helpers -------------------------------- */

async function api(path, options = {}) {
  const opts = { method: options.method || 'GET', credentials: 'same-origin', headers: {} };
  if (options.body !== undefined) {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(options.body);
  }
  const res = await fetch(path, opts);
  let data = {};
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function money(n) { return '$' + Number(n || 0).toFixed(2); }
function toast(t) {
  const x = $('#toast');
  x.textContent = t;
  x.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => x.classList.remove('show'), 2400);
}
function go(p) {
  // Re-render even when the hash is unchanged (e.g. admin login on /#admin6126).
  if (location.hash.slice(1) === p) { page(); return; }
  location.hash = p;
}
function applyConfig(cfg) {
  if (!cfg) return;
  state.config = { ...state.config, ...cfg };
  $('#brandName').textContent = state.config.brand;
  document.title = `${state.config.brand} — Demo`;
}
function setUser(user) {
  state.user = user;
  const av = $('#profileBtn');
  if (av) av.textContent = user && user.name ? user.name.trim().charAt(0).toUpperCase() : 'U';
}
async function refreshUser() {
  try {
    const me = await api('/api/auth/me');
    setUser(me.user);
    applyConfig(me.config);
  } catch { /* offline demo */ }
}

/* ------------------------------- routing -------------------------------- */

const pages = {};

async function page() {
  const p = location.hash.slice(1) || 'home';
  document.querySelectorAll('.bottom-nav button').forEach((b) => b.classList.toggle('active', b.dataset.go === p));
  const fn = pages[p] || pages.home;
  try {
    await fn();
  } catch (err) {
    app.innerHTML = `<div class="empty">${esc(err.message)}</div>`;
  }
  window.scrollTo({ top: 0 });
}

/* --------------------------------- home --------------------------------- */

pages.home = async function home() {
  const u = state.user;
  let wallet = null;
  if (u) {
    try { const d = await api('/api/wallet'); wallet = d.wallet; state.wallet = wallet; } catch { /* keep */ }
  }
  app.innerHTML = `<div class="row"><div><div class="muted tiny">Welcome back${u ? ', ' + esc(u.name) : ''}</div><h1 class="title">Overview</h1></div><span class="pill">DEMO ACCOUNT</span></div><section class="card balance-card"><div class="row"><span class="muted tiny">Estimated Total Balance</span><span class="muted tiny">◎</span></div><div class="balance">${money(wallet ? wallet.balance : 0)} <small class="muted" style="font-size:13px">USD</small></div><div class="row"><span class="muted tiny">Demo wallet balance</span><button class="btn small" data-go="wallet">My Wallet</button></div></section><div class="actions"><button class="action" data-go="p2p"><b>＋</b>Buy USD</button><button class="action" data-go="p2p"><b>⇄</b>Sell USD</button><button class="action" data-act="toast" data-msg="Internal demo transfer is not enabled"><b>↗</b>Transfer</button><button class="action" data-go="wallet"><b>▣</b>Assets</button></div><div class="banner"><strong>Welcome to ${esc(state.config.brand)}</strong><p class="tiny">${esc(state.config.banner || 'Explore the demo marketplace, sample agent offers and simulated order flow.')}</p><button class="btn small" data-go="p2p">Explore P2P</button></div><h3 class="section-title">Your account</h3><div class="grid2"><div class="stat"><span class="muted tiny">KYC Status</span><b>${esc(u ? u.kycStatus : 'Not submitted')}</b></div><div class="stat"><span class="muted tiny">Demo Bonus</span><b>${money(u ? u.bonus : 0)}</b></div></div><h3 class="section-title">Market snapshot</h3><div class="card row"><div><b>USD / BDT</b><div class="muted tiny">Illustrative demo rate</div></div><b>৳${Number(state.config.rate).toFixed(2)}</b></div><div class="notice">All figures, agent offers and balances are fictional. No payment or currency exchange takes place.</div>`;
};

/* ---------------------------------- p2p --------------------------------- */

pages.p2p = async function p2p() {
  const d = await api('/api/agents');
  state.agents = d.agents;
  const methods = state.config.methods.filter((m) => m.enabled);
  app.innerHTML = `<h1 class="title">P2P Trading</h1><div class="tabs"><button class="active">Buy USD</button><button data-act="toast" data-msg="Sell USD is simulated in this prototype">Sell USD</button></div><div class="form-row"><label>Pay with</label><div class="filters">${methods.map((m) => `<button class="chip" data-act="filter-method" data-id="${esc(m.id)}">${esc(m.name)}</button>`).join('')}<button class="chip active" data-act="filter-method" data-id="all">All methods</button></div></div><div class="row"><span class="muted tiny">Available demo offers</span><span class="muted tiny">${state.agents.length} agents</span></div><div id="agentList">${agentCards(state.agents)}</div><div class="notice">Demo marketplace only. Agent names, rates, numbers, trade counts and balances are sample data. Sample payment references must never be used to send money.</div>`;
};

function agentCards(list) {
  return list.map((a) => `<article class="agent"><div class="agent-head"><div class="agent-logo">${esc(a.name[0])}</div><div style="flex:1"><b>${esc(a.name)} ${a.verified ? '<span class="verified">●</span>' : ''}</b><div class="muted tiny">${a.trades.toLocaleString()} demo trades · ${a.success}% success</div></div><span class="badge">Demo</span></div><div class="price">৳${Number(a.rate).toFixed(2)} <span class="muted" style="font-size:12px;font-weight:500">/ USD</span></div><div class="agent-meta"><span>Available: <b>${money(a.available)}</b></span><span>Payment: <b>${esc(a.method)}</b></span><span>Limit: <b>$${a.min}–$${a.max}</b></span><span>Reference: <b>${esc(a.number)}</b></span></div><div class="agent-foot"><span class="muted tiny">SAMPLE · NOT FOR PAYMENT</span><button class="btn small" data-act="start-buy" data-id="${esc(a.id)}">Buy USD</button></div></article>`).join('') || '<div class="empty">No demo offers available</div>';
}

function filterMethod(id, el) {
  document.querySelectorAll('.chip').forEach((x) => x.classList.remove('active'));
  el.classList.add('active');
  const methodName = id === 'all' ? null : (state.config.methods.find((m) => m.id === id) || {}).name;
  const arr = state.agents.filter((a) => !methodName || a.method.toLowerCase() === String(methodName).toLowerCase());
  $('#agentList').innerHTML = agentCards(arr);
}

function startBuy(id) {
  if (!state.user) { toast('Please sign up or log in first'); go('login'); return; }
  state.selectedAgentId = id;
  sessionStorage.setItem('selectedAgent', id);
  go('buy');
}

/* --------------------------------- buy ---------------------------------- */

pages.buy = async function buyPage() {
  if (!state.user) { toast('Please sign up or log in first'); go('login'); return; }
  let agent = state.agents.find((a) => a.id === state.selectedAgentId);
  if (!agent) {
    const d = await api('/api/agents');
    state.agents = d.agents;
    agent = state.agents.find((a) => a.id === state.selectedAgentId);
  }
  if (!agent) { go('p2p'); return; }
  const methods = state.config.methods.filter((m) => m.enabled);
  app.innerHTML = `<button class="btn secondary small" data-go="p2p">← Back to P2P</button><h1 class="title" style="margin-top:15px">Buy USD · Demo Order</h1><div class="card"><div class="row"><b>${esc(agent.name)}</b><span class="badge">Demo Agent</span></div><div class="muted tiny">${esc(agent.method)} · SAMPLE NOT FOR PAYMENT</div><div class="price">৳${Number(agent.rate).toFixed(2)} / USD</div><div class="muted tiny">Available ${money(agent.available)} · Limits $${agent.min}–$${agent.max}</div></div><div class="form-row"><label>How much USD do you want to buy?</label><input class="input" id="buyAmount" type="number" min="${agent.min}" max="${agent.max}" value="${agent.min}" data-input="calc-buy" data-rate="${agent.rate}"></div><div class="form-row"><label>Payment method</label><select id="buyMethod">${methods.map((m) => `<option ${m.name === agent.method ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div><div class="card"><div class="summary-line"><span class="muted">USD amount</span><b id="sumUsd">${money(agent.min)}</b></div><div class="summary-line"><span class="muted">Demo rate</span><b>৳${Number(agent.rate).toFixed(2)}</b></div><div class="summary-line"><span class="muted">Total BDT (illustrative)</span><b id="sumBdt">৳${(agent.min * agent.rate).toFixed(2)}</b></div></div><div class="notice">This is a simulated order. No money will be requested or transferred. The sample reference shown after order creation is not a payment destination.</div><button class="btn full" data-act="create-order" data-id="${esc(agent.id)}">Create Demo Order</button>`;
};

function calcBuy(rate) {
  const n = Math.max(0, Number($('#buyAmount').value || 0));
  $('#sumUsd').textContent = money(n);
  $('#sumBdt').textContent = '৳' + (n * rate).toFixed(2);
}

async function createOrder(agentId) {
  const amount = Number($('#buyAmount').value);
  try {
    const d = await api('/api/orders', { method: 'POST', body: { agentId, amount, method: $('#buyMethod').value } });
    state.lastOrderId = d.order.id;
    sessionStorage.setItem('lastOrder', d.order.id);
    toast('Demo order created');
    go('order');
  } catch (err) { toast(err.message); }
}

/* -------------------------------- order --------------------------------- */

pages.order = async function orderPage() {
  if (!state.user) { go('login'); return; }
  const id = state.lastOrderId;
  if (!id) { go('p2p'); return; }
  let order;
  try {
    const d = await api(`/api/orders/${encodeURIComponent(id)}`);
    order = d.order;
  } catch { go('p2p'); return; }
  const slip = order.hasSlip
    ? `<a class="btn secondary small" style="margin-top:10px;display:inline-block" href="/api/files/${esc(order.slipFileId)}" target="_blank" rel="noopener">View stored demo slip</a><p class="tiny" style="color:var(--yellow)">DEMO RECEIPT STORED ON SERVER — NOT A PAYMENT</p>`
    : '';
  app.innerHTML = `<button class="btn secondary small" data-go="p2p">← P2P</button><h1 class="title" style="margin-top:15px">Order Details</h1><div class="card"><div class="row"><span class="muted tiny">Order number</span><b>${esc(order.id)}</b></div><div class="summary-line"><span>USD to buy</span><b>${money(order.amount)}</b></div><div class="summary-line"><span>Demo BDT rate</span><b>৳${order.rate}</b></div><div class="summary-line"><span>Payment method</span><b>${esc(order.method)}</b></div><div class="summary-line"><span>Total BDT</span><b>৳${order.total.toFixed(2)}</b></div><div class="summary-line"><span>Agent</span><b>${esc(order.agent)}</b></div><div class="summary-line"><span>Status</span><b class="success">${esc(order.status)}</b></div></div><div class="card"><b>Demo Payment Confirmation</b><p class="muted tiny">A sample payment slip can be previewed for UI testing. Do not upload a real receipt.</p><input class="input" type="file" accept="image/*" id="mockSlip" data-change="slip" data-id="${esc(order.id)}"><div id="slipPreview"></div>${slip}<button class="btn full" style="margin-top:12px" data-act="confirm-demo" data-id="${esc(order.id)}">Confirm Demo Payment</button></div><div class="notice">DEMO ONLY: no payment is made, no agent is contacted, and this order has no real-world value.</div>`;
};

async function uploadSlip(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { toast('Choose an image file'); return; }
  if (file.size > 3 * 1024 * 1024) { toast('Image must be smaller than 3MB'); return; }
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  $('#slipPreview').innerHTML = `<img src="${data}" style="max-width:100%;max-height:160px;margin-top:10px;border-radius:8px"><p class="tiny" style="color:var(--yellow)">DEMO RECEIPT PREVIEW — NOT A PAYMENT</p>`;
  try {
    await api(`/api/orders/${encodeURIComponent(input.dataset.id)}/slip`, {
      method: 'POST',
      body: { name: file.name, mime: file.type, data }
    });
    toast('Demo slip stored on the server');
  } catch (err) { toast(err.message); }
}

async function confirmDemo(id) {
  try {
    await api(`/api/orders/${encodeURIComponent(id)}/confirm`, { method: 'POST', body: {} });
    toast('Demo confirmation recorded');
    await refreshUser();
    pages.order();
  } catch (err) { toast(err.message); }
}

/* -------------------------------- wallet -------------------------------- */

pages.wallet = async function wallet() {
  const u = state.user;
  let w = { balance: 0, bonus: 0, pendingBonus: 0, kycStatus: 'Not submitted', orders: [] };
  if (u) {
    try { const d = await api('/api/wallet'); w = d.wallet; state.wallet = w; } catch { /* keep */ }
  }
  const activity = w.orders.map((o) => `<div class="card row"><div><b>${esc(o.id)}</b><div class="muted tiny">${esc(o.status)}</div></div><b>${money(o.amount)}</b></div>`).join('');
  app.innerHTML = `<h1 class="title">Wallet</h1><div class="card balance-card"><span class="muted tiny">Total Demo USD</span><div class="balance">${money(w.balance)}</div><span class="pill">NOT WITHDRAWABLE</span></div><div class="grid2"><div class="stat"><span class="muted tiny">Demo Bonus</span><b>${money(w.bonus)}</b></div><div class="stat"><span class="muted tiny">Pending Bonus</span><b>${money(w.pendingBonus)}</b></div></div><h3 class="section-title">Recent activity</h3>${activity || '<div class="empty">No demo transactions yet</div>'}${u ? '' : '<div class="notice">Log in to see your demo wallet and order history.</div>'}`;
};

/* -------------------------------- profile ------------------------------- */

pages.profile = async function profile() {
  const u = state.user;
  app.innerHTML = `<h1 class="title">Profile</h1>${u ? `<div class="card"><div class="agent-head"><div class="agent-logo">${esc((u.name[0] || 'U').toUpperCase())}</div><div><b>${esc(u.name)}</b><div class="muted tiny">${esc(u.email)}</div></div></div><div class="summary-line"><span>KYC status</span><b>${esc(u.kycStatus)}</b></div><div class="summary-line"><span>Demo user ID</span><b>${esc(u.id)}</b></div></div><button class="btn full" data-go="kyc">Submit Demo KYC</button>${u.role === 'admin' ? '<button class="btn ghost full" style="margin-top:8px" data-go="admin6126">Open Admin Panel</button>' : ''}<button class="btn secondary full" style="margin-top:8px" data-act="logout">Log out</button>` : `<div class="card"><h3>Welcome</h3><p class="muted tiny">Sign in to access your demo account.</p><button class="btn full" data-go="login">Log in</button><button class="btn secondary full" style="margin-top:8px" data-go="signup">Create account</button></div>`}<div class="notice">Use fictional test information only. This prototype does not verify real identities.</div>`;
};

/* -------------------------------- signup -------------------------------- */

pages.signup = async function signup() {
  app.innerHTML = `<h1 class="title">Create account</h1><div class="notice">Demo registration. Do not enter real identity documents or sensitive personal information.</div><div class="form-row"><label>Full name</label><input class="input" id="suName" placeholder="Demo User"></div><div class="form-row"><label>Email</label><input class="input" id="suEmail" type="email" placeholder="demo@example.test"></div><div class="form-row"><label>Password</label><input class="input" id="suPass" type="password" placeholder="Create password"></div><button class="btn full" data-act="do-signup">Create Demo Account</button><p class="muted tiny">Already registered? <a href="#login">Log in</a></p>`;
};

async function doSignup() {
  const name = $('#suName').value.trim();
  const email = $('#suEmail').value.trim();
  const password = $('#suPass').value;
  if (!name || !email || password.length < 6) { toast('Enter name, email and 6+ character password'); return; }
  try {
    const d = await api('/api/auth/signup', { method: 'POST', body: { name, email, password } });
    setUser(d.user);
    applyConfig(d.config);
    toast('Demo account created');
    go('kyc');
  } catch (err) { toast(err.message); }
}

/* --------------------------------- login -------------------------------- */

pages.login = async function login() {
  app.innerHTML = `<h1 class="title">Log in</h1><div class="form-row"><label>Email</label><input class="input" id="liEmail" type="email"></div><div class="form-row"><label>Password</label><input class="input" id="liPass" type="password"></div><button class="btn full" data-act="do-login">Log in</button><p class="muted tiny">New here? <a href="#signup">Create account</a></p>`;
};

async function doLogin() {
  const email = $('#liEmail').value.trim();
  const password = $('#liPass').value;
  try {
    const d = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    setUser(d.user);
    applyConfig(d.config);
    toast('Logged in');
    go(d.user.role === 'admin' ? 'admin6126' : 'home');
  } catch (err) { toast(err.message); }
}

async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch { /* ignore */ }
  setUser(null);
  state.wallet = null;
  state.adminTab = 'overview';
  state.editingAgent = null;
  toast('Logged out');
  go('profile');
}

/* ---------------------------------- kyc --------------------------------- */

pages.kyc = async function kycPage() {
  if (!state.user) { go('login'); return; }
  const u = state.user;
  app.innerHTML = `<h1 class="title">Demo KYC Submission</h1><div class="notice">Use generated sample images and fictional details only. Never upload real NID, passport, selfie or other personal documents to this demo.</div><div class="form-row"><label>Document type</label><select id="docType"><option>Sample ID Card</option><option>Sample Passport</option></select></div><div class="form-row"><label>Fictional document reference</label><input class="input" id="docRef" placeholder="TEST-000000"></div><div class="form-row"><label>Sample document image (optional)</label><input class="input" type="file" accept="image/*" id="kycFile"></div><button class="btn full" data-act="submit-kyc">Submit Demo KYC</button><p class="muted tiny">Current status: ${esc(u.kycStatus)}</p>`;
};

async function submitKyc() {
  const body = { docType: $('#docType').value, docRef: $('#docRef').value };
  const file = $('#kycFile').files && $('#kycFile').files[0];
  if (file) {
    if (file.size > 3 * 1024 * 1024) { toast('Image must be smaller than 3MB'); return; }
    body.file = {
      name: file.name,
      mime: file.type,
      data: await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      })
    };
  }
  try {
    await api('/api/kyc', { method: 'POST', body });
    await refreshUser();
    toast('Demo KYC submitted for admin review');
    go('profile');
  } catch (err) { toast(err.message); }
}

/* -------------------------------- markets ------------------------------- */

pages.markets = async function markets() {
  app.innerHTML = `<h1 class="title">Markets</h1><div class="notice">Illustrative demo market information only. This is not a live FX price feed.</div><div class="card row"><div><b>USD / BDT</b><div class="muted tiny">Demo reference rate</div></div><div><b>৳${Number(state.config.rate).toFixed(2)}</b><div class="success tiny">Illustrative</div></div></div><div class="card row"><div><b>Demo USD</b><div class="muted tiny">No real asset</div></div><span class="pill">SIMULATION</span></div>`;
};

/* --------------------------------- admin -------------------------------- */

pages.admin6126 = async function admin() {
  if (!state.user || state.user.role !== 'admin') { adminGate(); return; }
  const tabs = [
    ['overview', 'Overview'],
    ['agents', 'Agents'],
    ['settings', 'Settings'],
    ['users', 'Users/KYC'],
    ['orders', 'Orders']
  ];
  app.innerHTML = `<div class="row"><h1 class="title">Admin Control Center</h1><span class="pill">DEMO ADMIN</span></div><div class="notice">Every setting below is stored in the AppJet backend database and applies to all visitors instantly. Nothing here moves real money.</div><div class="admin-nav">${tabs.map(([id, label]) => `<button class="${state.adminTab === id ? 'btn small' : 'btn secondary small'}" data-act="admin-tab" data-tab="${id}">${label}</button>`).join('')}</div><div id="adminContent"></div>`;
  await adminTab(state.adminTab);
};

function adminGate() {
  const isUser = Boolean(state.user);
  app.innerHTML = `<div class="row"><h1 class="title">Admin Control Center</h1><span class="pill">DEMO ADMIN</span></div><div class="notice">Only the demo admin account can open this panel.${isUser ? ' You are logged in as a normal demo user.' : ' Default demo credentials: admin@shahin.demo / Admin@6126 — change them in Settings → Admin password after first login.'}</div><div class="card"><div class="form-row"><label>Admin email</label><input class="input" id="adEmail" type="email" value="admin@shahin.demo"></div><div class="form-row"><label>Password</label><input class="input" id="adPass" type="password" placeholder="Demo admin password"></div><button class="btn full" data-act="admin-login">Log in as admin</button></div>`;
}

async function adminLogin() {
  const email = $('#adEmail').value.trim();
  const password = $('#adPass').value;
  try {
    const d = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    if (d.user.role !== 'admin') { toast('This account is not an admin'); return; }
    setUser(d.user);
    applyConfig(d.config);
    toast('Admin logged in');
    go('admin6126');
  } catch (err) { toast(err.message); }
}

async function adminTab(tab) {
  const c = $('#adminContent');
  if (!c) return;
  state.adminTab = tab;
  document.querySelectorAll('[data-act="admin-tab"]').forEach((b) => {
    b.className = b.dataset.tab === tab ? 'btn small' : 'btn secondary small';
  });
  c.innerHTML = '<div class="empty">Loading demo data…</div>';
  try {
    if (tab === 'agents') return await renderAdminAgents(c);
    if (tab === 'settings') return await renderAdminSettings(c);
    if (tab === 'users') return await renderAdminUsers(c);
    if (tab === 'orders') return await renderAdminOrders(c);
    return await renderAdminOverview(c);
  } catch (err) {
    c.innerHTML = `<div class="empty">${esc(err.message)}</div>`;
  }
}

async function renderAdminOverview(c) {
  const d = await api('/api/admin/overview');
  const s = d.stats;
  c.innerHTML = `<div class="grid2"><div class="stat"><span class="muted tiny">Users</span><b>${s.users}</b></div><div class="stat"><span class="muted tiny">Demo agents</span><b>${s.agents}</b></div><div class="stat"><span class="muted tiny">Orders</span><b>${s.orders}</b></div><div class="stat"><span class="muted tiny">Bonus setting</span><b>${money(s.bonusSetting)}</b></div></div><div class="grid2" style="margin-top:10px"><div class="stat"><span class="muted tiny">Completed volume</span><b>${money(s.volumeUsd)}</b></div><div class="stat"><span class="muted tiny">Pending orders</span><b>${s.pendingOrders}</b></div><div class="stat"><span class="muted tiny">KYC pending</span><b>${s.kycPending}</b></div><div class="stat"><span class="muted tiny">Demo balances</span><b>${money(s.demoBalance)}</b></div></div><h3 class="section-title">Recent demo orders</h3>${d.recentOrders.map((o) => `<div class="card"><div class="row"><b>${esc(o.id)}</b><span class="pill">${esc(o.status)}</span></div><p class="tiny muted">${esc(o.userEmail || '')} · ${esc(o.agent)} · ${money(o.amount)} · ৳${o.total.toFixed(2)}</p></div>`).join('') || '<div class="empty">No orders yet</div>'}<h3 class="section-title">Admin activity</h3>${d.audit.map((a) => `<p class="tiny muted">${esc(new Date(a.at).toLocaleString())} · ${esc(a.action)} ${esc(a.detail)}</p>`).join('') || '<p class="tiny muted">No activity yet</p>'}<p class="muted tiny">Admin URL: /admin6126</p>`;
}

async function renderAdminAgents(c) {
  const [agentsRes, settingsRes] = await Promise.all([api('/api/admin/agents'), api('/api/admin/settings')]);
  const agents = agentsRes.agents;
  const methods = settingsRes.methods;
  const editing = state.editingAgent ? agents.find((a) => a.id === state.editingAgent) : null;
  c.innerHTML = `<h3 class="section-title">${editing ? 'Edit demo agent' : 'Create demo agent'}</h3><div class="form-row"><label>Agent name</label><input class="input" id="agName" value="${editing ? esc(editing.name) : ''}" placeholder="Demo Agent Name"></div><div class="two-col"><div class="form-row"><label>Rate (BDT/USD)</label><input class="input" id="agRate" type="number" step="0.01" value="${editing ? editing.rate : state.config.rate}"></div><div class="form-row"><label>Available USD</label><input class="input" id="agBal" type="number" value="${editing ? editing.available : 500}"></div><div class="form-row"><label>Minimum USD</label><input class="input" id="agMin" type="number" value="${editing ? editing.min : 10}"></div><div class="form-row"><label>Maximum USD</label><input class="input" id="agMax" type="number" value="${editing ? editing.max : 500}"></div></div><div class="form-row"><label>Payment method</label><select id="agMethod">${methods.map((m) => `<option ${editing && editing.method === m.name ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div><div class="form-row"><label>Sample reference (not for payment)</label><input class="input" id="agNumber" value="${editing ? esc(editing.number) : '01XXXXXXXXX'}"></div><label class="row"><span class="tiny">Verified demo agent</span><input type="checkbox" id="agVerified" ${editing && editing.verified ? 'checked' : ''}></label><button class="btn full" style="margin-top:12px" data-act="add-agent">${editing ? 'Update Demo Agent' : 'Add Demo Agent'}</button>${editing ? '<button class="btn secondary full" style="margin-top:8px" data-act="cancel-agent-edit">Cancel edit</button>' : ''}<h3 class="section-title">Existing agents</h3>${agents.map((a) => `<div class="card"><div class="row"><div><b>${esc(a.name)}</b>${a.verified ? ' <span class="verified">●</span>' : ''}<div class="muted tiny">${esc(a.method)} · ${money(a.available)} · ৳${Number(a.rate).toFixed(2)} · $${a.min}–$${a.max}</div></div><span class="pill">${a.enabled ? 'ACTIVE' : 'DISABLED'}</span></div><div class="row" style="margin-top:10px;justify-content:flex-start;gap:8px;flex-wrap:wrap"><button class="btn secondary small" data-act="toggle-agent" data-id="${esc(a.id)}" data-enabled="${a.enabled ? 1 : 0}">${a.enabled ? 'Disable' : 'Enable'}</button><button class="btn secondary small" data-act="edit-agent" data-id="${esc(a.id)}">Edit</button><button class="btn secondary small" data-act="delete-agent" data-id="${esc(a.id)}">Delete</button></div></div>`).join('') || '<div class="empty">No demo agents yet</div>'}`;
}

async function saveAgent() {
  const body = {
    name: $('#agName').value,
    rate: Number($('#agRate').value),
    available: Number($('#agBal').value),
    min: Number($('#agMin').value),
    max: Number($('#agMax').value),
    method: $('#agMethod').value,
    number: $('#agNumber').value,
    verified: $('#agVerified').checked
  };
  try {
    if (state.editingAgent) {
      await api(`/api/admin/agents/${encodeURIComponent(state.editingAgent)}`, { method: 'PATCH', body });
      toast('Demo agent updated');
      state.editingAgent = null;
    } else {
      await api('/api/admin/agents', { method: 'POST', body });
      toast('Demo agent added');
    }
    await adminTab('agents');
  } catch (err) { toast(err.message); }
}

function editAgent(id) {
  state.editingAgent = id;
  adminTab('agents');
}

async function toggleAgent(id, enabled) {
  try {
    await api(`/api/admin/agents/${encodeURIComponent(id)}`, { method: 'PATCH', body: { enabled: !enabled } });
    toast(enabled ? 'Demo agent disabled' : 'Demo agent enabled');
    await adminTab('agents');
  } catch (err) { toast(err.message); }
}

async function deleteAgent(id) {
  try {
    await api(`/api/admin/agents/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (state.editingAgent === id) state.editingAgent = null;
    toast('Demo agent deleted');
    await adminTab('agents');
  } catch (err) { toast(err.message); }
}

async function renderAdminSettings(c) {
  const d = await api('/api/admin/settings');
  const s = d.settings;
  c.innerHTML = `<h3 class="section-title">Branding & bonus</h3><div class="form-row"><label>Website name</label><input class="input" id="setBrand" value="${esc(s.brand)}"></div><div class="form-row"><label>Signup demo bonus (USD)</label><input class="input" id="setBonus" type="number" step="0.01" value="${s.bonus}"></div><div class="form-row"><label>Demo BDT/USD rate</label><input class="input" id="setRate" type="number" step="0.01" value="${s.rate}"></div><div class="form-row"><label>Home banner text</label><textarea id="setBanner" rows="2">${esc(s.banner)}</textarea></div><label class="row"><span>Enable signup demo bonus</span><input type="checkbox" id="bonusOn" ${s.bonusEnabled ? 'checked' : ''}></label><button class="btn full" style="margin-top:15px" data-act="save-settings">Save settings</button><h3 class="section-title">Payment methods</h3>${d.methods.map((m) => `<div class="card row"><b>${esc(m.name)}</b><label class="tiny"><input type="checkbox" ${m.enabled ? 'checked' : ''} data-change="method-enabled" data-id="${esc(m.id)}"> Enabled</label><button class="btn secondary small" data-act="delete-method" data-id="${esc(m.id)}">Delete</button></div>`).join('')}<div class="form-row"><label>Add payment method label (demo only)</label><input class="input" id="newMethod" placeholder="e.g. Sample Bank"></div><button class="btn secondary full" data-act="add-method">Add method</button><h3 class="section-title">Admin password</h3><div class="form-row"><label>Current password</label><input class="input" id="curPass" type="password"></div><div class="form-row"><label>New password</label><input class="input" id="newPass" type="password"></div><button class="btn secondary full" data-act="change-password">Change admin password</button>`;
}

async function saveSettings() {
  try {
    const d = await api('/api/admin/settings', {
      method: 'PUT',
      body: {
        brand: $('#setBrand').value,
        bonus: Number($('#setBonus').value),
        rate: Number($('#setRate').value),
        banner: $('#setBanner').value,
        bonusEnabled: $('#bonusOn').checked
      }
    });
    applyConfig(d.config);
    toast('Settings saved');
    await adminTab('settings');
  } catch (err) { toast(err.message); }
}

async function toggleMethod(id, enabled) {
  try {
    await api(`/api/admin/methods/${encodeURIComponent(id)}`, { method: 'PATCH', body: { enabled } });
    await refreshUser();
    toast(enabled ? 'Method enabled' : 'Method disabled');
    await adminTab('settings');
  } catch (err) { toast(err.message); }
}

async function addMethod() {
  const name = $('#newMethod').value.trim();
  if (!name) { toast('Enter a method name'); return; }
  try {
    await api('/api/admin/methods', { method: 'POST', body: { name } });
    await refreshUser();
    toast('Method added');
    await adminTab('settings');
  } catch (err) { toast(err.message); }
}

async function deleteMethod(id) {
  try {
    await api(`/api/admin/methods/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshUser();
    toast('Method deleted');
    await adminTab('settings');
  } catch (err) { toast(err.message); }
}

async function changePassword() {
  try {
    await api('/api/auth/password', {
      method: 'POST',
      body: { currentPassword: $('#curPass').value, newPassword: $('#newPass').value }
    });
    toast('Admin password changed');
    await adminTab('settings');
  } catch (err) { toast(err.message); }
}

async function renderAdminUsers(c) {
  const d = await api('/api/admin/users');
  c.innerHTML = `<h3 class="section-title">Users & KYC requests</h3>${d.users.map((u) => `<div class="card"><div class="row"><b>${esc(u.name)}</b><span class="pill">${esc(u.kycStatus)}</span></div><div class="muted tiny">${esc(u.email)} · ${u.role} · ${u.orders} demo orders · pending bonus ${money(u.pendingBonus)}</div><div class="two-col" style="margin-top:10px"><div class="form-row"><label>Demo balance (USD)</label><input class="input" id="bal_${esc(u.id)}" type="number" step="0.01" value="${u.balance}"></div><div class="form-row"><label>Credited bonus (USD)</label><input class="input" id="bon_${esc(u.id)}" type="number" step="0.01" value="${u.bonus}"></div></div><div class="row" style="justify-content:flex-start;gap:8px;flex-wrap:wrap"><button class="btn small" data-act="save-user" data-id="${esc(u.id)}">Save balances</button><button class="btn secondary small" data-act="set-kyc" data-id="${esc(u.id)}" data-status="Approved">Approve KYC & Bonus</button><button class="btn secondary small" data-act="set-kyc" data-id="${esc(u.id)}" data-status="Rejected">Reject KYC</button><button class="btn secondary small" data-act="set-role" data-id="${esc(u.id)}" data-role="${u.role === 'admin' ? 'user' : 'admin'}">${u.role === 'admin' ? 'Make user' : 'Make admin'}</button></div></div>`).join('') || '<div class="empty">No users yet</div>'}`;
}

async function saveUser(id) {
  try {
    await api(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { balance: Number($(`#bal_${id}`).value), bonus: Number($(`#bon_${id}`).value) }
    });
    toast('User balances updated');
    await adminTab('users');
  } catch (err) { toast(err.message); }
}

async function setKyc(id, status) {
  try {
    await api(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: { kycStatus: status } });
    toast(status === 'Approved' ? 'Demo KYC approved; bonus credited once' : 'Demo KYC rejected');
    await adminTab('users');
  } catch (err) { toast(err.message); }
}

async function setRole(id, role) {
  try {
    await api(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: { role } });
    toast('Role updated');
    await adminTab('users');
  } catch (err) { toast(err.message); }
}

async function renderAdminOrders(c) {
  const d = await api('/api/admin/orders');
  const statuses = ['Awaiting Demo Confirmation', 'Payment Marked (Demo)', 'Completed (Demo)', 'Cancelled (Demo)'];
  c.innerHTML = `<h3 class="section-title">Demo orders</h3>${d.orders.map((o) => `<div class="card"><div class="row"><b>${esc(o.id)}</b><span class="pill">${esc(o.status)}</span></div><p class="tiny muted">${esc(o.userEmail || '')} · ${esc(o.agent)} · ${money(o.amount)} · ৳${o.total.toFixed(2)} · ${esc(o.method)}</p><div class="form-row"><label>Update demo status</label><select id="st_${esc(o.id)}">${statuses.map((s) => `<option ${s === o.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div><div class="row" style="justify-content:flex-start;gap:8px;flex-wrap:wrap"><button class="btn small" data-act="save-order" data-id="${esc(o.id)}">Save status</button><button class="btn secondary small" data-act="complete-order" data-id="${esc(o.id)}">Mark Completed (Demo)</button>${o.hasSlip ? `<a class="btn secondary small" href="/api/files/${esc(o.slipFileId)}" target="_blank" rel="noopener">Demo slip</a>` : ''}</div></div>`).join('') || '<div class="empty">No orders yet</div>'}`;
}

async function saveOrder(id, forcedStatus) {
  const select = $(`#st_${id}`);
  const status = forcedStatus || (select ? select.value : '');
  try {
    await api(`/api/admin/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } });
    toast('Demo order updated');
    await adminTab('orders');
  } catch (err) { toast(err.message); }
}

/* ------------------------------ interaction ----------------------------- */

const actions = {
  toast: (el) => toast(el.dataset.msg || ''),
  'filter-method': (el) => filterMethod(el.dataset.id, el),
  'start-buy': (el) => startBuy(el.dataset.id),
  'create-order': (el) => createOrder(el.dataset.id),
  'confirm-demo': (el) => confirmDemo(el.dataset.id),
  'do-signup': () => doSignup(),
  'do-login': () => doLogin(),
  logout: () => logout(),
  'submit-kyc': () => submitKyc(),
  'admin-login': () => adminLogin(),
  'admin-tab': (el) => adminTab(el.dataset.tab),
  'add-agent': () => saveAgent(),
  'edit-agent': (el) => editAgent(el.dataset.id),
  'cancel-agent-edit': () => { state.editingAgent = null; adminTab('agents'); },
  'toggle-agent': (el) => toggleAgent(el.dataset.id, el.dataset.enabled === '1'),
  'delete-agent': (el) => deleteAgent(el.dataset.id),
  'save-settings': () => saveSettings(),
  'delete-method': (el) => deleteMethod(el.dataset.id),
  'add-method': () => addMethod(),
  'change-password': () => changePassword(),
  'save-user': (el) => saveUser(el.dataset.id),
  'set-kyc': (el) => setKyc(el.dataset.id, el.dataset.status),
  'set-role': (el) => setRole(el.dataset.id, el.dataset.role),
  'save-order': (el) => saveOrder(el.dataset.id),
  'complete-order': (el) => saveOrder(el.dataset.id, 'Completed (Demo)')
};

document.addEventListener('click', (event) => {
  const goEl = event.target.closest('[data-go]');
  if (goEl) { event.preventDefault(); go(goEl.dataset.go); return; }
  const el = event.target.closest('[data-act]');
  if (!el) return;
  const handler = actions[el.dataset.act];
  if (!handler) return;
  event.preventDefault();
  handler(el);
});

document.addEventListener('change', (event) => {
  const el = event.target.closest('[data-change]');
  if (!el) return;
  if (el.dataset.change === 'slip') uploadSlip(el);
  if (el.dataset.change === 'method-enabled') toggleMethod(el.dataset.id, el.checked);
});

document.addEventListener('input', (event) => {
  const el = event.target.closest('[data-input]');
  if (!el) return;
  if (el.dataset.input === 'calc-buy') calcBuy(Number(el.dataset.rate));
});

/* -------------------------------- startup ------------------------------- */

window.addEventListener('hashchange', page);
$('#profileBtn').onclick = () => go('profile');
$('#menuBtn').onclick = () => go('profile');
$('#searchBtn').onclick = () => toast('Search is a UI demo');
$('#noticeBtn').onclick = () => toast('No new demo notifications');

(async function boot() {
  try {
    const me = await api('/api/auth/me');
    setUser(me.user);
    applyConfig(me.config);
  } catch {
    toast('Demo server is not reachable');
  }
  await page();
})();
