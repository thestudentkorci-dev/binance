// ShahinX Exchange — admin control center.
import {
  state, $, $$, esc, num, bdt, usd, when, api, page, on, ico, go, openSheet, toast, closeSheet,
  assetUrl, statusPill, imageField, wireImageFields, refreshConfig
} from './core.js';

const SECTIONS = [
  { group: 'Overview', items: [{ k: 'overview', label: 'Dashboard', icon: 'chart' }] },
  {
    group: 'Configuration',
    items: [
      { k: 'general', label: 'General settings', icon: 'gear' },
      { k: 'branding', label: 'Website branding', icon: 'image' },
      { k: 'logo', label: 'Logo management', icon: 'grid' },
      { k: 'dashboard', label: 'Dashboard management', icon: 'home' },
      { k: 'navigation', label: 'Navigation', icon: 'more' },
      { k: 'security', label: 'Security settings', icon: 'lock' }
    ]
  },
  {
    group: 'Marketplace',
    items: [
      { k: 'agents', label: 'Agent management', icon: 'users' },
      { k: 'methods', label: 'Payment methods', icon: 'wallet' },
      { k: 'logos', label: 'Payment logo upload', icon: 'upload' },
      { k: 'accounts', label: 'Payment accounts', icon: 'copy' },
      { k: 'rates', label: 'Buy/Sell rates', icon: 'chart' },
      { k: 'stock', label: 'Agent stock', icon: 'box' },
      { k: 'markets', label: 'Market management', icon: 'markets' }
    ]
  },
  {
    group: 'Transactions',
    items: [
      { k: 'deposits', label: 'Deposit management', icon: 'deposit' },
      { k: 'withdrawals', label: 'Withdrawal management', icon: 'withdraw' },
      { k: 'transfers', label: 'Transfer management', icon: 'transfer' },
      { k: 'orders', label: 'Order management', icon: 'buy' },
      { k: 'kyc', label: 'KYC management', icon: 'shield' }
    ]
  },
  {
    group: 'Content & users',
    items: [
      { k: 'users', label: 'User management', icon: 'users' },
      { k: 'bonus', label: 'Bonus management', icon: 'star' },
      { k: 'banners', label: 'Banner management', icon: 'image' },
      { k: 'notifications', label: 'Notifications', icon: 'bell' },
      { k: 'support', label: 'Support inbox', icon: 'support' },
      { k: 'reports', label: 'Reports & audit', icon: 'clock' }
    ]
  }
];

const LABEL_KEYS = [
  ['balance', 'Balance label'],
  ['deposit', 'Deposit button'],
  ['withdraw', 'Withdraw button'],
  ['buy', 'Buy USD button'],
  ['sell', 'Sell USD button'],
  ['transfer', 'Transfer button'],
  ['more', 'More button']
];

const VISIBILITY_KEYS = [
  ['quickActions', 'Quick action buttons'],
  ['slider', 'Promotional slider'],
  ['marketTabs', 'Market tabs (Favorites / Hot / Gainers / Losers / Volume)']
];

let current = 'overview';

/* ------------------------------- utilities ------------------------------- */

async function patchSettings(body) {
  const out = await api('/api/admin/settings', { method: 'PATCH', body });
  state.config = out.config;
  return out;
}

const cell = (row, key) => {
  const v = row[key];
  if (v == null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v).slice(0, 40);
  return String(v);
};

function table(rows, cols, actions) {
  if (!rows || !rows.length) {
    return `<div class="empty">${ico('box', 24)}<h4>Nothing here yet</h4><p class="small muted">Records will appear as users interact with the platform.</p></div>`;
  }
  const head = cols.map((c) => `<th>${esc(c.label)}</th>`).join('') + (actions ? '<th></th>' : '');
  const body = rows.map((r) => `<tr>${cols.map((c) => `<td>${c.render ? c.render(r) : esc(cell(r, c.k))}</td>`).join('')}${actions ? `<td class="ta-right">${actions(r)}</td>` : ''}</tr>`).join('');
  return `<div class="atable-wrap"><table class="atable"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function actBtn(act, label, kind = 'ghost') {
  return `<button class="btn btn-xs btn-${kind}" data-act="${esc(act)}">${esc(label)}</button>`;
}

function fieldHtml(f, v) {
  const id = `f_${f.k}`;
  if (f.t === 'bool') return `<label class="chk"><input type="checkbox" id="${id}" name="${f.k}" ${v ? 'checked' : ''}> <span>${esc(f.label)}</span></label>`;
  if (f.t === 'color') {
    return `<div class="field"><label for="${id}">${esc(f.label)}</label>
      <div class="input-row"><input type="color" id="${id}" name="${f.k}" value="${esc(v || '#F0B90B')}" style="max-width:64px;padding:4px">
      <input value="${esc(v || '')}" data-mirror="${f.k}" style="flex:1" aria-label="${esc(f.label)} hex"></div></div>`;
  }
  if (f.t === 'textarea') return `<div class="field"><label for="${id}">${esc(f.label)}</label><textarea id="${id}" name="${f.k}" rows="3">${esc(v || '')}</textarea></div>`;
  if (f.t === 'image') return imageField(f.k, f.label, v, f.purpose || 'brand', f.hint || 'PNG or JPEG up to 4 MB');
  if (f.t === 'number') return `<div class="field"><label for="${id}">${esc(f.label)}</label><input type="number" step="${f.step || 'any'}" id="${id}" name="${f.k}" value="${v == null ? '' : esc(v)}"></div>`;
  if (f.t === 'select') {
    return `<div class="field"><label for="${id}">${esc(f.label)}</label><select id="${id}" name="${f.k}">
      ${(f.opts || []).map((o) => {
    const val = typeof o === 'string' ? o : o.v;
    const lab = typeof o === 'string' ? o : o.l;
    return `<option value="${esc(val)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(lab)}</option>`;
  }).join('')}</select></div>`;
  }
  if (f.t === 'json') return `<div class="field"><label for="${id}">${esc(f.label)}</label><textarea id="${id}" name="${f.k}" rows="7" spellcheck="false" style="font-family:ui-monospace,Menlo,monospace;font-size:12px">${esc(v == null ? '' : v)}</textarea>${f.hint ? `<p class="tiny muted">${esc(f.hint)}</p>` : ''}</div>`;
  return `<div class="field"><label for="${id}">${esc(f.label)}</label><input id="${id}" name="${f.k}" value="${v == null ? '' : esc(v)}" placeholder="${esc(f.ph || '')}"></div>`;
}

function collect(form, fields) {
  const out = {};
  const put = (f, value) => {
    if (!f.nest) { out[f.k] = value; return; }
    out[f.nest] = { ...(out[f.nest] || {}), [f.k]: value };
  };
  fields.forEach((f) => {
    const input = $(`[name="${f.k}"]`, form);
    if (!input) return;
    if (f.t === 'bool') put(f, input.checked);
    else if (f.t === 'number') put(f, input.value === '' ? 0 : Number(input.value));
    else if (f.t === 'list') put(f, String(input.value || '').split(',').map((s) => s.trim()).filter(Boolean));
    else if (f.t === 'json') {
      const raw = String(input.value || '').trim();
      if (!raw) return;
      put(f, JSON.parse(raw));
    } else put(f, input.value);
  });
  return out;
}

function settingsForm(fields, values, submitLabel = 'Save changes') {
  return `<form class="card tight" id="settingsForm">
    ${fields.map((f) => fieldHtml(f, values[f.k])).join('')}
    <button class="btn btn-primary btn-block" type="submit">${esc(submitLabel)}</button>
  </form>`;
}

function bindSettingsForm(root, fields) {
  const form = $('#settingsForm', root);
  if (!form) return;
  wireImageFields(form);
  on(form, '[data-mirror]', 'input', (e) => {
    const target = $(`input[name="${e.currentTarget.getAttribute('data-mirror')}"]`, form);
    if (target && target.type === 'color') target.value = e.currentTarget.value;
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      await patchSettings(collect(form, fields));
      toast('Settings saved', 'ok');
      await refreshConfig();
      renderSection(current);
    } catch (err) {
      toast(err.message, 'err');
      btn.disabled = false;
      btn.textContent = 'Save changes';
    }
  });
}

/* -------------------------------- collections ---------------------------- */

const COLLECTIONS = {
  agents: {
    title: 'Agent management',
    sub: 'P2P agents, their rates, limits and stock',
    cols: [
      { k: 'name', label: 'Agent' },
      { k: 'rate', label: 'Rate', render: (r) => bdt(r.rate) },
      { k: 'available', label: 'Stock', render: (r) => usd(r.available) },
      { k: 'trades', label: 'Trades' },
      { k: 'success', label: 'Success %' },
      { k: 'side', label: 'Side' },
      { k: 'enabled', label: 'Enabled', render: (r) => (r.enabled ? '<span class="pill up">On</span>' : '<span class="pill down">Off</span>') }
    ],
    fields: [
      { k: 'name', t: 'text', label: 'Agent name' },
      { k: 'avatarFileId', t: 'image', label: 'Profile image', purpose: 'agent' },
      { k: 'color', t: 'color', label: 'Avatar color' },
      { k: 'verified', t: 'bool', label: 'Verified badge' },
      { k: 'rate', t: 'number', label: 'Rate (BDT per USD)', step: '0.01' },
      { k: 'min', t: 'number', label: 'Minimum limit (BDT)' },
      { k: 'max', t: 'number', label: 'Maximum limit (BDT)' },
      { k: 'available', t: 'number', label: 'Available USD' },
      { k: 'trades', t: 'number', label: 'Total transactions' },
      { k: 'success', t: 'number', label: 'Success rate %' },
      { k: 'methods', t: 'list', label: 'Payment method IDs', ph: 'pm_bkash, pm_nagad' },
      { k: 'side', t: 'select', label: 'Serves', opts: [{ v: 'both', l: 'Buy & sell' }, { v: 'buy', l: 'Buy only' }, { v: 'sell', l: 'Sell only' }] },
      { k: 'enabled', t: 'bool', label: 'Enabled' }
    ]
  },
  methods: {
    title: 'Payment method management',
    sub: 'bKash, Nagad, Rocket, bank transfer and more',
    cols: [
      { k: 'name', label: 'Method' },
      { k: 'order', label: 'Order' },
      { k: 'enabled', label: 'Enabled', render: (r) => (r.enabled ? '<span class="pill up">On</span>' : '<span class="pill down">Off</span>') }
    ],
    fields: [
      { k: 'name', t: 'text', label: 'Method name' },
      { k: 'logoFileId', t: 'image', label: 'Logo', purpose: 'method' },
      { k: 'color', t: 'color', label: 'Fallback color' },
      { k: 'order', t: 'number', label: 'Display order' },
      { k: 'enabled', t: 'bool', label: 'Enabled' }
    ]
  },
  accounts: {
    title: 'Payment account management',
    sub: 'Demo accounts shown to users on the deposit screen',
    cols: [
      { k: 'methodId', label: 'Method ID' },
      { k: 'accountName', label: 'Account name' },
      { k: 'accountNumber', label: 'Number' },
      { k: 'enabled', label: 'Enabled', render: (r) => (r.enabled ? '<span class="pill up">On</span>' : '<span class="pill down">Off</span>') }
    ],
    fields: [
      { k: 'methodId', t: 'select-method', label: 'Payment method' },
      { k: 'accountName', t: 'text', label: 'Account holder name' },
      { k: 'accountNumber', t: 'text', label: 'Account / wallet number' },
      { k: 'instructions', t: 'textarea', label: 'Payment instructions' },
      { k: 'enabled', t: 'bool', label: 'Enabled' }
    ]
  },
  markets: {
    title: 'Market management',
    sub: 'Assets, prices, 24H change and volume',
    cols: [
      { k: 'name', label: 'Asset' },
      { k: 'symbol', label: 'Symbol' },
      { k: 'price', label: 'Price', render: (r) => bdt(r.price) },
      { k: 'change', label: '24H %', render: (r) => `${Number(r.change) >= 0 ? '+' : ''}${num(r.change, 2)}%` },
      { k: 'volume', label: 'Volume', render: (r) => num(r.volume, 0) },
      { k: 'enabled', label: 'Enabled', render: (r) => (r.enabled ? '<span class="pill up">On</span>' : '<span class="pill down">Off</span>') }
    ],
    fields: [
      { k: 'symbol', t: 'text', label: 'Symbol', ph: 'USD' },
      { k: 'name', t: 'text', label: 'Asset name' },
      { k: 'price', t: 'number', label: 'Price (BDT)' },
      { k: 'change', t: 'number', label: '24H change %', step: '0.01' },
      { k: 'volume', t: 'number', label: '24H volume' },
      { k: 'logoFileId', t: 'image', label: 'Asset logo', purpose: 'brand' },
      { k: 'color', t: 'color', label: 'Logo color' },
      { k: 'favoriteDefault', t: 'bool', label: 'In favorites by default' },
      { k: 'enabled', t: 'bool', label: 'Enabled' }
    ]
  },
  banners: {
    title: 'Banner management',
    sub: 'Promotional slider on the dashboard',
    cols: [
      { k: 'title', label: 'Title' },
      { k: 'subtitle', label: 'Subtitle' },
      { k: 'tone', label: 'Tone' },
      { k: 'order', label: 'Order' },
      { k: 'enabled', label: 'Enabled', render: (r) => (r.enabled ? '<span class="pill up">On</span>' : '<span class="pill down">Off</span>') }
    ],
    fields: [
      { k: 'title', t: 'text', label: 'Headline' },
      { k: 'subtitle', t: 'text', label: 'Sub text' },
      { k: 'imageFileId', t: 'image', label: 'Background image', purpose: 'banner' },
      { k: 'cta', t: 'text', label: 'Button text', ph: 'Deposit now' },
      { k: 'ctaLink', t: 'text', label: 'Button link (route)', ph: 'deposit' },
      { k: 'tone', t: 'select', label: 'Theme', opts: [{ v: 'gold', l: 'Gold' }, { v: 'teal', l: 'Teal' }, { v: 'dark', l: 'Dark' }] },
      { k: 'order', t: 'number', label: 'Display order' },
      { k: 'enabled', t: 'bool', label: 'Enabled' }
    ]
  },
  notifications: {
    title: 'Notification management',
    sub: 'Announcements shown in the notification center',
    cols: [
      { k: 'title', label: 'Title' },
      { k: 'body', label: 'Message' },
      { k: 'enabled', label: 'Enabled', render: (r) => (r.enabled ? '<span class="pill up">On</span>' : '<span class="pill down">Off</span>') }
    ],
    fields: [
      { k: 'title', t: 'text', label: 'Title' },
      { k: 'body', t: 'textarea', label: 'Message' },
      { k: 'enabled', t: 'bool', label: 'Enabled' }
    ]
  },
  users: {
    title: 'User management',
    sub: 'Accounts, roles, balances and KYC status',
    cols: [
      { k: 'name', label: 'Name' },
      { k: 'email', label: 'Email' },
      { k: 'role', label: 'Role', render: (r) => `<span class="pill ${r.role === 'admin' ? 'gold' : ''}">${esc(r.role)}</span>` },
      { k: 'usd', label: 'USD', render: (r) => num(r.usd, 2) },
      { k: 'bdt', label: 'BDT', render: (r) => num(r.bdt, 2) },
      { k: 'kycStatus', label: 'KYC' },
      { k: 'blocked', label: 'Blocked', render: (r) => (r.blocked ? '<span class="pill down">Yes</span>' : '<span class="pill up">No</span>') }
    ],
    fields: [
      { k: 'name', t: 'text', label: 'Full name' },
      { k: 'email', t: 'text', label: 'Email' },
      { k: 'role', t: 'select', label: 'Role', opts: ['user', 'admin'] },
      { k: 'usd', t: 'number', label: 'USD balance', step: '0.01' },
      { k: 'bdt', t: 'number', label: 'BDT balance', step: '0.01' },
      { k: 'kycStatus', t: 'select', label: 'KYC status', opts: ['Not submitted', 'Pending', 'Approved', 'Rejected'] },
      { k: 'blocked', t: 'bool', label: 'Blocked' }
    ]
  },
  tickets: {
    title: 'Support inbox',
    sub: 'User tickets and replies',
    cols: [
      { k: 'subject', label: 'Subject' },
      { k: 'message', label: 'Message' },
      { k: 'status', label: 'Status', render: (r) => statusPill(r.status || 'Open') },
      { k: 'reply', label: 'Reply' }
    ],
    fields: [
      { k: 'status', t: 'select', label: 'Status', opts: ['Open', 'Answered', 'Closed'] },
      { k: 'reply', t: 'textarea', label: 'Reply to user' }
    ]
  }
};

async function renderCollection(name, extraTitle, filterCols) {
  const spec = COLLECTIONS[name];
  let rows = [];
  try { rows = (await api(`/api/admin/collection/${name}`)).rows || []; } catch (err) { toast(err.message, 'err'); }
  if (name === 'users') rows = rows.slice().reverse();
  const cols = filterCols ? spec.cols.filter((c) => filterCols.includes(c.k)) : spec.cols;
  const main = $('#adminMain');
  main.innerHTML = `
    <div class="admin-head">
      <div><h2>${esc(extraTitle || spec.title)}</h2><p class="small muted">${esc(spec.sub)}</p></div>
      <div class="btn-row">
        <button class="btn btn-sm btn-ghost" data-refresh>${ico('refresh', 15)} Refresh</button>
        ${name === 'users' ? '<button class="btn btn-sm btn-primary" data-add>Add user</button>' : `<button class="btn btn-sm btn-primary" data-add>Add new</button>`}
      </div>
    </div>
    <div class="card tight">
      ${table(rows, cols, (r) => `${actBtn(`${name}:edit:${r.id}`, 'Edit')} ${actBtn(`${name}:delete:${r.id}`, 'Delete', 'danger')}`)}
    </div>
    <p class="tiny muted">${rows.length} record(s). Changes are saved to the AppJet database immediately and appear on the public site.</p>`;

  $('[data-refresh]', main).addEventListener('click', () => renderSection(current));
  $('[data-add]', main).addEventListener('click', () => openEditor(name, null, rows));
  on(main, '[data-act]', 'click', async (e) => {
    const [col, action, id] = e.currentTarget.getAttribute('data-act').split(':');
    if (action === 'edit') {
      const row = rows.find((r) => r.id === id);
      openEditor(col, row, rows);
    } else if (action === 'delete') {
      confirmDelete(col, id);
    }
  });
}

function openEditor(name, row, rows) {
  const spec = COLLECTIONS[name];
  const methods = (state.config && state.config.methods) || [];
  const fields = spec.fields.map((f) => (f.t === 'select-method'
    ? { ...f, t: 'select', opts: methods.map((m) => ({ v: m.id, l: m.name })) }
    : f));
  const values = row || { enabled: true, order: rows.length + 1, role: 'user', kycStatus: 'Not submitted', side: 'both', tone: 'gold', success: 100 };
  const scrim = openSheet({
    title: row ? `Edit ${name}` : `Add ${name}`,
    wide: true,
    submitLabel: row ? 'Save' : 'Create',
    body: `<div class="stack-6">${fields.map((f) => fieldHtml(f, values[f.k])).join('')}</div>`,
    onSubmit: async (fd, form) => {
      const body = collect(form, fields);
      if (name === 'users' && !row) body.password = fd.get('password') || undefined;
      if (row) await api(`/api/admin/collection/${name}/${row.id}`, { method: 'PATCH', body });
      else await api(`/api/admin/collection/${name}`, { method: 'POST', body });
      toast(row ? 'Saved' : 'Created', 'ok');
      await refreshConfig();
      renderSection(current);
    }
  });
  wireImageFields(scrim);
  if (name === 'users' && !row) {
    const form = $('form', scrim);
    const pw = document.createElement('div');
    pw.innerHTML = `<div class="field"><label for="password">Initial password</label><input id="password" name="password" type="text" value="User@6126"><span class="hint">Share this with the user. They can change it later.</span></div>`;
    form.insertBefore(pw.firstElementChild, $('.btn-row', form));
  }
}

function confirmDelete(name, id) {
  openSheet({
    title: 'Delete this record?',
    danger: true,
    submitLabel: 'Delete',
    body: '<p class="small muted">This removes the record permanently. Related ledger entries stay for audit.</p>',
    onSubmit: async () => {
      await api(`/api/admin/collection/${name}/${id}`, { method: 'DELETE' });
      toast('Deleted', 'ok');
      await refreshConfig();
      renderSection(current);
    }
  });
}

/* ------------------------------- read-only rows -------------------------- */

const RECORDS = {
  orders: {
    title: 'Order management',
    sub: 'P2P orders with one-click settlement',
    cols: [
      { k: 'id', label: 'Order', render: (r) => `<span class="mono">${esc(r.id)}</span>` },
      { k: 'kind', label: 'Type', render: (r) => `<span class="pill ${r.kind === 'buy' ? 'up' : ''}">${esc(r.kind)}</span>` },
      { k: 'userName', label: 'User' },
      { k: 'agentName', label: 'Agent' },
      { k: 'amount', label: 'USD', render: (r) => num(r.amount, 2) },
      { k: 'total', label: 'BDT', render: (r) => num(r.total, 2) },
      { k: 'status', label: 'Status', render: (r) => statusPill(r.status) },
      { k: 'created', label: 'Created', render: (r) => esc(when(r.created)) }
    ],
    actions: (r) => (r.status === 'Completed'
      ? '<span class="tiny muted">Settled</span>'
      : `${actBtn(`orders:complete:${r.id}`, 'Complete', 'primary')} ${actBtn(`orders:reject:${r.id}`, 'Reject', 'danger')}`)
  },
  deposits: {
    title: 'Deposit management',
    sub: 'Review receipts and credit demo balances',
    cols: [
      { k: 'id', label: 'Deposit', render: (r) => `<span class="mono">${esc(r.id)}</span>` },
      { k: 'amount', label: 'BDT', render: (r) => num(r.amount, 2) },
      { k: 'methodId', label: 'Method' },
      { k: 'reference', label: 'Reference' },
      { k: 'status', label: 'Status', render: (r) => statusPill(r.status) },
      { k: 'created', label: 'Created', render: (r) => esc(when(r.created || r.createdAt)) },
      { k: 'fileId', label: 'Receipt', render: (r) => (r.fileId ? `<a class="link" href="${assetUrl(r.fileId)}" target="_blank" rel="noopener">View</a>` : '—') }
    ],
    actions: (r) => (r.status === 'Pending'
      ? `${actBtn(`deposits:approve:${r.id}`, 'Approve', 'primary')} ${actBtn(`deposits:reject:${r.id}`, 'Reject', 'danger')}`
      : '<span class="tiny muted">Reviewed</span>')
  },
  withdrawals: {
    title: 'Withdrawal management',
    sub: 'Approve or reject pending payouts',
    cols: [
      { k: 'id', label: 'Request', render: (r) => `<span class="mono">${esc(r.id)}</span>` },
      { k: 'amount', label: 'BDT', render: (r) => num(r.amount, 2) },
      { k: 'fee', label: 'Fee', render: (r) => num(r.fee, 2) },
      { k: 'net', label: 'Net', render: (r) => num(r.net, 2) },
      { k: 'accountNumber', label: 'Account' },
      { k: 'status', label: 'Status', render: (r) => statusPill(r.status) },
      { k: 'created', label: 'Created', render: (r) => esc(when(r.created || r.createdAt)) }
    ],
    actions: (r) => (r.status === 'Pending'
      ? `${actBtn(`withdrawals:approve:${r.id}`, 'Approve', 'primary')} ${actBtn(`withdrawals:reject:${r.id}`, 'Reject', 'danger')}`
      : '<span class="tiny muted">Reviewed</span>')
  },
  kyc: {
    title: 'KYC management',
    sub: 'Identity review queue',
    cols: [
      { k: 'fullName', label: 'Name' },
      { k: 'docType', label: 'Document' },
      { k: 'docNumber', label: 'Number' },
      { k: 'status', label: 'Status', render: (r) => statusPill(r.status) },
      { k: 'created', label: 'Submitted', render: (r) => esc(when(r.created)) },
      { k: 'fileId', label: 'File', render: (r) => (r.fileId ? `<a class="link" href="${assetUrl(r.fileId)}" target="_blank" rel="noopener">View</a>` : '—') }
    ],
    actions: (r) => (r.status === 'Pending'
      ? `${actBtn(`kyc:approve:${r.id}`, 'Approve', 'primary')} ${actBtn(`kyc:reject:${r.id}`, 'Reject', 'danger')}`
      : '<span class="tiny muted">Reviewed</span>')
  }
};

async function renderRecords(name) {
  const spec = RECORDS[name];
  let rows = [];
  try { rows = (await api(`/api/admin/collection/${name}`)).rows || []; } catch (err) { toast(err.message, 'err'); }
  const main = $('#adminMain');
  const pending = rows.filter((r) => r.status === 'Pending' || r.status === 'Pending payment').length;
  main.innerHTML = `
    <div class="admin-head">
      <div><h2>${esc(spec.title)}</h2><p class="small muted">${esc(spec.sub)}</p></div>
      <div class="btn-row"><span class="pill ${pending ? 'warn' : ''}">${pending} pending</span>
        <button class="btn btn-sm btn-ghost" data-refresh>${ico('refresh', 15)} Refresh</button></div>
    </div>
    <div class="card tight">${table(rows, spec.cols, spec.actions)}</div>`;
  $('[data-refresh]', main).addEventListener('click', () => renderSection(current));
  on(main, '[data-act]', 'click', (e) => runAction(e.currentTarget.getAttribute('data-act')));
}

async function runAction(act) {
  const [col, action, id] = act.split(':');
  try {
    if (col === 'orders') await api(`/api/admin/orders/${id}/${action}`, { method: 'POST', body: {} });
    else if (col === 'deposits') await api(`/api/admin/deposits/${id}/${action}`, { method: 'POST', body: { note: action === 'reject' ? 'Receipt could not be verified' : 'Verified by admin' } });
    else if (col === 'withdrawals') await api(`/api/admin/withdrawals/${id}/${action}`, { method: 'POST', body: { note: action === 'reject' ? 'Rejected by admin' : 'Paid by admin' } });
    else if (col === 'kyc') await api(`/api/admin/kyc/${id}/${action}`, { method: 'POST', body: { reason: action === 'reject' ? 'Document unclear, please resubmit' : '' } });
    toast(`${action} done`, 'ok');
    renderSection(current);
  } catch (err) {
    toast(err.message, 'err');
  }
}

/* --------------------------------- sections ------------------------------ */

function settingsFields(list) {
  return list;
}

async function renderGeneral() {
  const cfg = state.config || {};
  const fields = settingsFields([
    { k: 'brand', t: 'text', label: 'Website name' },
    { k: 'fullName', t: 'text', label: 'Full website title' },
    { k: 'slogan', t: 'text', label: 'Slogan' },
    { k: 'accent', t: 'color', label: 'Website color' },
    { k: 'supportEmail', t: 'text', label: 'Support email' },
    { k: 'supportPhone', t: 'text', label: 'Support phone' },
    { k: 'buyRate', t: 'number', label: 'Buy rate (BDT per USD)', step: '0.01' },
    { k: 'sellRate', t: 'number', label: 'Sell rate (BDT per USD)', step: '0.01' },
    { k: 'feePercent', t: 'number', label: 'Withdrawal fee %', step: '0.01' },
    { k: 'minDeposit', t: 'number', label: 'Minimum deposit (BDT)' },
    { k: 'minWithdraw', t: 'number', label: 'Minimum withdrawal (BDT)' },
    { k: 'minTransfer', t: 'number', label: 'Minimum transfer (USD)' },
    { k: 'demoNotice', t: 'textarea', label: 'Global demo notice' },
    { k: 'maintenance', t: 'bool', label: 'Maintenance mode' },
    { k: 'autoSettle', t: 'bool', label: 'Auto-settle paid orders' }
  ]);
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>General settings</h2><p class="small muted">Brand, rates, limits and platform behaviour</p></div></div>
    ${settingsForm(fields, cfg)}`;
  bindSettingsForm(main, fields);
}

async function renderBranding(title = 'Website branding', onlyLogo = false) {
  const cfg = state.config || {};
  const fields = onlyLogo
    ? [
      { k: 'logoFileId', t: 'image', label: 'Website logo', purpose: 'brand' },
      { k: 'faviconFileId', t: 'image', label: 'Favicon', purpose: 'brand' }
    ]
    : [
      { k: 'brand', t: 'text', label: 'Website name' },
      { k: 'fullName', t: 'text', label: 'Full title' },
      { k: 'slogan', t: 'text', label: 'Slogan' },
      { k: 'accent', t: 'color', label: 'Website color' },
      { k: 'logoFileId', t: 'image', label: 'Website logo', purpose: 'brand' },
      { k: 'faviconFileId', t: 'image', label: 'Favicon', purpose: 'brand' },
      { k: 'demoNotice', t: 'textarea', label: 'Global demo notice' }
    ];
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>${esc(title)}</h2><p class="small muted">${onlyLogo ? 'Upload the logo and favicon — no code changes needed' : 'Name, colors, logo and the global demo notice'}</p></div></div>
    <div class="cols-2">
      ${settingsForm(fields, cfg, 'Save branding')}
      <div class="card tight">
        <div class="sec-head"><h3>Live preview</h3></div>
        <div class="brand-preview">
          ${cfg.logoFileId ? `<img src="${assetUrl(cfg.logoFileId)}" alt="logo" style="width:56px;height:56px;border-radius:14px;object-fit:cover">` : `<div class="brand-logo" style="width:56px;height:56px">${esc((cfg.brand || 'SX').slice(0, 2))}</div>`}
          <div><div class="brand-name">${esc(cfg.brand || '')}</div><div class="tiny muted">${esc(cfg.slogan || '')}</div></div>
        </div>
        <div class="hr"></div>
        <div class="kv"><span>Accent</span><b><span class="swatch" style="background:${esc(cfg.accent || '#F0B90B')}"></span> ${esc(cfg.accent || '')}</b></div>
        <p class="tiny muted">The logo also becomes the app icon on the installed PWA home screen when a square image is used.</p>
      </div>
    </div>`;
  bindSettingsForm(main, fields);
}

async function renderDashboardSettings() {
  const cfg = state.config || {};
  const labels = cfg.labels || {};
  const vis = cfg.visibility || {};
  const labelFields = LABEL_KEYS.map(([k, label]) => ({ k, t: 'text', label }));
  const visFields = VISIBILITY_KEYS.map(([k, label]) => ({ k, t: 'bool', label }));
  const theme = cfg.theme || {};
  const themeFields = [
    { k: 'bg', t: 'color', label: 'Main background' },
    { k: 'card', t: 'color', label: 'Card background' },
    { k: 'secondary', t: 'color', label: 'Secondary background' },
    { k: 'accent', t: 'color', label: 'Primary yellow' },
    { k: 'text', t: 'color', label: 'Primary text' },
    { k: 'muted', t: 'color', label: 'Secondary text' },
    { k: 'up', t: 'color', label: 'Positive green' },
    { k: 'line', t: 'color', label: 'Border' }
  ].map((f) => ({ ...f, nest: 'theme' }));
  const header = cfg.header || {};
  const headerFields = [
    { k: 'search', t: 'bool', label: 'Search' },
    { k: 'notifications', t: 'bool', label: 'Notifications' },
    { k: 'support', t: 'bool', label: 'Support' },
    { k: 'profile', t: 'bool', label: 'Profile' }
  ].map((f) => ({ ...f, nest: 'header' }));
  const quickField = { k: 'quickActions', t: 'json', label: 'Quick actions (JSON array)', hint: 'key = route (e.g. deposit, p2p?side=buy, transfer, more) · label · icon · enabled' };
  const tabField = { k: 'marketTabs', t: 'json', label: 'Market tabs (JSON array)', hint: 'key = favorites | hot | gainers | losers | volume · label · enabled' };
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>Dashboard management</h2><p class="small muted">Button labels, card visibility and balance privacy</p></div></div>
    <form class="card tight" id="dashForm">
      <div class="sec-head"><h3>${ico('grid', 16)} Theme colors</h3></div>
      <div class="cols-2">${themeFields.map((f) => fieldHtml(f, theme[f.k] || '')).join('')}</div>
      <div class="hr"></div>
      <div class="sec-head"><h3>${ico('bell', 16)} Header items</h3></div>
      <div class="cols-2">${headerFields.map((f) => fieldHtml(f, header[f.k] === undefined ? true : header[f.k])).join('')}</div>
      <div class="hr"></div>
      <div class="sec-head"><h3>${ico('zap', 16)} Quick actions & market tabs</h3></div>
      ${fieldHtml(quickField, JSON.stringify(cfg.quickActions || [], null, 2))}
      ${fieldHtml(tabField, JSON.stringify(cfg.marketTabs || [], null, 2))}
      <div class="hr"></div>
      <div class="sec-head"><h3>${ico('home', 16)} Labels</h3></div>
      <div class="cols-2">${labelFields.map((f) => fieldHtml(f, labels[f.k] || '')).join('')}</div>
      <div class="hr"></div>
      <div class="sec-head"><h3>${ico('grid', 16)} Visibility</h3></div>
      ${visFields.map((f) => fieldHtml(f, vis[f.k] === undefined ? true : vis[f.k])).join('')}
      ${fieldHtml({ k: 'balanceHiddenByDefault', t: 'bool', label: 'Hide balances by default' }, cfg.balanceHiddenByDefault)}
      <button class="btn btn-primary btn-block" type="submit" style="margin-top:12px">Save dashboard settings</button>
    </form>`;
  const form = $('#dashForm', main);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const labelsBody = {};
    labelFields.forEach((f) => { labelsBody[f.k] = $(`[name="${f.k}"]`, form).value; });
    const visBody = {};
    visFields.forEach((f) => { visBody[f.k] = $(`[name="${f.k}"]`, form).checked; });
    const headerBody = {};
    headerFields.forEach((f) => { headerBody[f.k] = $(`[name="${f.k}"]`, form).checked; });
    const themeBody = {};
    themeFields.forEach((f) => { themeBody[f.k] = $(`[name="${f.k}"]`, form).value; });
    let quickActions;
    let marketTabs;
    try {
      quickActions = JSON.parse($('[name="quickActions"]', form).value || '[]');
      marketTabs = JSON.parse($('[name="marketTabs"]', form).value || '[]');
    } catch {
      toast('Quick actions and market tabs must be valid JSON', 'err');
      return;
    }
    try {
      await patchSettings({
        labels: labelsBody,
        visibility: visBody,
        theme: themeBody,
        header: headerBody,
        quickActions,
        marketTabs,
        balanceHiddenByDefault: $('[name="balanceHiddenByDefault"]', form).checked
      });
      await refreshConfig();
      toast('Dashboard settings saved', 'ok');
      renderSection(current);
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function renderNavigation() {
  const cfg = state.config || {};
  const nav = (cfg.nav || []).map((n) => ({ ...n }));
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>Navigation management</h2><p class="small muted">Bottom navigation items and labels</p></div>
    <button class="btn btn-sm btn-primary" data-add-nav>Add item</button></div>
    <form class="card tight" id="navForm">
      <div class="stack-6" id="navRows">
        ${nav.map((n, i) => `<div class="nav-row" data-i="${i}">
          <span class="led-ico">${ico(n.key === 'home' ? 'home' : n.key === 'markets' ? 'markets' : n.key === 'p2p' ? 'p2p' : n.key === 'wallet' ? 'wallet' : 'profile', 16)}</span>
          <input value="${esc(n.label)}" data-label="${i}" aria-label="Label">
          <input value="${esc(n.key)}" data-key="${i}" aria-label="Route key" style="max-width:120px">
          <label class="chk"><input type="checkbox" data-on="${i}" ${n.enabled !== false ? 'checked' : ''}> <span>Show</span></label>
          <button type="button" class="icon-btn" data-del-nav="${i}" aria-label="Remove">${ico('trash', 15)}</button>
        </div>`).join('')}
      </div>
      <button class="btn btn-primary btn-block" type="submit" style="margin-top:12px">Save navigation</button>
    </form>`;
  const form = $('#navForm', main);
  $('[data-add-nav]', main).addEventListener('click', () => {
    nav.push({ key: 'support', label: 'Support', enabled: true });
    renderSection(current);
  });
  on(main, '[data-del-nav]', 'click', (e) => {
    nav.splice(Number(e.currentTarget.getAttribute('data-del-nav')), 1);
    applyNav();
  });
  const applyNav = () => {
    $('#navRows', main).innerHTML = nav.map((n, i) => `<div class="nav-row" data-i="${i}">
      <span class="led-ico">${ico('grid', 16)}</span>
      <input value="${esc(n.label)}" data-label="${i}" aria-label="Label">
      <input value="${esc(n.key)}" data-key="${i}" aria-label="Route key" style="max-width:120px">
      <label class="chk"><input type="checkbox" data-on="${i}" ${n.enabled !== false ? 'checked' : ''}> <span>Show</span></label>
      <button type="button" class="icon-btn" data-del-nav="${i}" aria-label="Remove">${ico('trash', 15)}</button>
    </div>`).join('');
    on(main, '[data-del-nav]', 'click', (e) => {
      nav.splice(Number(e.currentTarget.getAttribute('data-del-nav')), 1);
      applyNav();
    });
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = nav.map((n, i) => ({
      key: $(`[data-key="${i}"]`, form).value.trim() || n.key,
      label: $(`[data-label="${i}"]`, form).value.trim() || n.label,
      to: n.to || null,
      enabled: $(`[data-on="${i}"]`, form).checked
    })).filter((n) => n.key);
    try {
      await patchSettings({ nav: body });
      await refreshConfig();
      toast('Navigation saved', 'ok');
      renderSection(current);
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function renderRates() {
  const cfg = state.config || {};
  const fields = [
    { k: 'buyRate', t: 'number', label: 'Platform buy rate (BDT per USD)', step: '0.01' },
    { k: 'sellRate', t: 'number', label: 'Platform sell rate (BDT per USD)', step: '0.01' },
    { k: 'feePercent', t: 'number', label: 'Withdrawal fee %', step: '0.01' }
  ];
  let agents = [];
  try { agents = (await api('/api/admin/collection/agents')).rows || []; } catch { /* ignore */ }
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>Buy/Sell rate management</h2><p class="small muted">Platform rates plus per-agent rates and stock</p></div></div>
    <div class="cols-2">
      ${settingsForm(fields, cfg, 'Save platform rates')}
      <div class="card tight">
        <div class="sec-head"><h3>Agent rates</h3><span class="pill">${agents.length}</span></div>
        <div class="stack-6" id="rateRows">
          ${agents.map((a) => `<div class="nav-row" data-agent="${esc(a.id)}">
            <span class="agent-av sm" style="--m:${esc(a.color)}">${esc(a.name.slice(0, 2).toUpperCase())}</span>
            <input value="${esc(a.name)}" data-f="name" aria-label="Agent name">
            <input type="number" step="0.01" value="${esc(a.rate)}" data-f="rate" aria-label="Rate" style="max-width:110px">
            <input type="number" value="${esc(a.available)}" data-f="available" aria-label="Stock" style="max-width:110px">
            <button class="btn btn-xs btn-primary" data-save-agent="${esc(a.id)}">Save</button>
          </div>`).join('') || '<div class="empty small">No agents yet</div>'}
        </div>
      </div>
    </div>`;
  bindSettingsForm(main, fields);
  on(main, '[data-save-agent]', 'click', async (e) => {
    const id = e.currentTarget.getAttribute('data-save-agent');
    const row = e.currentTarget.closest('[data-agent]');
    try {
      await api(`/api/admin/collection/agents/${id}`, {
        method: 'PATCH',
        body: {
          name: $('[data-f="name"]', row).value,
          rate: Number($('[data-f="rate"]', row).value),
          available: Number($('[data-f="available"]', row).value)
        }
      });
      await refreshConfig();
      toast('Agent updated', 'ok');
      renderSection(current);
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function renderStock() {
  let agents = [];
  try { agents = (await api('/api/admin/collection/agents')).rows || []; } catch { /* ignore */ }
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>Agent stock management</h2><p class="small muted">Available USD, limits and success metrics</p></div></div>
    <div class="card tight">
      <div class="stack-6">
        ${agents.map((a) => `<div class="nav-row" data-agent="${esc(a.id)}">
          <span class="agent-av sm" style="--m:${esc(a.color)}">${esc(a.name.slice(0, 2).toUpperCase())}</span>
          <span class="grow"><strong>${esc(a.name)}</strong><span class="tiny muted">${num(a.trades, 0)} trades · ${num(a.success, 1)}%</span></span>
          <input type="number" value="${esc(a.min)}" data-f="min" aria-label="Min" style="max-width:100px">
          <input type="number" value="${esc(a.max)}" data-f="max" aria-label="Max" style="max-width:100px">
          <input type="number" value="${esc(a.available)}" data-f="available" aria-label="Stock" style="max-width:110px">
          <button class="btn btn-xs btn-primary" data-save-agent="${esc(a.id)}">Save</button>
        </div>`).join('') || '<div class="empty small">No agents yet</div>'}
      </div>
    </div>`;
  on(main, '[data-save-agent]', 'click', async (e) => {
    const row = e.currentTarget.closest('[data-agent]');
    try {
      await api(`/api/admin/collection/agents/${e.currentTarget.getAttribute('data-save-agent')}`, {
        method: 'PATCH',
        body: {
          min: Number($('[data-f="min"]', row).value),
          max: Number($('[data-f="max"]', row).value),
          available: Number($('[data-f="available"]', row).value)
        }
      });
      await refreshConfig();
      toast('Stock updated', 'ok');
      renderSection(current);
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function renderBonus() {
  const cfg = state.config || {};
  const fields = [
    { k: 'bonusEnabled', t: 'bool', label: 'Enable welcome bonus' },
    { k: 'bonusAmount', t: 'number', label: 'Welcome bonus (USD)', step: '0.01' }
  ];
  let users = [];
  try { users = (await api('/api/admin/collection/users')).rows || []; } catch { /* ignore */ }
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>Bonus management</h2><p class="small muted">Welcome bonus plus manual demo credits</p></div></div>
    <div class="cols-2">
      ${settingsForm(fields, cfg, 'Save bonus settings')}
      <div class="card tight">
        <div class="sec-head"><h3>Credit a user</h3><span class="pill">${users.length} users</span></div>
        <div class="stack-6">
          ${users.slice(0, 12).map((u) => `<div class="nav-row" data-user="${esc(u.id)}">
            <span class="grow"><strong>${esc(u.name)}</strong><span class="tiny muted">${esc(u.email)}</span></span>
            <input type="number" step="0.01" placeholder="USD" data-bonus aria-label="Bonus amount" style="max-width:110px">
            <button class="btn btn-xs btn-primary" data-give="${esc(u.id)}">Credit</button>
          </div>`).join('')}
        </div>
      </div>
    </div>`;
  bindSettingsForm(main, fields);
  on(main, '[data-give]', 'click', async (e) => {
    const row = e.currentTarget.closest('[data-user]');
    const amount = Number($('[data-bonus]', row).value || 0);
    if (!(amount > 0)) return toast('Enter an amount', 'err');
    try {
      await api(`/api/admin/users/${e.currentTarget.getAttribute('data-give')}/bonus`, {
        method: 'POST',
        body: { amount, note: 'Manual demo bonus' }
      });
      toast('Bonus credited', 'ok');
      renderSection(current);
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function renderOverview() {
  let data = {};
  try { data = await api('/api/admin/overview'); } catch (err) { toast(err.message, 'err'); }
  let orders = [];
  try { orders = (await api('/api/admin/collection/orders')).rows || []; } catch { /* ignore */ }
  const pending = orders.filter((o) => o.status !== 'Completed' && o.status !== 'Rejected' && o.status !== 'Cancelled');
  const stats = [
    ['Users', data.users],
    ['KYC approved', data.verifiedUsers],
    ['Active agents', data.agents],
    ['Total orders', data.orders],
    ['Pending orders', data.pendingOrders],
    ['Deposits', data.deposits],
    ['Withdrawals', data.withdrawals],
    ['24H volume (USD)', data.volume]
  ].filter(([, v]) => v !== undefined);
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>Admin dashboard</h2><p class="small muted">Live platform overview</p></div>
    <button class="btn btn-sm btn-ghost" data-refresh>${ico('refresh', 15)} Refresh</button></div>
    <div class="admin-grid">
      ${stats.map(([label, v]) => `<div class="stat"><span class="tiny muted">${esc(label)}</span><strong>${typeof v === 'number' ? num(v, 0) : esc(v)}</strong></div>`).join('')}
    </div>
    <div class="cols-2">
      <div class="card tight">
        <div class="sec-head"><h3>Pending orders</h3><span class="pill ${pending.length ? 'warn' : ''}">${pending.length}</span></div>
        ${table(pending.slice(0, 6), [
    { k: 'id', label: 'Order', render: (r) => `<span class="mono">${esc(r.id)}</span>` },
    { k: 'userName', label: 'User' },
    { k: 'amount', label: 'USD', render: (r) => num(r.amount, 2) },
    { k: 'status', label: 'Status', render: (r) => statusPill(r.status) }
  ], (r) => actBtn(`orders:complete:${r.id}`, 'Complete', 'primary'))}
      </div>
      <div class="card tight">
        <div class="sec-head"><h3>Shortcuts</h3></div>
        <div class="stack-6">
          ${[['agents', 'Agent management', 'users'], ['methods', 'Payment methods', 'wallet'], ['deposits', 'Deposit queue', 'deposit'], ['kyc', 'KYC review', 'shield'], ['banners', 'Banners', 'image'], ['reports', 'Reports & audit', 'clock']]
    .map(([k, label, icon]) => `<button class="list-row" data-sec="${k}"><span class="led-ico">${ico(icon, 15)}</span><span class="grow"><strong>${label}</strong></span>${ico('chevron', 15)}</button>`).join('')}
        </div>
      </div>
    </div>`;
  $('[data-refresh]', main).addEventListener('click', () => renderSection(current));
  on(main, '[data-sec]', 'click', (e) => { current = e.currentTarget.getAttribute('data-sec'); paintNav(); renderSection(current); });
  on(main, '[data-act]', 'click', (e) => runAction(e.currentTarget.getAttribute('data-act')));
}

async function renderReports() {
  let ledger = [];
  let audit = [];
  try { ledger = (await api('/api/admin/collection/ledger')).rows || []; } catch { /* ignore */ }
  try { audit = (await api('/api/admin/collection/audit')).rows || []; } catch { /* ignore */ }
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>Transaction reports & audit</h2><p class="small muted">Every ledger movement and admin action</p></div>
    <button class="btn btn-sm btn-ghost" data-export>${ico('upload', 15)} Export JSON</button></div>
    <div class="card tight">
      <div class="sec-head"><h3>Ledger</h3><span class="pill">${ledger.length}</span></div>
      ${table(ledger.slice(0, 60), [
    { k: 'createdAt', label: 'When', render: (r) => esc(when(r.createdAt || r.at)) },
    { k: 'email', label: 'User' },
    { k: 'type', label: 'Type' },
    { k: 'asset', label: 'Asset', render: (r) => esc(String(r.asset || '').toUpperCase()) },
    { k: 'delta', label: 'Delta', render: (r) => `<span class="${Number(r.delta) < 0 ? 'down' : 'up'}">${Number(r.delta) > 0 ? '+' : ''}${num(r.delta, 2)}</span>` },
    { k: 'balance', label: 'Balance', render: (r) => num(r.balance, 2) },
    { k: 'note', label: 'Note' }
  ])}
    </div>
    <div class="card tight">
      <div class="sec-head"><h3>Audit log</h3><span class="pill">${audit.length}</span></div>
      ${table(audit.slice(0, 60), [
    { k: 'at', label: 'When', render: (r) => esc(when(r.at || r.createdAt)) },
    { k: 'action', label: 'Action' },
    { k: 'actorId', label: 'Actor' },
    { k: 'target', label: 'Target' }
  ])}
    </div>`;
  $('[data-export]', main).addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ ledger, audit }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `shahinx-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

async function renderSecurity() {
  const cfg = state.config || {};
  const main = $('#adminMain');
  main.innerHTML = `<div class="admin-head"><div><h2>Security settings</h2><p class="small muted">Admin password, maintenance mode and platform guards</p></div></div>
    <div class="cols-2">
      <form class="card tight" id="admPw">
        <div class="sec-head"><h3>${ico('lock', 16)} Change admin password</h3></div>
        <div class="field"><label for="cur">Current password</label><input id="cur" name="current" type="password" autocomplete="current-password" required></div>
        <div class="field"><label for="nw">New password</label><input id="nw" name="next" type="password" autocomplete="new-password" minlength="8" required></div>
        <div class="field"><label for="cf">Confirm new password</label><input id="cf" name="confirm" type="password" autocomplete="new-password" required></div>
        <button class="btn btn-primary btn-block" type="submit">Update password</button>
        <p class="tiny muted" style="margin-top:8px">All other sessions are signed out after a password change.</p>
      </form>
      <form class="card tight" id="admGuards">
        <div class="sec-head"><h3>${ico('shield', 16)} Platform guards</h3></div>
        ${fieldHtml({ k: 'maintenance', t: 'bool', label: 'Maintenance mode banner' }, cfg.maintenance)}
        ${fieldHtml({ k: 'autoSettle', t: 'bool', label: 'Auto-settle orders marked paid' }, cfg.autoSettle)}
        ${fieldHtml({ k: 'balanceHiddenByDefault', t: 'bool', label: 'Hide balances by default' }, cfg.balanceHiddenByDefault)}
        <button class="btn btn-primary btn-block" type="submit" style="margin-top:12px">Save guards</button>
        <div class="hr"></div>
        <div class="kv"><span>Signed in as</span><b>${esc(state.user.email)}</b></div>
        <div class="kv"><span>Role</span><b>${esc(state.user.role)}</b></div>
        <div class="kv"><span>Session</span><b>HttpOnly cookie</b></div>
      </form>
    </div>`;
  $('#admPw', main).addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (fd.get('next') !== fd.get('confirm')) return toast('Passwords do not match', 'err');
    try {
      await api('/api/admin/password', { method: 'POST', body: { current: fd.get('current'), next: fd.get('next') } });
      toast('Admin password updated', 'ok');
      form.reset();
    } catch (err) { toast(err.message, 'err'); }
  });
  $('#admGuards', main).addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      await patchSettings({
        maintenance: $('[name="maintenance"]', form).checked,
        autoSettle: $('[name="autoSettle"]', form).checked,
        balanceHiddenByDefault: $('[name="balanceHiddenByDefault"]', form).checked
      });
      await refreshConfig();
      toast('Guards saved', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  });
}

/* --------------------------------- shell --------------------------------- */

function paintNav() {
  const nav = $('#adminNav');
  if (!nav) return;
  nav.innerHTML = SECTIONS.map((g) => `<div class="admin-group">
    <div class="admin-group-label">${esc(g.group)}</div>
    ${g.items.map((it) => `<button class="admin-link ${current === it.k ? 'on' : ''}" data-sec="${it.k}">${ico(it.icon, 16)}<span>${esc(it.label)}</span></button>`).join('')}
  </div>`).join('');
  on(nav, '[data-sec]', 'click', (e) => {
    current = e.currentTarget.getAttribute('data-sec');
    paintNav();
    renderSection(current);
    window.scrollTo({ top: 0 });
  });
}

async function renderSection(key) {
  const main = $('#adminMain');
  if (!main) return;
  main.innerHTML = '<div class="empty">Loading…</div>';
  if (key === 'overview') return renderOverview();
  if (key === 'general') return renderGeneral();
  if (key === 'branding') return renderBranding('Website branding');
  if (key === 'logo') return renderBranding('Logo management', true);
  if (key === 'dashboard') return renderDashboardSettings();
  if (key === 'navigation') return renderNavigation();
  if (key === 'security') return renderSecurity();
  if (key === 'rates') return renderRates();
  if (key === 'stock') return renderStock();
  if (key === 'bonus') return renderBonus();
  if (key === 'reports') return renderReports();
  if (key === 'logos') return renderCollection('methods', 'Payment logo upload', ['name', 'logoFileId', 'enabled']);
  if (key === 'support') return renderCollection('tickets', 'Support inbox');
  if (RECORDS[key]) return renderRecords(key);
  if (COLLECTIONS[key]) return renderCollection(key);
  main.innerHTML = '<div class="empty">Unknown section</div>';
}

export async function adminPage() {
  if (!state.user) { go('auth?mode=login'); return; }
  if (state.user.role !== 'admin') {
    page(`<div class="stack"><div class="card"><div class="empty">${ico('lock', 26)}<h4>Admin access only</h4>
      <p class="small muted">This account does not have administrator permissions.</p>
      <button class="btn btn-sm btn-primary" data-go="home">Back to dashboard</button></div></div></div>`);
    on($('#view'), '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
    return;
  }
  if (!SECTIONS.some((g) => g.items.some((i) => i.k === current))) current = 'overview';
  page(`<div class="admin">
    <div class="admin-top">
      <button class="icon-btn" data-exit aria-label="Exit admin">${ico('back', 19)}</button>
      <div class="grow"><strong>Admin control center</strong><span class="tiny muted">${esc(state.config.brand || 'ShahinX')} · ${esc(state.user.email)}</span></div>
      <span class="pill gold">ADMIN</span>
    </div>
    <div class="admin-body">
      <aside class="admin-nav" id="adminNav"></aside>
      <section class="admin-main" id="adminMain"></section>
    </div>
  </div>`);
  paintNav();
  $('[data-exit]').addEventListener('click', () => go('profile'));
  await renderSection(current);
}
