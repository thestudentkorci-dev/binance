// ShahinX Exchange — app pages.
import {
  state, $, $$, esc, num, usd, bdt, shortNum, when, api, page, el, on, ico, go, openSheet,
  toast, guard, assetUrl, statusPill, sparkline, imageField, wireImageFields, logoMark, refreshConfig,
  refreshUser, closeSheet
} from './core.js';

/* ------------------------------ fragments ------------------------------- */

function backBar(title, sub = '') {
  return `<div class="row-card">
    <button class="icon-btn" data-back aria-label="Back">${ico('back', 19)}</button>
    <div><div class="sec-title">${esc(title)}</div>${sub ? `<div class="tiny muted">${esc(sub)}</div>` : ''}</div>
  </div>`;
}

function bindBack(root) {
  on(root, '[data-back]', 'click', () => (history.length > 1 ? history.back() : go('home')));
}

function methodLogo(m, size = 22) {
  if (!m) return '';
  if (m.logoFileId) return `<img class="pay-logo" src="${assetUrl(m.logoFileId)}" alt="${esc(m.name)}" style="width:${size}px;height:${size}px">`;
  const letter = esc((m.name || '?').slice(0, 1).toUpperCase());
  return `<span class="pay-logo fallback" style="--m:${esc(m.color || '#F0B90B')};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.5)}px">${letter}</span>`;
}

function marketLogo(m, size = 34) {
  const letter = esc((m.symbol || '?').slice(0, 3));
  return `<span class="mlogo" style="--m:${esc(m.color || '#F0B90B')};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.32)}px">${letter}</span>`;
}

function chgPill(change) {
  const c = Number(change || 0);
  return `<span class="chg-pill ${c < 0 ? 'neg' : ''}">${c >= 0 ? '+' : ''}${num(c, 2)}%</span>`;
}

function maskBalance(v, formatter) {
  return state.hidden ? '••••••' : formatter(v);
}

function emptyBox(title, body, cta) {
  return `<div class="empty">${ico('box', 26)}<h4>${esc(title)}</h4><p class="small muted">${esc(body)}</p>${cta || ''}</div>`;
}

/* --------------------------------- home --------------------------------- */

function bannerCard(b, i) {
  const theme = b.theme || (i % 3 === 0 ? 'gold' : i % 3 === 1 ? 'teal' : 'dark');
  const cta = b.cta ? `<button class="btn btn-sm ${theme === 'gold' ? '' : 'btn-ghost'}" data-banner="${esc(b.ctaLink || '')}">${esc(b.cta)}</button>` : '';
  return `<div class="promo-card ${theme}" data-slide="${i}">
    ${b.imageFileId ? `<img class="promo-bg" src="${assetUrl(b.imageFileId)}" alt="">` : ''}
    <div class="promo-copy">
      <span class="pill gold tiny">${esc(b.tag || 'FEATURED')}</span>
      <h3>${esc(b.title)}</h3>
      <p class="small">${esc(b.subtitle || '')}</p>
      ${cta}
    </div>
  </div>`;
}

export async function home() {
  const cfg = state.config || {};
  const vis = cfg.visibility || {};
  let markets = cfg.markets || [];
  try {
    const out = await api('/api/markets');
    if (Array.isArray(out.markets) && out.markets.length) markets = out.markets;
    if (Array.isArray(out.favorites)) state.favs = new Set(out.favorites);
  } catch { /* public config already has markets */ }
  if (!state.favs) {
    state.favs = new Set(markets.filter((m) => m.favorite).map((m) => m.id));
    if (!state.favs.size) state.favs = new Set(markets.slice(0, 2).map((m) => m.id));
  }

  let wallet = null;
  if (state.user) {
    try { wallet = await api('/api/wallet'); } catch { wallet = null; }
  }

  const u = (wallet && wallet.user) || state.user;
  const totalUsd = u ? Number(u.usd || 0) : 0;
  const frozenUsd = u ? Number(u.frozenUsd || 0) : 0;
  const bdtBal = u ? Number(u.bdt || 0) : 0;
  const usdMarket = markets.find((m) => m.symbol === 'USD') || markets[0] || { change: 0, price: 0 };
  const rate = Number(cfg.buyRate || 121);
  const change24 = Number(usdMarket.change || 0);

  const banners = (cfg.banners || []).filter((b) => b.enabled !== false);
  const show = (k, dflt = true) => (vis[k] === undefined ? dflt : Boolean(vis[k]));

  const quick = [
    { key: 'deposit', label: cfg.labels && cfg.labels.deposit || 'Deposit', icon: 'deposit' },
    { key: 'withdraw', label: cfg.labels && cfg.labels.withdraw || 'Withdraw', icon: 'withdraw' },
    { key: 'p2p?side=buy', label: cfg.labels && cfg.labels.buy || 'Buy USD', icon: 'buy' },
    { key: 'p2p?side=sell', label: cfg.labels && cfg.labels.sell || 'Sell USD', icon: 'sell' },
    { key: 'transfer', label: cfg.labels && cfg.labels.transfer || 'Transfer', icon: 'transfer' },
    { key: 'more', label: cfg.labels && cfg.labels.more || 'More', icon: 'more' }
  ];

  const html = `
    <div class="cols">
      <div class="stack">
        <section class="balance-card">
          <div class="bal-head">
            <span class="bal-label">${ico('wallet', 14)} ${esc((cfg.labels && cfg.labels.balance) || 'Total USD Balance')}
              <button class="icon-btn sm" data-eye aria-label="Toggle balance">${ico(state.hidden ? 'eyeOff' : 'eye', 16)}</button>
            </span>
            <span class="pill ${change24 < 0 ? 'down' : 'up'}">${change24 >= 0 ? '+' : ''}${num(change24, 2)}% 24H</span>
          </div>
          <div class="bal-value" data-bal="usd">${u ? maskBalance(totalUsd, (v) => num(v, 2)) : '0.00'}<span class="bal-unit">USD</span></div>
          <div class="bal-sub">≈ <span data-bal="bdt">${u ? maskBalance(bdtBal, (v) => bdt(v)) : bdt(0)}</span> · 1 USD = ${bdt(rate)}</div>
          <div class="bal-split">
            <div><span class="tiny muted">Available</span><strong data-bal="avail">${u ? maskBalance(0, () => usd(totalUsd - frozenUsd)) : usd(0)}</strong></div>
            <div><span class="tiny muted">In orders</span><strong data-bal="frozen">${u ? maskBalance(0, () => usd(frozenUsd)) : usd(0)}</strong></div>
          </div>
          ${u ? '' : `<div class="btn-row" style="margin-top:14px">
            <button class="btn btn-ghost btn-sm" data-go="auth?mode=login">Sign in</button>
            <button class="btn btn-primary btn-sm" data-go="auth?mode=signup">Create account</button>
          </div>`}
        </section>

        ${show('quickActions') ? `<section class="quick">${quick
          .map((q) => `<button class="q-item" data-go="${q.key}"><span class="q-ico">${ico(q.icon, 20)}</span><span>${esc(q.label)}</span></button>`)
          .join('')}</section>` : ''}

        ${show('slider') && banners.length ? `<section class="promo" id="promo">
          ${banners.map(bannerCard).join('')}
          <div class="dots" id="promoDots">${banners.map((_, i) => `<button class="dot ${i ? '' : 'on'}" data-dot="${i}"></button>`).join('')}</div>
        </section>` : ''}

        ${show('marketTabs') ? `<section class="card tight" id="markets">
          <div class="tabs" id="mktTabs">
            <button class="tab on" data-tab="favorites">Favorites</button>
            <button class="tab" data-tab="hot">Hot</button>
            <button class="tab" data-tab="gainers">Gainers</button>
            <button class="tab" data-tab="losers">Losers</button>
            <button class="tab" data-tab="volume">24H Volume</button>
          </div>
          <div class="mlist" id="mktList"></div>
        </section>` : ''}
      </div>

      <aside class="stack">
        <section class="card tight">
          <div class="sec-head"><h3>${ico('p2p', 16)} P2P Marketplace</h3><button class="btn btn-xs btn-ghost" data-go="p2p">View all</button></div>
          <div id="p2pPeek" class="stack-6"><div class="empty small">Loading rates…</div></div>
        </section>
        <section class="card tight">
          <div class="sec-head"><h3>${ico('chart', 16)} Wallet snapshot</h3><button class="btn btn-xs btn-ghost" data-go="wallet">Wallet</button></div>
          ${u ? `<div class="kv"><span>USD available</span><b>${maskBalance(0, () => usd(totalUsd - frozenUsd))}</b></div>
                 <div class="kv"><span>BDT balance</span><b>${maskBalance(0, () => bdt(bdtBal))}</b></div>
                 <div class="kv"><span>KYC status</span><b>${esc(u.kycStatus || 'Not submitted')}</b></div>`
      : `<p class="small muted">Sign in to see balances, orders and receipts.</p>`}
        </section>
        <section class="card tight">
          <div class="sec-head"><h3>${ico('clock', 16)} Recent activity</h3><button class="btn btn-xs btn-ghost" data-go="wallet">History</button></div>
          <div id="recent" class="stack-6"><div class="empty small">${u ? 'No transactions yet' : 'Sign in to view activity'}</div></div>
        </section>
      </aside>
    </div>`;

  page(html);
  const root = $('#view');

  // balance visibility
  $('[data-eye]', root).addEventListener('click', () => {
    state.hidden = !state.hidden;
    state.hiddenTouched = true;
    home();
  });

  on(root, '[data-go]', 'click', (e) => {
    const target = e.currentTarget.getAttribute('data-go');
    if (target === 'more') return openMore();
    go(target);
  });

  // promo slider
  const promo = $('#promo', root);
  if (promo) {
    const cards = $$('.promo-card', promo);
    const dots = $$('[data-dot]', promo);
    const setDot = (i) => dots.forEach((d, k) => d.classList.toggle('on', k === i));
    dots.forEach((d, i) => d.addEventListener('click', () => {
      cards[i].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      setDot(i);
    }));
    promo.addEventListener('scroll', () => {
      const w = cards[0] ? cards[0].offsetWidth + 12 : 1;
      setDot(Math.min(cards.length - 1, Math.round(promo.scrollLeft / w)));
    }, { passive: true });
    if (cards.length > 1) {
      let idx = 0;
      state.timer = setInterval(() => {
        if (!document.body.contains(promo)) return;
        idx = (idx + 1) % cards.length;
        promo.scrollTo({ left: idx * (cards[0].offsetWidth + 12), behavior: 'smooth' });
        setDot(idx);
      }, 5200);
    }
  }
  on(root, '[data-banner]', 'click', (e) => {
    const link = e.currentTarget.getAttribute('data-banner');
    if (!link) return;
    if (/^https?:/i.test(link)) window.open(link, '_blank', 'noopener');
    else go(link.replace(/^#?\/?/, ''));
  });

  // market tabs
  const listEl = $('#mktList', root);
  const renderList = (tab) => {
    let rows = markets.slice();
    if (tab === 'favorites') rows = rows.filter((m) => state.favs.has(m.id));
    if (tab === 'hot') rows = rows.slice().sort((a, b) => b.volume - a.volume).slice(0, 5);
    if (tab === 'gainers') rows = rows.slice().sort((a, b) => b.change - a.change).filter((m) => m.change > 0);
    if (tab === 'losers') rows = rows.slice().sort((a, b) => a.change - b.change).filter((m) => m.change < 0);
    if (tab === 'volume') rows = rows.slice().sort((a, b) => b.volume - a.volume);
    if (!rows.length) {
      listEl.innerHTML = emptyBox('Nothing here yet', tab === 'favorites' ? 'Tap the star on a market to add it to favorites.' : 'No assets match this filter.');
      return;
    }
    listEl.innerHTML = rows.map((m) => `<div class="mrow">
      ${marketLogo(m)}
      <div class="mname"><strong>${esc(m.name)}</strong><span class="msub">${esc(m.symbol)} · Vol ${shortNum(m.volume)}</span></div>
      ${sparkline(m.symbol + m.price, Number(m.change) >= 0)}
      <div class="mprice"><strong>${bdt(m.price)}</strong>${chgPill(m.change)}</div>
      <button class="star ${state.favs.has(m.id) ? 'on' : ''}" data-fav="${esc(m.id)}" aria-label="Favorite">${ico('star', 15)}</button>
    </div>`).join('');
    on(listEl, '[data-fav]', 'click', async (e) => {
      const id = e.currentTarget.getAttribute('data-fav');
      const onNow = !state.favs.has(id);
      if (onNow) state.favs.add(id); else state.favs.delete(id);
      e.currentTarget.classList.toggle('on', onNow);
      if (state.user) {
        try { await api(`/api/markets/${encodeURIComponent(id)}/favorite`, { method: 'POST', body: { favorite: onNow } }); }
        catch { toast('Could not save favorite', 'err'); }
      }
    });
  };
  if (listEl) {
    renderList('favorites');
    on(root, '#mktTabs .tab', 'click', (e) => {
      $$('#mktTabs .tab', root).forEach((t) => t.classList.toggle('on', t === e.currentTarget));
      renderList(e.currentTarget.getAttribute('data-tab'));
    });
  }

  // p2p peek + recent activity
  try {
    const out = await api('/api/agents?side=buy');
    const top = (out.agents || []).slice(0, 3);
    const peek = $('#p2pPeek', root);
    if (peek) {
      peek.innerHTML = top.length
        ? top.map((a) => `<button class="list-row" data-go="trade/buy/${esc(a.id)}">
            <span class="agent-av sm" style="--m:${esc(a.color)}">${a.avatarFileId ? `<img src="${assetUrl(a.avatarFileId)}" alt="">` : esc(a.name.slice(0, 2).toUpperCase())}</span>
            <span class="grow"><strong>${esc(a.name)}</strong><span class="tiny muted">Limit ${bdt(a.min)} – ${bdt(a.max)}</span></span>
            <span class="right"><strong>${bdt(a.rate)}</strong><span class="tiny muted">${shortNum(a.available)} USD</span></span>
          </button>`).join('')
        : '<div class="empty small">No agents online</div>';
      on(peek, '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
    }
  } catch { /* ignore */ }

  if (wallet && Array.isArray(wallet.ledger) && wallet.ledger.length) {
    const rec = $('#recent', root);
    if (rec) {
      rec.innerHTML = wallet.ledger.slice(0, 4).map((l) => `<div class="list-row static">
        <span class="led-ico ${Number(l.delta) < 0 ? 'down' : 'up'}">${ico(Number(l.delta) < 0 ? 'sell' : 'deposit', 15)}</span>
        <span class="grow"><strong>${esc(l.type || 'Transaction')}</strong><span class="tiny muted">${esc(when(l.createdAt || l.at))}</span></span>
        <span class="right"><strong class="${Number(l.delta) < 0 ? 'down' : 'up'}">${Number(l.delta) < 0 ? '-' : '+'}${num(Math.abs(Number(l.delta || 0)), 2)} ${esc((l.asset || 'usd').toUpperCase())}</strong></span>
      </div>`).join('');
    }
  }
}

export function openMore() {
  openSheet({
    title: 'More',
    submitLabel: 'Close',
    body: `<div class="stack-6">
      ${[
        ['markets', 'Markets', 'markets'],
        ['p2p', 'P2P Marketplace', 'p2p'],
        ['wallet', 'Wallet & history', 'wallet'],
        ['deposit', 'Deposit', 'deposit'],
        ['withdraw', 'Withdraw', 'withdraw'],
        ['transfer', 'Transfer', 'transfer'],
        ['kyc', 'KYC verification', 'shield'],
        ['support', 'Support', 'support'],
        ['notifications', 'Notifications', 'bell'],
        ['security', 'Account security', 'lock']
      ].map(([key, label, icon]) => `<button type="button" class="list-row" data-more="${key}">
        <span class="led-ico">${ico(icon, 16)}</span><span class="grow"><strong>${label}</strong></span>${ico('chevron', 15)}
      </button>`).join('')}
    </div>`,
    onSubmit: () => closeSheet()
  });
  on(document, '[data-more]', 'click', (e) => {
    const k = e.currentTarget.getAttribute('data-more');
    closeSheet();
    go(k);
  });
}

/* -------------------------------- markets ------------------------------- */

export async function marketsPage() {
  const cfg = state.config || {};
  let markets = cfg.markets || [];
  try {
    const out = await api('/api/markets');
    if (Array.isArray(out.markets)) markets = out.markets;
  } catch { /* keep config copy */ }
  const rows = markets.slice().sort((a, b) => b.volume - a.volume);
  const totalVol = rows.reduce((s, m) => s + Number(m.volume || 0), 0);

  page(`<div class="stack">
    <div class="sec-head"><h3>${ico('markets', 17)} Markets</h3><span class="pill gold">24H Vol ${shortNum(totalVol)}</span></div>
    <div class="card tight">
      ${rows.map((m) => `<div class="mrow">
        ${marketLogo(m)}
        <div class="mname"><strong>${esc(m.name)}</strong><span class="msub">${esc(m.symbol)} · Vol ${shortNum(m.volume)}</span></div>
        ${sparkline(m.symbol + m.price, Number(m.change) >= 0)}
        <div class="mprice"><strong>${bdt(m.price)}</strong>${chgPill(m.change)}</div>
      </div>`).join('') || emptyBox('No markets', 'Markets are managed from the admin panel.')}
    </div>
    <div class="card tight">
      <div class="sec-head"><h3>Exchange rate</h3></div>
      <div class="kv"><span>Buy rate (you pay)</span><b>${bdt(cfg.buyRate)}</b></div>
      <div class="kv"><span>Sell rate (you receive)</span><b>${bdt(cfg.sellRate)}</b></div>
      <div class="kv"><span>Withdrawal fee</span><b>${num(cfg.feePercent, 2)}%</b></div>
      <p class="tiny muted" style="margin:10px 0 0">Rates are demo values maintained by the platform admin and update instantly for every visitor.</p>
    </div>
  </div>`);
}

/* ---------------------------------- p2p --------------------------------- */

export async function p2pPage(parts, query) {
  const cfg = state.config || {};
  const side = query.get('side') === 'sell' ? 'sell' : 'buy';
  const method = query.get('method') || '';
  let out = { agents: [], methods: cfg.methods || [] };
  try { out = await api(`/api/agents?side=${side}${method ? `&method=${encodeURIComponent(method)}` : ''}`); } catch (err) { toast(err.message, 'err'); }
  const methods = out.methods && out.methods.length ? out.methods : cfg.methods || [];
  const agents = out.agents || [];

  page(`<div class="stack">
    <div class="sec-head"><h3>${ico('p2p', 17)} P2P Marketplace</h3><span class="pill">${agents.length} agents</span></div>
    <div class="seg full" id="sideSeg">
      <button class="${side === 'buy' ? 'on' : ''}" data-side="buy">Buy USD</button>
      <button class="${side === 'sell' ? 'on' : ''}" data-side="sell">Sell USD</button>
    </div>
    <div class="chips" id="methodChips">
      <button class="chip ${method ? '' : 'on'}" data-method="">All</button>
      ${methods.map((m) => `<button class="chip ${method === m.id ? 'on' : ''}" data-method="${esc(m.id)}">${methodLogo(m, 16)}${esc(m.name)}</button>`).join('')}
    </div>
    <div class="stack-6" id="agentList">
      ${agents.length ? agents.map((a) => agentCard(a, side, methods)).join('') : emptyBox('No agents available', 'Try another payment method or check back shortly.')}
    </div>
    <p class="tiny muted center">Orders are simulated in a demo ledger. No real money moves and no bank or MFS connection is used.</p>
  </div>`);

  const root = $('#view');
  on(root, '[data-side]', 'click', (e) => go(`p2p?side=${e.currentTarget.getAttribute('data-side')}${method ? `&method=${method}` : ''}`));
  on(root, '[data-method]', 'click', (e) => {
    const m = e.currentTarget.getAttribute('data-method');
    go(`p2p?side=${side}${m ? `&method=${m}` : ''}`);
  });
  on(root, '[data-trade]', 'click', (e) => go(e.currentTarget.getAttribute('data-trade')));
}

function agentCard(a, side, methods) {
  const chips = (a.methods || []).map((id) => {
    const m = methods.find((x) => x.id === id) || { id, name: id };
    return `<span class="pay-chip">${methodLogo(m, 15)}${esc(m.name)}</span>`;
  }).join('');
  return `<div class="agent">
    <div class="agent-top">
      <span class="agent-av" style="--m:${esc(a.color)}">${a.avatarFileId ? `<img src="${assetUrl(a.avatarFileId)}" alt="${esc(a.name)}">` : esc(a.name.slice(0, 2).toUpperCase())}</span>
      <div class="agent-meta">
        <div class="agent-name">${esc(a.name)}${a.verified ? `<span class="verified" title="Verified">${ico('check', 12)}</span>` : ''}</div>
        <div class="pay-chips">${chips}</div>
        <div class="agent-stats">
          <span>${num(a.trades, 0)} trades</span><i>·</i><span>${num(a.success, 1)}% success</span><i>·</i><span>${shortNum(a.available)} USD left</span>
        </div>
      </div>
      <div class="agent-rate"><span class="tiny muted">Rate</span><strong>${bdt(a.rate)}</strong></div>
    </div>
    <div class="agent-foot">
      <span class="tiny muted">Limit ${bdt(a.min)} – ${bdt(a.max)}</span>
      <button class="btn btn-sm btn-primary" data-trade="trade/${side}/${esc(a.id)}">${side === 'buy' ? 'Buy USD' : 'Sell USD'}</button>
    </div>
  </div>`;
}

/* --------------------------------- trade -------------------------------- */

export async function tradePage(parts) {
  if (!guard()) return;
  const [side = 'buy', agentId] = parts;
  const cfg = state.config || {};
  let out;
  try { out = await api(`/api/agents?side=${side}`); } catch (err) { toast(err.message, 'err'); return; }
  const methods = out.methods || cfg.methods || [];
  const agent = (out.agents || []).find((a) => a.id === agentId);
  if (!agent) {
    page(`<div class="stack">${backBar('Order', 'Agent not found')}<div class="card">${emptyBox('Agent unavailable', 'This agent may be disabled. Pick another one from the marketplace.', '<button class="btn btn-primary btn-sm" data-go="p2p">Back to P2P</button>')}</div></div>`);
    bindBack($('#view'));
    on($('#view'), '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
    return;
  }
  const isBuy = side !== 'sell';
  const agentMethods = methods.filter((m) => (agent.methods || []).includes(m.id));
  const firstMethod = agentMethods[0] || methods[0];

  page(`<div class="stack">
    ${backBar(isBuy ? 'Buy USD' : 'Sell USD', `${agent.name} · ${bdt(agent.rate)} per USD`)}
    <div class="card tight">
      <div class="agent-top">
        <span class="agent-av" style="--m:${esc(agent.color)}">${agent.avatarFileId ? `<img src="${assetUrl(agent.avatarFileId)}" alt="">` : esc(agent.name.slice(0, 2).toUpperCase())}</span>
        <div class="agent-meta">
          <div class="agent-name">${esc(agent.name)}${agent.verified ? `<span class="verified">${ico('check', 12)}</span>` : ''}</div>
          <div class="agent-stats"><span>${num(agent.trades, 0)} trades</span><i>·</i><span>${num(agent.success, 1)}% success</span></div>
        </div>
        <div class="agent-rate"><span class="tiny muted">Rate</span><strong>${bdt(agent.rate)}</strong></div>
      </div>
      <div class="hr"></div>
      <div class="kv"><span>Available stock</span><b>${usd(agent.available)}</b></div>
      <div class="kv"><span>Transaction limit</span><b>${bdt(agent.min)} – ${bdt(agent.max)}</b></div>
      <div class="kv"><span>Your ${isBuy ? 'BDT' : 'USD'} balance</span><b>${isBuy ? bdt(state.user.bdt) : usd(state.user.usd)}</b></div>
    </div>

    <form class="card tight" id="tradeForm">
      <div class="sec-head"><h3>${ico('buy', 16)} Order details</h3><span class="pill gold">${esc(agent.name)}</span></div>
      <div class="field">
        <label for="amount">USD amount</label>
        <div class="input-row">
          <input id="amount" name="amount" type="number" inputmode="decimal" min="1" step="0.01" placeholder="0.00" required>
          <div class="input-suffix">USD</div>
        </div>
        <span class="hint">Min ${num(agent.min, 2)} USD · Max ${num(agent.max, 2)} USD</span>
      </div>
      <div class="chips" id="amtChips">
        ${[25, 50, 100, 250, 500].map((v) => `<button type="button" class="chip" data-amt="${v}">${v} USD</button>`).join('')}
      </div>
      <div class="field">
        <label for="method">Payment method</label>
        <select id="method" name="method">${agentMethods.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select>
      </div>
      <div class="pay-summary" id="summary">
        <div class="kv"><span>Rate</span><b>${bdt(agent.rate)}</b></div>
        <div class="kv total"><span>${isBuy ? 'You pay' : 'You receive'}</span><b id="totalOut">${bdt(0)}</b></div>
      </div>
      <div class="notice inline">${ico('info', 13)}<span>${isBuy ? 'BDT is deducted from your demo balance when you confirm.' : 'USD is deducted and BDT credited after the agent confirms.'}</span></div>
      <button class="btn btn-primary btn-block" type="submit">${isBuy ? 'Confirm buy order' : 'Confirm sell order'}</button>
    </form>
  </div>`);

  const root = $('#view');
  bindBack(root);
  const form = $('#tradeForm', root);
  const amountEl = $('#amount', form);
  const totalOut = $('#totalOut', root);
  const recalc = () => {
    const v = Number(amountEl.value || 0);
    totalOut.textContent = bdt(v * agent.rate);
  };
  amountEl.addEventListener('input', recalc);
  on(root, '[data-amt]', 'click', (e) => {
    amountEl.value = e.currentTarget.getAttribute('data-amt');
    recalc();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount = Number(amountEl.value || 0);
    if (!amount) return toast('Enter a USD amount', 'err');
    if (amount < Number(agent.min)) return toast(`Minimum is ${num(agent.min, 2)} USD`, 'err');
    if (amount > Number(agent.max)) return toast(`Maximum is ${num(agent.max, 2)} USD`, 'err');
    if (amount > Number(agent.available)) return toast('Amount exceeds agent stock', 'err');
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    btn.textContent = 'Placing order…';
    try {
      const res = await api('/api/orders', {
        method: 'POST',
        body: { agentId: agent.id, kind: isBuy ? 'buy' : 'sell', amount, method: $('#method', form).value }
      });
      await refreshUser();
      toast('Order created', 'ok');
      go(`order/${res.order.id}`);
    } catch (err) {
      toast(err.message, 'err');
      btn.disabled = false;
      btn.textContent = isBuy ? 'Confirm buy order' : 'Confirm sell order';
    }
  });
}

/* --------------------------------- order -------------------------------- */

const STEPS = {
  buy: ['Order created', 'Payment sent', 'Completed'],
  sell: ['Order created', 'USD locked', 'Completed']
};

export async function orderPage(parts) {
  if (!guard()) return;
  const id = parts[0];
  let out;
  try { out = await api(`/api/orders/${encodeURIComponent(id)}`); } catch (err) {
    page(`<div class="stack">${backBar('Order details')}<div class="card">${emptyBox('Order not found', err.message, '<button class="btn btn-sm" data-go="p2p">Marketplace</button>')}</div></div>`);
    bindBack($('#view'));
    on($('#view'), '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
    return;
  }
  const o = out.order;
  const isBuy = o.kind === 'buy';
  const steps = STEPS[isBuy ? 'buy' : 'sell'];
  const done = o.status === 'Completed';
  const failed = o.status === 'Cancelled' || o.status === 'Rejected';
  const activeStep = done ? 3 : failed ? 1 : o.slipFileId ? 2 : 1;

  page(`<div class="stack">
    ${backBar('Order details', o.id)}
    <div class="card tight">
      <div class="sec-head"><h3>${isBuy ? 'Buy' : 'Sell'} ${usd(o.amount)}</h3>${statusPill(o.status)}</div>
      <div class="timeline">
        ${steps.map((s, i) => `<div class="tl-item ${i < activeStep ? 'on' : ''} ${failed && i === activeStep ? 'bad' : ''}">
          <span class="tl-dot">${i < activeStep ? ico('check', 12) : ''}</span>
          <div><div class="tl-title">${esc(s)}</div><div class="tl-sub">${i === 0 ? esc(when(o.created)) : i === 1 ? (o.slipFileId ? 'Receipt attached' : 'Awaiting receipt') : done ? esc(when(o.updated)) : 'Pending'}</div></div>
        </div>`).join('')}
      </div>
    </div>

    <div class="card tight">
      <div class="kv"><span>Order ID</span><b class="mono">${esc(o.id)}</b></div>
      <div class="kv"><span>Agent</span><b>${esc(o.agentName || '—')}</b></div>
      <div class="kv"><span>Rate</span><b>${bdt(o.rate)}</b></div>
      <div class="kv"><span>Amount</span><b>${usd(o.amount)}</b></div>
      <div class="kv total"><span>Total</span><b>${bdt(o.total)}</b></div>
      <div class="kv"><span>Payment method</span><b>${esc((state.config.methods || []).find((m) => m.id === o.method)?.name || o.method || '—')}</b></div>
      <div class="kv"><span>Status</span><b>${esc(o.status)}</b></div>
      ${o.note ? `<div class="kv"><span>Note</span><b>${esc(o.note)}</b></div>` : ''}
      <div class="btn-row" style="margin-top:12px">
        <button class="btn btn-sm btn-ghost" data-copy="${esc(o.id)}">${ico('copy', 14)} Copy ID</button>
        ${o.slipFileId ? `<a class="btn btn-sm btn-ghost" href="${assetUrl(o.slipFileId)}" target="_blank" rel="noopener">${ico('image', 14)} Receipt</a>` : ''}
      </div>
    </div>

    ${o.status === 'Pending payment' || o.status === 'Pending' ? `<div class="card tight">
      <div class="sec-head"><h3>${ico('upload', 16)} Payment receipt</h3></div>
      ${imageField('slip', 'Attach your payment slip', o.slipFileId, 'slip', 'PNG or JPEG up to 4 MB')}
      <div class="btn-row">
        <button class="btn btn-ghost" data-cancel-order>Cancel order</button>
        <button class="btn btn-primary" data-paid>I have paid</button>
      </div>
    </div>` : ''}

    <div class="card tight">
      <div class="sec-head"><h3>${ico('clock', 16)} Transaction history</h3><button class="btn btn-xs btn-ghost" data-go="wallet">All history</button></div>
      <div id="orderLedger" class="stack-6"><div class="empty small">Loading…</div></div>
    </div>
  </div>`);

  const root = $('#view');
  bindBack(root);
  on(root, '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
  on(root, '[data-copy]', 'click', async (e) => {
    try { await navigator.clipboard.writeText(e.currentTarget.getAttribute('data-copy')); toast('Order ID copied', 'ok'); }
    catch { toast('Copy failed', 'err'); }
  });
  wireImageFields(root);

  const paidBtn = $('[data-paid]', root);
  if (paidBtn) {
    paidBtn.addEventListener('click', async () => {
      const slip = $('input[name="slip"]', root);
      if (!slip || !slip.value) return toast('Upload the receipt first', 'err');
      paidBtn.disabled = true;
      try {
        await api(`/api/orders/${encodeURIComponent(o.id)}/slip`, { method: 'POST', body: { fileId: slip.value } });
        await api(`/api/orders/${encodeURIComponent(o.id)}/paid`, { method: 'POST', body: {} });
        await refreshUser();
        toast('Payment submitted for confirmation', 'ok');
        orderPage(parts);
      } catch (err) {
        toast(err.message, 'err');
        paidBtn.disabled = false;
      }
    });
  }
  const cancelBtn = $('[data-cancel-order]', root);
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      openSheet({
        title: 'Cancel this order?',
        body: '<p class="small muted">Any locked amount returns to your available balance.</p>',
        submitLabel: 'Cancel order',
        danger: true,
        onSubmit: async () => {
          await api(`/api/orders/${encodeURIComponent(o.id)}/cancel`, { method: 'POST', body: {} });
          await refreshUser();
          toast('Order cancelled', 'ok');
          orderPage(parts);
        }
      });
    });
  }

  try {
    const w = await api('/api/wallet');
    const box = $('#orderLedger', root);
    const rows = (w.ledger || []).filter((l) => String(l.ref || '').includes(o.id)).slice(0, 8);
    if (box) {
      box.innerHTML = rows.length
        ? rows.map((l) => `<div class="list-row static">
            <span class="led-ico ${Number(l.delta) < 0 ? 'down' : 'up'}">${ico(Number(l.delta) < 0 ? 'sell' : 'deposit', 15)}</span>
            <span class="grow"><strong>${esc(l.type || 'Entry')}</strong><span class="tiny muted">${esc(when(l.createdAt || l.at))}</span></span>
            <span class="right"><strong class="${Number(l.delta) < 0 ? 'down' : 'up'}">${Number(l.delta) > 0 ? '+' : ''}${num(l.delta, 2)} ${esc(String(l.asset || 'usd').toUpperCase())}</strong></span>
          </div>`).join('')
        : '<div class="empty small">No ledger entries for this order yet</div>';
    }
  } catch { /* ignore */ }
}

/* -------------------------------- deposit ------------------------------- */

export async function depositPage() {
  if (!guard()) return;
  const cfg = state.config || {};
  const methods = cfg.methods || [];
  const accounts = cfg.accounts || [];
  let deposits = [];
  try { deposits = (await api('/api/deposits')).deposits || []; } catch { /* ignore */ }

  page(`<div class="stack">
    ${backBar('Deposit', 'Add demo BDT balance with a payment receipt')}
    <div class="cols-2">
      <form class="card tight" id="depForm">
        <div class="field">
          <label for="amount">Amount (BDT)</label>
          <div class="input-row"><input id="amount" name="amount" type="number" inputmode="decimal" min="${num(cfg.minDeposit, 2)}" step="1" placeholder="0.00" required><div class="input-suffix">BDT</div></div>
          <span class="hint">Minimum ${bdt(cfg.minDeposit)}</span>
        </div>
        <div class="chips" id="depChips">${[500, 1000, 2500, 5000].map((v) => `<button type="button" class="chip" data-amt="${v}">৳${v}</button>`).join('')}</div>
        <div class="field">
          <label>Payment method</label>
          <div class="chips" id="depMethods">
            ${methods.map((m, i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-m="${esc(m.id)}">${methodLogo(m, 16)}${esc(m.name)}</button>`).join('')}
          </div>
          <input type="hidden" name="methodId" value="${esc(methods[0] ? methods[0].id : '')}">
        </div>
        <div class="card sub tight" id="instructions"><div class="empty small">Select a method to see payment instructions</div></div>
        <div class="field">
          <label for="reference">Reference / transaction ID</label>
          <input id="reference" name="reference" placeholder="e.g. TXN8FJ20K" required>
          <span class="hint">Copy it from your payment confirmation.</span>
        </div>
        ${imageField('slip', 'Receipt upload', null, 'slip', 'Screenshot or photo of the payment')}
        <button class="btn btn-primary btn-block" type="submit">Submit deposit request</button>
        <p class="tiny muted center" style="margin:10px 0 0">Demo only — no real money is collected. An admin reviews and credits the demo ledger.</p>
      </form>

      <div class="stack">
        <div class="card tight">
          <div class="sec-head"><h3>${ico('clock', 16)} Deposit history</h3><span class="pill">${deposits.length}</span></div>
          <div class="stack-6" id="depList">
            ${deposits.length ? deposits.map((d) => historyCard('deposit', d)).join('') : '<div class="empty small">No deposits yet</div>'}
          </div>
        </div>
      </div>
    </div>
  </div>`);

  const root = $('#view');
  bindBack(root);
  wireImageFields(root);
  const form = $('#depForm', root);
  const amountEl = $('#amount', form);
  on(root, '#depChips [data-amt]', 'click', (e) => { amountEl.value = e.currentTarget.getAttribute('data-amt'); });

  const paintInstructions = (methodId) => {
    const acc = accounts.find((a) => a.methodId === methodId);
    const m = methods.find((x) => x.id === methodId);
    const box = $('#instructions', root);
    if (!box) return;
    box.innerHTML = acc
      ? `<div class="sec-head"><h3>${methodLogo(m, 18)} ${esc(m ? m.name : 'Payment')}</h3><span class="pill gold">Demo account</span></div>
         <div class="kv"><span>Account name</span><b>${esc(acc.accountName)}</b></div>
         <div class="kv"><span>Account number</span><b class="mono">${esc(acc.accountNumber)}</b></div>
         <p class="tiny muted" style="margin:8px 0 0">${esc(acc.instructions || 'Send the amount to this account, then attach the receipt below.')}</p>`
      : `<div class="empty small">No demo account configured for this method yet</div>`;
  };
  paintInstructions(methods[0] ? methods[0].id : '');
  on(root, '#depMethods [data-m]', 'click', (e) => {
    $$('#depMethods .chip', root).forEach((c) => c.classList.remove('on'));
    e.currentTarget.classList.add('on');
    const id = e.currentTarget.getAttribute('data-m');
    $('input[name="methodId"]', form).value = id;
    paintInstructions(id);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    btn.textContent = 'Submitting…';
    try {
      await api('/api/deposits', {
        method: 'POST',
        body: {
          amount: Number(fd.get('amount') || 0),
          methodId: fd.get('methodId'),
          reference: fd.get('reference'),
          fileId: fd.get('slip') || null
        }
      });
      toast('Deposit submitted for review', 'ok');
      depositPage();
    } catch (err) {
      toast(err.message, 'err');
      btn.disabled = false;
      btn.textContent = 'Submit deposit request';
    }
  });
}

function historyCard(kind, row) {
  const status = row.status || 'Pending';
  const title = kind === 'deposit'
    ? `${bdt(row.amount)} deposit`
    : kind === 'withdraw'
      ? `${bdt(row.amount)} withdrawal`
      : `${usd(row.amount)} transfer`;
  const sub = kind === 'transfer'
    ? `${row.direction === 'in' ? 'From' : 'To'} ${esc(row.counterparty || row.toEmail || row.fromEmail || 'user')}`
    : esc(row.methodName || row.methodId || '');
  return `<div class="list-row static">
    <span class="led-ico">${ico(kind === 'deposit' ? 'deposit' : kind === 'withdraw' ? 'withdraw' : 'transfer', 15)}</span>
    <span class="grow"><strong>${title}</strong><span class="tiny muted">${sub} · ${esc(when(row.created || row.createdAt))}</span></span>
    <span class="right">${statusPill(status)}</span>
  </div>`;
}

/* ------------------------------- withdraw ------------------------------- */

export async function withdrawPage() {
  if (!guard()) return;
  const cfg = state.config || {};
  const methods = cfg.methods || [];
  let withdrawals = [];
  try { withdrawals = (await api('/api/withdrawals')).withdrawals || []; } catch { /* ignore */ }
  const available = Number(state.user.bdt || 0);
  const feePct = Number(cfg.feePercent || 0);

  page(`<div class="stack">
    ${backBar('Withdraw', 'Move demo BDT to your payment account')}
    <div class="cols-2">
      <form class="card tight" id="wdForm">
        <div class="card sub tight">
          <div class="kv"><span>Available balance</span><b>${bdt(available)}</b></div>
          <div class="kv"><span>Frozen (pending)</span><b>${bdt(state.user.frozenBdt)}</b></div>
        </div>
        <div class="field">
          <label for="amount">Withdrawal amount (BDT)</label>
          <div class="input-row"><input id="amount" name="amount" type="number" inputmode="decimal" min="${num(cfg.minWithdraw, 2)}" step="1" placeholder="0.00" required><div class="input-suffix">BDT</div></div>
          <span class="hint">Minimum ${bdt(cfg.minWithdraw)} · Fee ${num(feePct, 2)}%</span>
        </div>
        <div class="chips" id="wdChips">
          ${[25, 50, 100].map((p) => `<button type="button" class="chip" data-pct="${p}">${p}%</button>`).join('')}
          <button type="button" class="chip" data-max>Max</button>
        </div>
        <div class="field">
          <label>Withdrawal method</label>
          <div class="chips" id="wdMethods">
            ${methods.map((m, i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-m="${esc(m.id)}">${methodLogo(m, 16)}${esc(m.name)}</button>`).join('')}
          </div>
          <input type="hidden" name="methodId" value="${esc(methods[0] ? methods[0].id : '')}">
        </div>
        <div class="field"><label for="accountName">Account holder name</label><input id="accountName" name="accountName" placeholder="Full name" required></div>
        <div class="field"><label for="accountNumber">Account / wallet number</label><input id="accountNumber" name="accountNumber" placeholder="01XXXXXXXXX" required></div>
        <div class="pay-summary">
          <div class="kv"><span>Amount</span><b id="wdAmount">${bdt(0)}</b></div>
          <div class="kv"><span>Fee (${num(feePct, 2)}%)</span><b id="wdFee">${bdt(0)}</b></div>
          <div class="kv total"><span>You receive</span><b id="wdNet">${bdt(0)}</b></div>
        </div>
        <button class="btn btn-primary btn-block" type="submit">Request withdrawal</button>
        <p class="tiny muted center" style="margin:10px 0 0">The amount is frozen while pending. Rejected requests return to your balance automatically.</p>
      </form>

      <div class="card tight">
        <div class="sec-head"><h3>${ico('clock', 16)} Withdrawal history</h3><span class="pill">${withdrawals.length}</span></div>
        <div class="stack-6">${withdrawals.length ? withdrawals.map((w) => historyCard('withdraw', w)).join('') : '<div class="empty small">No withdrawals yet</div>'}</div>
      </div>
    </div>
  </div>`);

  const root = $('#view');
  bindBack(root);
  const form = $('#wdForm', root);
  const amountEl = $('#amount', form);
  const calc = () => {
    const a = Number(amountEl.value || 0);
    const fee = (a * feePct) / 100;
    $('#wdAmount', root).textContent = bdt(a);
    $('#wdFee', root).textContent = bdt(fee);
    $('#wdNet', root).textContent = bdt(Math.max(0, a - fee));
  };
  amountEl.addEventListener('input', calc);
  on(root, '[data-pct]', 'click', (e) => {
    amountEl.value = Math.floor((available * Number(e.currentTarget.getAttribute('data-pct'))) / 100);
    calc();
  });
  on(root, '[data-max]', 'click', () => { amountEl.value = Math.floor(available); calc(); });
  on(root, '#wdMethods [data-m]', 'click', (e) => {
    $$('#wdMethods .chip', root).forEach((c) => c.classList.remove('on'));
    e.currentTarget.classList.add('on');
    $('input[name="methodId"]', form).value = e.currentTarget.getAttribute('data-m');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const amount = Number(fd.get('amount') || 0);
    if (amount > available) return toast('Amount exceeds available balance', 'err');
    openSheet({
      title: 'Confirm withdrawal',
      body: `<div class="kv"><span>Amount</span><b>${bdt(amount)}</b></div>
             <div class="kv"><span>Fee</span><b>${bdt((amount * feePct) / 100)}</b></div>
             <div class="kv total"><span>You receive</span><b>${bdt(amount - (amount * feePct) / 100)}</b></div>
             <div class="kv"><span>Account</span><b>${esc(fd.get('accountNumber'))}</b></div>`,
      submitLabel: 'Confirm withdrawal',
      onSubmit: async () => {
        await api('/api/withdrawals', {
          method: 'POST',
          body: {
            amount,
            methodId: fd.get('methodId'),
            accountName: fd.get('accountName'),
            accountNumber: fd.get('accountNumber')
          }
        });
        await refreshUser();
        toast('Withdrawal requested', 'ok');
        withdrawPage();
      }
    });
  });
}

/* ------------------------------- transfer ------------------------------- */

export async function transferPage() {
  if (!guard()) return;
  const cfg = state.config || {};
  let transfers = [];
  try { transfers = (await api('/api/transfers')).transfers || []; } catch { /* ignore */ }

  page(`<div class="stack">
    ${backBar('Transfer', 'Send demo USD to another user instantly')}
    <div class="cols-2">
      <form class="card tight" id="trForm">
        <div class="card sub tight">
          <div class="kv"><span>Available USD</span><b>${usd(state.user.usd)}</b></div>
          <div class="kv"><span>Minimum transfer</span><b>${usd(cfg.minTransfer)}</b></div>
        </div>
        <div class="field">
          <label for="receiver">Receiver email or user ID</label>
          <input id="receiver" name="receiver" placeholder="name@example.com or usr_…" required>
          <span class="hint">The receiver must have a ShahinX account.</span>
        </div>
        <div class="field">
          <label for="amount">USD amount</label>
          <div class="input-row"><input id="amount" name="amount" type="number" inputmode="decimal" min="${num(cfg.minTransfer, 2)}" step="0.01" placeholder="0.00" required><div class="input-suffix">USD</div></div>
        </div>
        <div class="chips" id="trChips">${[10, 25, 50, 100].map((v) => `<button type="button" class="chip" data-amt="${v}">${v} USD</button>`).join('')}</div>
        <div class="field"><label for="note">Note (optional)</label><input id="note" name="note" maxlength="120" placeholder="What is this for?"></div>
        <div class="pay-summary"><div class="kv total"><span>You send</span><b id="trOut">${usd(0)}</b></div></div>
        <button class="btn btn-primary btn-block" type="submit">Review transfer</button>
      </form>

      <div class="card tight">
        <div class="sec-head"><h3>${ico('clock', 16)} Transfer history</h3><span class="pill">${transfers.length}</span></div>
        <div class="stack-6">${transfers.length ? transfers.map((t) => historyCard('transfer', t)).join('') : '<div class="empty small">No transfers yet</div>'}</div>
      </div>
    </div>
  </div>`);

  const root = $('#view');
  bindBack(root);
  const form = $('#trForm', root);
  const amountEl = $('#amount', form);
  amountEl.addEventListener('input', () => { $('#trOut', root).textContent = usd(Number(amountEl.value || 0)); });
  on(root, '[data-amt]', 'click', (e) => {
    amountEl.value = e.currentTarget.getAttribute('data-amt');
    $('#trOut', root).textContent = usd(Number(amountEl.value || 0));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const amount = Number(fd.get('amount') || 0);
    const receiver = String(fd.get('receiver') || '').trim();
    if (!receiver) return toast('Enter a receiver', 'err');
    if (amount > Number(state.user.usd)) return toast('Amount exceeds available USD', 'err');
    openSheet({
      title: 'Confirm transfer',
      body: `<div class="kv"><span>To</span><b>${esc(receiver)}</b></div>
             <div class="kv"><span>Amount</span><b>${usd(amount)}</b></div>
             ${fd.get('note') ? `<div class="kv"><span>Note</span><b>${esc(fd.get('note'))}</b></div>` : ''}
             <p class="tiny muted">Transfers settle instantly in the demo ledger and cannot be reversed.</p>`,
      submitLabel: 'Send transfer',
      onSubmit: async () => {
        const res = await api('/api/transfers', { method: 'POST', body: { receiver, amount, note: fd.get('note') } });
        await refreshUser();
        toast(`Sent · ${res.transfer.id}`, 'ok');
        transferPage();
      }
    });
  });
}

/* -------------------------------- wallet -------------------------------- */

export async function walletPage() {
  if (!guard()) return;
  const cfg = state.config || {};
  let out;
  try { out = await api('/api/wallet'); } catch (err) { toast(err.message, 'err'); return; }
  state.user = out.user;
  const assets = out.assets || [];
  const ledger = out.ledger || [];
  const totalUsd = Number(out.user.usd || 0) + Number(out.user.frozenUsd || 0);
  const totalBdt = Number(out.user.bdt || 0) + Number(out.user.frozenBdt || 0);

  page(`<div class="stack">
    <div class="sec-head"><h3>${ico('wallet', 17)} Wallet</h3><span class="pill ${out.user.kycStatus === 'Approved' ? 'up' : ''}">KYC ${esc(out.user.kycStatus)}</span></div>
    <div class="balance-card">
      <div class="bal-head"><span class="bal-label">${ico('wallet', 14)} Total balance</span>
        <button class="icon-btn sm" data-eye aria-label="Toggle">${ico(state.hidden ? 'eyeOff' : 'eye', 16)}</button></div>
      <div class="bal-value">${state.hidden ? '••••••' : num(totalUsd, 2)}<span class="bal-unit">USD</span></div>
      <div class="bal-sub">≈ ${state.hidden ? '••••••' : bdt(totalBdt)} total demo value</div>
      <div class="quick" style="margin-top:14px">
        <button class="q-item" data-go="deposit"><span class="q-ico">${ico('deposit', 19)}</span><span>Deposit</span></button>
        <button class="q-item" data-go="withdraw"><span class="q-ico">${ico('withdraw', 19)}</span><span>Withdraw</span></button>
        <button class="q-item" data-go="transfer"><span class="q-ico">${ico('transfer', 19)}</span><span>Transfer</span></button>
        <button class="q-item" data-go="p2p"><span class="q-ico">${ico('p2p', 19)}</span><span>P2P</span></button>
      </div>
    </div>

    <div class="card tight">
      <div class="sec-head"><h3>Assets</h3><span class="tiny muted">${assets.length} assets</span></div>
      ${assets.map((a) => `<div class="mrow">
        ${marketLogo({ symbol: a.symbol, color: a.color }, 32)}
        <div class="mname"><strong>${esc(a.name)}</strong><span class="msub">${esc(a.symbol)}${a.frozen ? ` · ${num(a.frozen, 2)} frozen` : ''}</span></div>
        <div class="mprice"><strong>${num(a.available, 2)}</strong><span class="tiny muted">${esc(a.symbol)}</span></div>
      </div>`).join('')}
    </div>

    <div class="card tight">
      <div class="sec-head"><h3>${ico('clock', 16)} Transaction history</h3><span class="pill">${ledger.length}</span></div>
      <div class="stack-6">
        ${ledger.length ? ledger.map((l) => `<div class="list-row static">
          <span class="led-ico ${Number(l.delta) < 0 ? 'down' : 'up'}">${ico(Number(l.delta) < 0 ? 'sell' : 'deposit', 15)}</span>
          <span class="grow"><strong>${esc(l.type || 'Entry')}</strong><span class="tiny muted">${esc(l.note || '')} ${l.note ? '·' : ''} ${esc(when(l.createdAt || l.at))}</span></span>
          <span class="right"><strong class="${Number(l.delta) < 0 ? 'down' : 'up'}">${Number(l.delta) > 0 ? '+' : ''}${num(l.delta, 2)} ${esc(String(l.asset || 'usd').toUpperCase())}</strong>
          <span class="tiny muted">bal ${num(l.balance, 2)}</span></span>
        </div>`).join('') : '<div class="empty small">No transactions yet</div>'}
      </div>
    </div>
    <p class="tiny muted center">Ledger entries are demo records. Every balance change is written once with an idempotency key so a transaction can never apply twice.</p>
  </div>`);

  const root = $('#view');
  on(root, '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
  const eye = $('[data-eye]', root);
  if (eye) eye.addEventListener('click', () => { state.hidden = !state.hidden; state.hiddenTouched = true; walletPage(); });
}

/* -------------------------------- profile ------------------------------- */

export async function profilePage() {
  if (!guard()) return;
  const u = state.user;
  const cfg = state.config || {};
  const rows = [
    ['kyc', 'KYC verification', u.kycStatus, 'shield'],
    ['security', 'Account security', 'Password & sessions', 'lock'],
    ['wallet', 'Wallet & ledger', 'Balances and history', 'wallet'],
    ['notifications', 'Notifications', `${(cfg.notifications || []).length} updates`, 'bell'],
    ['support', 'Support', cfg.supportEmail || 'Contact us', 'support'],
    ['markets', 'Markets', 'Rates and volume', 'markets']
  ];
  page(`<div class="stack">
    <div class="card tight">
      <div class="agent-top">
        <span class="agent-av" style="--m:var(--accent)">${esc(u.name.slice(0, 2).toUpperCase())}</span>
        <div class="agent-meta">
          <div class="agent-name">${esc(u.name)} ${u.role === 'admin' ? '<span class="pill gold">ADMIN</span>' : ''}</div>
          <div class="tiny muted">${esc(u.email)}</div>
          <div class="agent-stats"><span class="mono">${esc(u.id)}</span></div>
        </div>
        <button class="icon-btn" data-copy="${esc(u.id)}" aria-label="Copy user id">${ico('copy', 16)}</button>
      </div>
      <div class="hr"></div>
      <div class="kv"><span>Available USD</span><b>${usd(u.usd)}</b></div>
      <div class="kv"><span>BDT balance</span><b>${bdt(u.bdt)}</b></div>
      <div class="kv"><span>KYC status</span><b>${statusPill(u.kycStatus)}</b></div>
      <div class="kv"><span>Member since</span><b>${esc(when(u.createdAt))}</b></div>
    </div>

    <div class="card tight">
      ${rows.map(([key, label, sub, icon]) => `<button class="list-row" data-go="${key}">
        <span class="led-ico">${ico(icon, 16)}</span>
        <span class="grow"><strong>${esc(label)}</strong><span class="tiny muted">${esc(sub)}</span></span>
        ${ico('chevron', 15)}
      </button>`).join('')}
      ${u.role === 'admin' ? `<button class="list-row" data-go="admin">
        <span class="led-ico gold">${ico('gear', 16)}</span>
        <span class="grow"><strong>Admin control center</strong><span class="tiny muted">24 management categories</span></span>
        ${ico('chevron', 15)}
      </button>` : ''}
    </div>

    <div class="card tight">
      <div class="sec-head"><h3>${ico('grid', 16)} Install the app</h3></div>
      <p class="small muted">On Android Chrome open the browser menu and choose <b>Install app</b> (or tap the install prompt) to add ShahinX to your home screen.</p>
      <button class="btn btn-sm btn-ghost" data-install>${ico('plus', 14)} Install</button>
    </div>

    <button class="btn btn-danger btn-block" data-logout>${ico('logout', 16)} Sign out</button>
    <p class="tiny muted center">${esc(cfg.demoNotice || '')}</p>
  </div>`);

  const root = $('#view');
  on(root, '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
  on(root, '[data-copy]', 'click', async (e) => {
    try { await navigator.clipboard.writeText(e.currentTarget.getAttribute('data-copy')); toast('User ID copied', 'ok'); } catch { toast('Copy failed', 'err'); }
  });
  const inst = $('[data-install]', root);
  if (inst) inst.addEventListener('click', async () => {
    if (state.deferredPrompt) {
      state.deferredPrompt.prompt();
      const choice = await state.deferredPrompt.userChoice;
      toast(choice.outcome === 'accepted' ? 'Installing…' : 'Install dismissed', choice.outcome === 'accepted' ? 'ok' : '');
      state.deferredPrompt = null;
    } else {
      toast('Use the browser menu → “Install app”', '');
    }
  });
  $('[data-logout]', root).addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch { /* ignore */ }
    state.user = null;
    await refreshConfig();
    toast('Signed out', 'ok');
    go('auth?mode=login');
  });
}

/* ---------------------------------- kyc --------------------------------- */

export async function kycPage() {
  if (!guard()) return;
  const u = state.user;
  let out = { kyc: [], status: u.kycStatus, reason: u.kycReason };
  try { out = await api('/api/kyc'); } catch { /* ignore */ }
  const status = out.status || 'Not submitted';
  const canSubmit = status !== 'Approved' && status !== 'Pending';

  page(`<div class="stack">
    ${backBar('KYC verification', 'Identity checks keep the demo marketplace safe')}
    <div class="card tight">
      <div class="sec-head"><h3>${ico('shield', 16)} Current status</h3>${statusPill(status)}</div>
      ${status === 'Rejected' && out.reason ? `<div class="notice inline bad">${ico('info', 13)}<span>${esc(out.reason)}</span></div>` : ''}
      <p class="small muted">${status === 'Approved' ? 'Your identity is verified. You can trade, deposit and withdraw without limits.' : status === 'Pending' ? 'Your documents are under review. This usually takes a few minutes in the demo.' : 'Submit a document to unlock higher demo limits.'}</p>
    </div>

    ${canSubmit ? `<form class="card tight" id="kycForm">
      <div class="sec-head"><h3>${ico('upload', 16)} Submit documents</h3></div>
      <div class="field"><label for="fullName">Full name</label><input id="fullName" name="fullName" value="${esc(u.name)}" required></div>
      <div class="field"><label for="docType">Document type</label>
        <select id="docType" name="docType">
          <option value="NID">National ID</option>
          <option value="Passport">Passport</option>
          <option value="Driving licence">Driving licence</option>
        </select>
      </div>
      <div class="field"><label for="docNumber">Document number</label><input id="docNumber" name="docNumber" placeholder="e.g. 1990123456789" required></div>
      ${imageField('doc', 'Document photo', null, 'kyc', 'Front side, PNG or JPEG up to 4 MB')}
      <button class="btn btn-primary btn-block" type="submit">Submit for review</button>
    </form>` : ''}

    <div class="card tight">
      <div class="sec-head"><h3>${ico('clock', 16)} Submission history</h3><span class="pill">${(out.kyc || []).length}</span></div>
      <div class="stack-6">
        ${(out.kyc || []).length ? out.kyc.map((k) => `<div class="list-row static">
          <span class="led-ico">${ico('shield', 15)}</span>
          <span class="grow"><strong>${esc(k.docType)} · ${esc(k.docNumber)}</strong><span class="tiny muted">${esc(when(k.created))}</span></span>
          <span class="right">${statusPill(k.status)}</span>
        </div>`).join('') : '<div class="empty small">No submissions yet</div>'}
      </div>
    </div>
  </div>`);

  const root = $('#view');
  bindBack(root);
  wireImageFields(root);
  const form = $('#kycForm', root);
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      if (!fd.get('doc')) return toast('Attach a document photo', 'err');
      const btn = $('button[type="submit"]', form);
      btn.disabled = true;
      btn.textContent = 'Submitting…';
      try {
        await api('/api/kyc', {
          method: 'POST',
          body: { fullName: fd.get('fullName'), docType: fd.get('docType'), docNumber: fd.get('docNumber'), fileId: fd.get('doc') }
        });
        await refreshUser();
        toast('Documents submitted', 'ok');
        kycPage();
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false;
        btn.textContent = 'Submit for review';
      }
    });
  }
}

/* ------------------------------- security ------------------------------- */

export async function securityPage() {
  if (!guard()) return;
  page(`<div class="stack">
    ${backBar('Account security', 'Password and session controls')}
    <form class="card tight" id="pwForm">
      <div class="sec-head"><h3>${ico('lock', 16)} Change password</h3></div>
      <div class="field"><label for="current">Current password</label><input id="current" name="current" type="password" autocomplete="current-password" required></div>
      <div class="field"><label for="next">New password</label><input id="next" name="next" type="password" autocomplete="new-password" minlength="8" required>
        <span class="hint">At least 8 characters. Stored as a scrypt hash, never in plain text.</span></div>
      <div class="field"><label for="confirm">Confirm new password</label><input id="confirm" name="confirm" type="password" autocomplete="new-password" required></div>
      <button class="btn btn-primary btn-block" type="submit">Update password</button>
    </form>
    <div class="card tight">
      <div class="sec-head"><h3>${ico('shield', 16)} Session</h3><span class="pill up">Active</span></div>
      <div class="kv"><span>Account</span><b>${esc(state.user.email)}</b></div>
      <div class="kv"><span>Role</span><b>${esc(state.user.role)}</b></div>
      <div class="kv"><span>Session type</span><b>HttpOnly cookie, 7 days</b></div>
      <button class="btn btn-sm btn-ghost" style="margin-top:12px" data-signout>Sign out of this device</button>
    </div>
  </div>`);

  const root = $('#view');
  bindBack(root);
  const form = $('#pwForm', root);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    if (fd.get('next') !== fd.get('confirm')) return toast('New passwords do not match', 'err');
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    try {
      await api('/api/account/password', { method: 'POST', body: { current: fd.get('current'), next: fd.get('next') } });
      toast('Password updated', 'ok');
      form.reset();
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      btn.disabled = false;
    }
  });
  $('[data-signout]', root).addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch { /* ignore */ }
    state.user = null;
    await refreshConfig();
    go('auth?mode=login');
  });
}

/* -------------------------------- support ------------------------------- */

export async function supportPage() {
  const cfg = state.config || {};
  let tickets = [];
  if (state.user) {
    try { tickets = (await api('/api/support')).tickets || []; } catch { /* ignore */ }
  }
  page(`<div class="stack">
    ${backBar('Support', 'We reply in the demo support inbox')}
    <div class="card tight">
      <div class="kv"><span>Email</span><b>${esc(cfg.supportEmail || '—')}</b></div>
      <div class="kv"><span>Phone</span><b>${esc(cfg.supportPhone || '—')}</b></div>
      <p class="tiny muted" style="margin:8px 0 0">${esc(cfg.demoNotice || '')}</p>
    </div>
    ${state.user ? `<form class="card tight" id="tkForm">
      <div class="sec-head"><h3>${ico('support', 16)} New ticket</h3></div>
      <div class="field"><label for="subject">Subject</label><input id="subject" name="subject" maxlength="120" required></div>
      <div class="field"><label for="message">Message</label><textarea id="message" name="message" rows="4" maxlength="1200" required></textarea></div>
      <button class="btn btn-primary btn-block" type="submit">Send message</button>
    </form>
    <div class="card tight">
      <div class="sec-head"><h3>${ico('clock', 16)} Your tickets</h3><span class="pill">${tickets.length}</span></div>
      <div class="stack-6">${tickets.length ? tickets.map((t) => `<div class="list-row static">
        <span class="led-ico">${ico('support', 15)}</span>
        <span class="grow"><strong>${esc(t.subject)}</strong><span class="tiny muted">${esc(t.message || '')}</span></span>
        <span class="right">${statusPill(t.status || 'Open')}</span>
      </div>`).join('') : '<div class="empty small">No tickets yet</div>'}</div>
    </div>` : `<div class="card tight">${emptyBox('Sign in for support', 'Create an account to open a ticket and track replies.', '<button class="btn btn-sm btn-primary" data-go="auth?mode=login">Sign in</button>')}</div>`}
  </div>`);

  const root = $('#view');
  bindBack(root);
  on(root, '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
  const form = $('#tkForm', root);
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const btn = $('button[type="submit"]', form);
      btn.disabled = true;
      try {
        await api('/api/support', { method: 'POST', body: { subject: fd.get('subject'), message: fd.get('message') } });
        toast('Ticket sent', 'ok');
        supportPage();
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false;
      }
    });
  }
}

/* ----------------------------- notifications ---------------------------- */

export async function notificationsPage() {
  const cfg = state.config || {};
  const rows = cfg.notifications || [];
  page(`<div class="stack">
    ${backBar('Notifications', 'Platform updates')}
    <div class="card tight">
      ${rows.length ? rows.map((n) => `<div class="list-row static">
        <span class="led-ico gold">${ico('bell', 15)}</span>
        <span class="grow"><strong>${esc(n.title)}</strong><span class="tiny muted">${esc(n.body)}</span></span>
        <span class="right"><span class="tiny muted">${esc(when(n.at))}</span></span>
      </div>`).join('') : emptyBox('No notifications', 'Platform announcements from the admin will appear here.')}
    </div>
  </div>`);
  bindBack($('#view'));
}

/* --------------------------------- search ------------------------------- */

export async function searchPage() {
  const cfg = state.config || {};
  page(`<div class="stack">
    ${backBar('Search', 'Assets, agents and pages')}
    <div class="card tight">
      <div class="input-row">
        <input id="q" placeholder="Search USD, bKash, wallet…" autocomplete="off">
        <div class="input-suffix">${ico('search', 16)}</div>
      </div>
    </div>
    <div id="results" class="stack-6"></div>
  </div>`);
  const root = $('#view');
  bindBack(root);
  const input = $('#q', root);
  const box = $('#results', root);
  const markets = cfg.markets || [];
  const pages = [
    ['home', 'Dashboard', 'home'], ['markets', 'Markets', 'markets'], ['p2p', 'P2P marketplace', 'p2p'],
    ['wallet', 'Wallet', 'wallet'], ['deposit', 'Deposit', 'deposit'], ['withdraw', 'Withdraw', 'withdraw'],
    ['transfer', 'Transfer', 'transfer'], ['kyc', 'KYC verification', 'shield'], ['support', 'Support', 'support'],
    ['profile', 'Profile', 'profile']
  ];
  const render = () => {
    const q = input.value.trim().toLowerCase();
    const ms = markets.filter((m) => !q || `${m.name} ${m.symbol}`.toLowerCase().includes(q));
    const ps = pages.filter(([, label]) => !q || label.toLowerCase().includes(q));
    box.innerHTML = `
      ${ms.length ? `<div class="card tight"><div class="sec-head"><h3>Assets</h3></div>
        ${ms.map((m) => `<div class="mrow">${marketLogo(m, 30)}<div class="mname"><strong>${esc(m.name)}</strong><span class="msub">${esc(m.symbol)}</span></div>
        <div class="mprice"><strong>${bdt(m.price)}</strong>${chgPill(m.change)}</div></div>`).join('')}</div>` : ''}
      ${ps.length ? `<div class="card tight"><div class="sec-head"><h3>Pages</h3></div>
        ${ps.map(([key, label, icon]) => `<button class="list-row" data-go="${key}"><span class="led-ico">${ico(icon, 15)}</span><span class="grow"><strong>${label}</strong></span>${ico('chevron', 15)}</button>`).join('')}</div>` : ''}
      ${!ms.length && !ps.length ? emptyBox('No matches', 'Try a different keyword.') : ''}`;
    on(box, '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
  };
  input.addEventListener('input', render);
  render();
  input.focus();
}

/* ---------------------------------- auth -------------------------------- */

export async function authPage(parts, query) {
  const cfg = state.config || {};
  const mode = query.get('mode') === 'signup' ? 'signup' : 'login';
  if (state.user) { go('home'); return; }
  page(`<div class="auth-wrap">
    <div class="auth-card">
      <div class="auth-logo">${logoMark(52)}</div>
      <h1>${esc(cfg.brand || 'SHAHINX')}</h1>
      <p class="small muted">${esc(cfg.slogan || 'USD Exchange')} — ${mode === 'signup' ? 'create your demo account' : 'welcome back'}</p>
      <div class="seg full" style="margin:16px 0">
        <button class="${mode === 'login' ? 'on' : ''}" data-mode="login">Sign in</button>
        <button class="${mode === 'signup' ? 'on' : ''}" data-mode="signup">Sign up</button>
      </div>
      <form id="authForm" class="stack-6">
        ${mode === 'signup' ? `<div class="field"><label for="name">Full name</label><input id="name" name="name" autocomplete="name" required></div>` : ''}
        <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required></div>
        <div class="field"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" minlength="8" required>
          <span class="hint">${mode === 'signup' ? 'At least 8 characters.' : ''}</span></div>
        <button class="btn btn-primary btn-block" type="submit">${mode === 'signup' ? 'Create account' : 'Sign in'}</button>
      </form>
      <div class="auth-foot">
        ${mode === 'signup'
    ? 'Already registered? <button class="link" data-mode="login">Sign in</button>'
    : 'New here? <button class="link" data-mode="signup">Create a demo account</button>'}
      </div>
      <p class="tiny muted center" style="margin-top:14px">${esc(cfg.demoNotice || '')}</p>
      <p class="tiny muted center">Admin demo login: <b>admin@shahinx.demo</b> / <b>Admin@6126</b></p>
    </div>
  </div>`);

  const root = $('#view');
  on(root, '[data-mode]', 'click', (e) => go(`auth?mode=${e.currentTarget.getAttribute('data-mode')}`));
  const form = $('#authForm', root);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    btn.textContent = 'Please wait…';
    try {
      const body = { email: fd.get('email'), password: fd.get('password') };
      if (mode === 'signup') body.name = fd.get('name');
      await api(`/api/auth/${mode === 'signup' ? 'signup' : 'login'}`, { method: 'POST', body });
      await refreshConfig();
      toast(mode === 'signup' ? 'Account created' : 'Welcome back', 'ok');
      go('home');
    } catch (err) {
      toast(err.message, 'err');
      btn.disabled = false;
      btn.textContent = mode === 'signup' ? 'Create account' : 'Sign in';
    }
  });
}

/* -------------------------------- support: admin route placeholder ------ */

export async function notFound() {
  page(`<div class="stack"><div class="card">${emptyBox('Page not found', 'The link may be outdated.', '<button class="btn btn-sm btn-primary" data-go="home">Go to dashboard</button>')}</div></div>`);
  on($('#view'), '[data-go]', 'click', (e) => go(e.currentTarget.getAttribute('data-go')));
}
