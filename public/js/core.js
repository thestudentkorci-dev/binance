// ShahinX Exchange — client core: state, API, router, shell, UI primitives.

export const state = {
  config: null,
  user: null,
  markets: [],
  hidden: false,
  routes: {},
  chrome: 'app',
  timer: null,
  lastOrder: null
};

/* ------------------------------- helpers -------------------------------- */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const num = (v, d = 2) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const usd = (v, d = 2) => `${num(v, d)} USD`;
export const bdt = (v) => `৳ ${num(v, 2)}`;
export const shortNum = (v) => {
  const n = Number(v || 0);
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
};
export const when = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = String(html).trim();
  return t.content.firstElementChild;
}

export function on(root, selector, event, handler) {
  $$(selector, root).forEach((node) => node.addEventListener(event, handler));
}

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}

/* -------------------------------- icons --------------------------------- */

const P = {
  home: '<path d="M3.5 10.6 12 3.6l8.5 7"/><path d="M5.8 9.6V20h12.4V9.6"/>',
  markets: '<path d="M4 20V11"/><path d="M9.4 20V4.8"/><path d="M14.8 20v-6.4"/><path d="M20.2 20V8.4"/>',
  p2p: '<path d="M6.5 8.2h11l-3.2-3.2"/><path d="M17.5 15.8h-11l3.2 3.2"/>',
  wallet: '<path d="M3.2 8.6A2.6 2.6 0 0 1 5.8 6h11.4a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6.2a3 3 0 0 1-3-3z"/><path d="M15.8 12.6h2.4"/>',
  profile: '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 20c.7-3.6 3.6-5.6 7.2-5.6s6.5 2 7.2 5.6"/>',
  search: '<circle cx="11" cy="11" r="6.4"/><path d="m16 16 4 4"/>',
  bell: '<path d="M18 15.5V11a6 6 0 1 0-12 0v4.5L4.4 18h15.2z"/><path d="M9.6 18a2.4 2.4 0 0 0 4.8 0"/>',
  support: '<path d="M4.6 14v-2a7.4 7.4 0 0 1 14.8 0v2"/><path d="M4.6 13.4h2.6v5.2H6a1.4 1.4 0 0 1-1.4-1.4z"/><path d="M19.4 13.4h-2.6v5.2H18a1.4 1.4 0 0 0 1.4-1.4z"/>',
  eye: '<path d="M2.6 12S6 6.4 12 6.4 21.4 12 21.4 12 18 17.6 12 17.6 2.6 12 2.6 12Z"/><circle cx="12" cy="12" r="2.6"/>',
  eyeOff: '<path d="M4 4l16 16"/><path d="M9.9 5.2A9.6 9.6 0 0 1 12 5c6 0 9.4 5.6 9.4 5.6a17 17 0 0 1-2.6 3.3"/><path d="M6.3 7.4A17 17 0 0 0 2.6 10.6S6 16.2 12 16.2c1 0 1.9-.1 2.7-.4"/><path d="M10.3 10.4a2.4 2.4 0 0 0 3.4 3.3"/>',
  deposit: '<path d="M12 4v10"/><path d="m8 10.6 4 4 4-4"/><path d="M4.6 18.6h14.8"/>',
  withdraw: '<path d="M12 19V9"/><path d="m8 12.4 4-4 4 4"/><path d="M4.6 5.4h14.8"/>',
  buy: '<path d="M12 5v9"/><path d="m8.4 10.6 3.6 3.6 3.6-3.6"/><path d="M5.4 19h13.2"/>',
  sell: '<path d="M12 19v-9"/><path d="m8.4 13.4 3.6-3.6 3.6 3.6"/><path d="M5.4 5h13.2"/>',
  transfer: '<path d="M4.6 8.4h12l-2.8-2.8"/><path d="M19.4 15.6h-12l2.8 2.8"/>',
  more: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
  chevron: '<path d="m9.5 5.5 6 6.5-6 6.5"/>',
  chevronDown: '<path d="m5.5 9.5 6.5 6 6.5-6"/>',
  check: '<circle cx="12" cy="12" r="8.4"/><path d="m8.4 12.2 2.5 2.5 4.7-5"/>',
  copy: '<rect x="9" y="9" width="10.4" height="10.4" rx="2.4"/><path d="M15 6.4A2.4 2.4 0 0 0 12.6 4H6.4A2.4 2.4 0 0 0 4 6.4v6.2A2.4 2.4 0 0 0 6.4 15"/>',
  upload: '<path d="M12 16V5"/><path d="m8 8.6 4-4 4 4"/><path d="M4.6 16.4v2.2a1.8 1.8 0 0 0 1.8 1.8h11.2a1.8 1.8 0 0 0 1.8-1.8v-2.2"/>',
  shield: '<path d="M12 3.4 5.4 6v6c0 4.2 2.8 7 6.6 8.6 3.8-1.6 6.6-4.4 6.6-8.6V6z"/><path d="m9.2 12 2.1 2.1 3.7-4"/>',
  logout: '<path d="M14.6 8V5.8A1.8 1.8 0 0 0 12.8 4H6.4A1.8 1.8 0 0 0 4.6 5.8v12.4A1.8 1.8 0 0 0 6.4 20h6.4a1.8 1.8 0 0 0 1.8-1.8V16"/><path d="M10 12h10"/><path d="m17 9 3 3-3 3"/>',
  star: '<path d="m12 4.4 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4L4.2 10l5.4-.8z"/>',
  filter: '<path d="M4 6h16"/><path d="M7 12h10"/><path d="M10 18h4"/>',
  plus: '<path d="M12 5.4v13.2"/><path d="M5.4 12h13.2"/>',
  trash: '<path d="M5 7.4h14"/><path d="M9.4 7.4V5.2h5.2v2.2"/><path d="M6.6 7.4 7.6 20h8.8l1-12.6"/>',
  edit: '<path d="M5 19h3.4L19 8.4a2 2 0 0 0 0-2.8l-.6-.6a2 2 0 0 0-2.8 0L5 15.6z"/>',
  x: '<path d="m6 6 12 12"/><path d="m18 6-12 12"/>',
  back: '<path d="M19 12H5"/><path d="m10.6 6.4-5.6 5.6 5.6 5.6"/>',
  info: '<circle cx="12" cy="12" r="8.4"/><path d="M12 11v5.4"/><path d="M12 7.9h.01"/>',
  clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 1.8"/>',
  users: '<circle cx="9.2" cy="8.6" r="3.2"/><path d="M3.4 19.4c.6-3.1 3-4.8 5.8-4.8s5.2 1.7 5.8 4.8"/><path d="M16 5.6a3 3 0 0 1 0 5.9"/><path d="M17.4 14.9c2 .5 3.3 2 3.6 4.5"/>',
  lock: '<rect x="4.8" y="10.4" width="14.4" height="9.2" rx="2.4"/><path d="M8.4 10.4V8a3.6 3.6 0 0 1 7.2 0v2.4"/>',
  gear: '<circle cx="12" cy="12" r="2.8"/><path d="M19.4 12a7.4 7.4 0 0 0-.1-1.2l1.9-1.4-1.9-3.3-2.2.9a7.4 7.4 0 0 0-2-1.2L14.7 3h-3.8l-.4 2.4a7.4 7.4 0 0 0-2 1.2l-2.2-.9-1.9 3.3L6.3 10.8a7.4 7.4 0 0 0 0 2.4l-1.9 1.4 1.9 3.3 2.2-.9a7.4 7.4 0 0 0 2 1.2l.4 2.4h3.8l.4-2.4a7.4 7.4 0 0 0 2-1.2l2.2.9 1.9-3.3-1.9-1.4c.1-.4.1-.8.1-1.2z"/>',
  image: '<rect x="4" y="5.4" width="16" height="13.2" rx="2.4"/><circle cx="9" cy="10.4" r="1.6"/><path d="m5 17 4.6-4.4 3.4 3.2 2.6-2.4L20 17.4"/>',
  refresh: '<path d="M19.4 12a7.4 7.4 0 1 1-2.2-5.2"/><path d="M19.6 4.4v4.4h-4.4"/>',
  grid: '<rect x="4" y="4" width="6.6" height="6.6" rx="1.8"/><rect x="13.4" y="4" width="6.6" height="6.6" rx="1.8"/><rect x="4" y="13.4" width="6.6" height="6.6" rx="1.8"/><rect x="13.4" y="13.4" width="6.6" height="6.6" rx="1.8"/>',
  chart: '<path d="M4 19V5"/><path d="M4 19h16"/><path d="m7.4 15 3.6-4.4 3 2.6 4-5.4"/>',
  box: '<path d="M12 3.6 4.6 7.4v9.2L12 20.4l7.4-3.8V7.4z"/><path d="m4.6 7.4 7.4 3.9 7.4-3.9"/><path d="M12 11.3v9.1"/>'
};

export function ico(name, size = 20) {
  const d = P[name] || P.info;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

/* --------------------------------- UI ----------------------------------- */

export function toast(msg, kind = '') {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.className = `toast show ${kind}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    t.className = 'toast';
  }, 2800);
}

export function page(html) {
  const view = $('#view');
  if (!view) return;
  view.innerHTML = html;
}

export function loading() {
  page('<div class="empty">Loading…</div>');
}

let sheetEl = null;
export function closeSheet() {
  if (sheetEl) {
    sheetEl.remove();
    sheetEl = null;
  }
}

export function openSheet({ title, body, submitLabel = 'Confirm', onSubmit, danger = false, wide = false }) {
  closeSheet();
  const scrim = el(`
    <div class="scrim">
      <div class="sheet" role="dialog" aria-modal="true">
        <div class="sheet-grip"></div>
        <div class="sheet-head"><h3>${esc(title)}</h3>
          <button class="icon-btn" data-x>${ico('x', 18)}</button>
        </div>
        <form class="sheet-body">${body}</form>
      </div>
    </div>`);
  sheetEl = scrim;
  document.body.appendChild(scrim);
  const form = $('form', scrim);
  const close = () => closeSheet();
  $('[data-x]', scrim).addEventListener('click', close);
  scrim.addEventListener('click', (e) => {
    if (e.target === scrim) close();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type="submit"]', form);
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Working…';
    }
    try {
      await onSubmit(new FormData(form), form);
      closeSheet();
    } catch (err) {
      toast(err.message || 'Something went wrong', 'err');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = esc(submitLabel);
      }
    }
  });
  const foot = el(`<div class="btn-row" style="margin-top:6px">
      <button type="button" class="btn btn-ghost" data-cancel>Cancel</button>
      <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(submitLabel)}</button>
    </div>`);
  form.appendChild(foot);
  $('[data-cancel]', foot).addEventListener('click', close);
  if (wide) $('.sheet', scrim).style.maxWidth = '560px';
  return scrim;
}

export function guard(redirect = 'auth') {
  if (!state.user) {
    go(redirect);
    return false;
  }
  return true;
}

export function go(path) {
  const target = `#/${String(path).replace(/^#?\/?/, '')}`;
  if (location.hash === target) {
    render();
    return;
  }
  location.hash = target;
}

export function assetUrl(fileId) {
  return fileId ? `/api/files/${encodeURIComponent(fileId)}` : '';
}

export function logoMark(size = 34) {
  const id = state.config && state.config.logoFileId;
  if (id) return `<div class="brand-logo" style="width:${size}px;height:${size}px"><img src="${assetUrl(id)}" alt="logo"></div>`;
  const brand = (state.config && state.config.brand) || 'SHAHINX';
  return `<div class="brand-logo" style="width:${size}px;height:${size}px">${esc(brand.slice(0, 2))}</div>`;
}

export function statusPill(status) {
  const s = String(status || '');
  const map = {
    Completed: 'up',
    Approved: 'up',
    Rejected: 'down',
    Failed: 'down',
    Pending: 'warn',
    'Pending payment': 'warn',
    'Under review': 'warn',
    Processing: 'warn',
    Open: 'warn'
  };
  return `<span class="pill ${map[s] || ''}">${esc(s)}</span>`;
}

export function sparkline(seedText, positive = true, w = 58, h = 26) {
  let seed = 0;
  for (let i = 0; i < String(seedText).length; i += 1) seed = (seed * 31 + String(seedText).charCodeAt(i)) % 9973;
  const pts = [];
  let v = 0.5;
  for (let i = 0; i < 14; i += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const r = (seed / 2147483648 - 0.5) * 0.34;
    v = Math.max(0.08, Math.min(0.92, v + r + (positive ? 0.012 : -0.012)));
    pts.push([(i / 13) * w, h - v * h]);
  }
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const color = positive ? 'var(--up)' : 'var(--down)';
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true">
    <path d="${d}" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
  </svg>`;
}

export async function uploadImage(file, purpose) {
  if (!file) throw new Error('Choose an image first');
  if (file.size > 4 * 1024 * 1024) throw new Error('Image must be 4 MB or smaller');
  const data = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error('Could not read the file'));
    fr.readAsDataURL(file);
  });
  const out = await api('/api/files', { method: 'POST', body: { name: file.name, mime: file.type || 'image/png', data, purpose } });
  return out.file.id;
}

export function imageField(name, label, currentId, purpose = 'slip', hint = 'PNG or JPEG, max 4 MB') {
  return `<div class="field">
    <label>${esc(label)}</label>
    <div class="input-row">
      <div class="thumb" data-preview="${name}">${currentId ? `<img src="${assetUrl(currentId)}" alt="">` : ''}</div>
      <input type="file" accept="image/*" data-file="${name}" style="flex:1;font-size:12px;padding:8px">
    </div>
    <span class="hint">${esc(hint)}</span>
    <input type="hidden" name="${name}" value="${currentId || ''}">
  </div>`;
}

export function wireImageFields(root) {
  $$('[data-file]', root).forEach((input) => {
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const key = input.getAttribute('data-file');
      const hidden = $(`input[name="${key}"]`, root);
      const preview = $(`[data-preview="${key}"]`, root);
      input.disabled = true;
      try {
        const id = await uploadImage(file, hidden.getAttribute('data-purpose') || 'slip');
        if (hidden) hidden.value = id;
        if (preview) preview.innerHTML = `<img src="${assetUrl(id)}" alt="">`;
        toast('Image uploaded', 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        input.disabled = false;
      }
    });
  });
}

/* -------------------------------- shell --------------------------------- */

/* Admin-managed palette. Every value is validated as a hex colour on the
   server, and the fallbacks are the approved design tokens. */
function hexA(hex, alpha) {
  const h = String(hex || '').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return `rgba(252, 213, 53, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function applyTheme() {
  const t = (state.config && state.config.theme) || {};
  const root = document.documentElement;
  const map = {
    bg: '--bg', card: '--card', secondary: '--bg-2', accent: '--accent',
    text: '--text', muted: '--muted', up: '--up', line: '--line'
  };
  for (const [k, cssVar] of Object.entries(map)) {
    if (t[k]) root.style.setProperty(cssVar, t[k]);
  }
  if (t.accent) {
    root.style.setProperty('--accent-soft', hexA(t.accent, 0.12));
    root.style.setProperty('--accent-line', hexA(t.accent, 0.35));
  }
  if (t.line) {
    root.style.setProperty('--line-2', hexA(t.line, 0.75));
  }
}

export function syncHeader() {
  const c = state.config || {};
  applyTheme();
  const brandEl = $('#brandName');
  const sloganEl = $('#brandSlogan');
  const markEl = $('#brandMark');
  if (brandEl) brandEl.textContent = c.brand || 'SHAHINX';
  if (sloganEl) sloganEl.textContent = c.slogan || '';
  if (markEl) markEl.outerHTML = logoMark().replace('brand-logo', 'brand-logo" id="brandMark');
  const av = $('#profileBtn');
  if (av) av.textContent = state.user && state.user.name ? state.user.name.trim().charAt(0).toUpperCase() : 'U';
  const dot = $('#bellDot');
  if (dot) dot.style.display = (c.notifications || []).length ? 'block' : 'none';
  document.title = `${c.fullName || 'ShahinX Exchange'} — ${c.slogan || 'USD Exchange'}`;
}

export function renderNav(active) {
  const nav = $('#bnav');
  if (!nav) return;
  const items = ((state.config && state.config.nav) || []).filter((n) => n.enabled !== false);
  const icons = { home: 'home', markets: 'markets', trade: 'p2p', orders: 'list', wallet: 'wallet', p2p: 'p2p', profile: 'profile' };
  nav.innerHTML = items
    .map((n) => {
      const target = n.to || n.key;
      return `<a href="#/${esc(target)}" class="${active === n.key || active === target ? 'on' : ''}">${ico(icons[n.key] || 'grid', 20)}<span>${esc(n.label)}</span></a>`;
    })
    .join('');
}

export function mountShell() {
  const root = $('#root');
  const hdr = (state.config && state.config.header) || {};
  const showHeader = (k) => hdr[k] !== false;
  const actions = [
    showHeader('search') ? `<button class="icon-btn" data-nav="search" aria-label="Search">${ico('search', 19)}</button>` : '',
    showHeader('notifications') ? `<button class="icon-btn" data-nav="notifications" aria-label="Notifications">${ico('bell', 19)}<span class="dot" id="bellDot"></span></button>` : '',
    showHeader('support') ? `<button class="icon-btn" data-nav="support" aria-label="Support">${ico('support', 19)}</button>` : '',
    showHeader('profile') ? `<button class="avatar-btn" id="profileBtn" data-nav="profile" aria-label="Profile">U</button>` : ''
  ].filter(Boolean).join('');
  root.innerHTML = `
    <div class="app" id="app">
      <header class="hdr" id="hdr">
        <div class="hdr-top">
          <a class="brand" href="#/home">
            <span id="brandMark">${logoMark()}</span>
            <span class="brand-txt">
              <span class="brand-name" id="brandName">SHAHINX</span>
              <span class="brand-slogan" id="brandSlogan">USD Exchange</span>
            </span>
          </a>
          <div class="hdr-actions">${actions}</div>
        </div>
        <div class="notice" id="notice">${ico('info', 12)}<span id="noticeText"></span></div>
      </header>
      <main class="view" id="view"></main>
      <nav class="bnav" id="bnav"></nav>
    </div>
    <div class="toast" id="toast"></div>`;

  $$('[data-nav]', root).forEach((btn) => {
    btn.addEventListener('click', () => go(btn.getAttribute('data-nav')));
  });
  syncHeader();
  const n = $('#noticeText');
  if (n) n.textContent = (state.config && state.config.demoNotice) || '';
}

export function setChrome(mode) {
  const hdr = $('#hdr');
  const nav = $('#bnav');
  const app = $('#app');
  if (!hdr || !nav || !app) return;
  hdr.style.display = mode === 'none' ? 'none' : '';
  nav.style.display = mode === 'nav' ? '' : 'none';
  app.classList.toggle('nonav', mode !== 'nav');
}

/* -------------------------------- router -------------------------------- */

export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  return { parts: pathPart.split('/').filter(Boolean), query: new URLSearchParams(queryPart || '') };
}

export function route(key, handler, chrome = 'nav') {
  state.routes[key] = { handler, chrome };
}

export async function render() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
  closeSheet();
  const { parts, query } = parseHash();
  const key = parts[0] || 'home';
  const entry = state.routes[key] || state.routes.home;
  setChrome(entry.chrome);
  renderNav(key);
  try {
    await entry.handler(parts.slice(1), query);
  } catch (err) {
    page(`<div class="card"><h3>Could not load this page</h3><p class="muted small">${esc(err.message || 'Unexpected error')}</p>
      <button class="btn btn-sm" onclick="location.reload()">Reload</button></div>`);
  }
  window.scrollTo({ top: 0 });
}

export async function refreshConfig() {
  const out = await api('/api/config');
  state.config = out.config;
  state.user = out.user;
  if (out.config && out.config.balanceHiddenByDefault && !state.hiddenTouched) state.hidden = true;
  syncHeader();
  return out;
}

export async function refreshUser() {
  const out = await api('/api/auth/me');
  state.user = out.user;
  if (out.config) state.config = out.config;
  syncHeader();
  return out.user;
}

export function startRouter() {
  window.addEventListener('hashchange', render);
  render();
}
