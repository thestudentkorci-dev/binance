// End-to-end functional check for the ShahinX demo exchange backend.
// Boots the real server on a throwaway port + data dir, then exercises the whole
// demo workflow: signup -> P2P order -> receipt upload -> settlement -> deposit ->
// withdraw -> transfer -> KYC -> admin control of every entity -> PWA assets.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const port = 4100 + Math.floor(Math.random() * 800);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shahinx-demo-'));
const base = `http://127.0.0.1:${port}`;

const child = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ADMIN_EMAIL: 'admin@test.demo', ADMIN_PASSWORD: 'Admin@6126' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` — ${detail}`}`);
}

function client() {
  let jar = '';
  return async function req(p, { method = 'GET', body } = {}) {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (jar) headers.cookie = jar;
    const res = await fetch(base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const c of setCookies) {
      const m = /sx_sid=([^;]*)/.exec(c);
      if (m) jar = `sx_sid=${m[1]}`;
    }
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return { status: res.status, data, headers: res.headers };
  };
}

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';

async function waitReady() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

try {
  const ready = await waitReady();
  check('server boots and answers /api/health', ready, serverLog.slice(-400));
  if (!ready) throw new Error('server did not start');

  const anon = client();
  const alice = client();
  const bob = client();
  const admin = client();

  /* ------------------------------- bootstrap ------------------------------ */

  const health = await anon('/api/health');
  check('health reports demo mode', health.status === 200 && health.data?.mode === 'demo', JSON.stringify(health.data));

  const cfg = await anon('/api/config');
  const config = cfg.data?.config;
  check('public config exposes branding, buy/sell rates and payment methods',
    Boolean(config?.brand) && typeof config?.buyRate === 'number' && typeof config?.sellRate === 'number' && Array.isArray(config?.methods) && config.methods.length >= 4,
    JSON.stringify(config).slice(0, 300));
  check('public config carries the global demo notice', typeof config?.demoNotice === 'string' && config.demoNotice.length > 10, JSON.stringify(config?.demoNotice));
  check('public config carries admin-controlled banners and dashboard visibility',
    Array.isArray(config?.banners) && Array.isArray(config?.markets) && config?.visibility && typeof config.visibility === 'object',
    JSON.stringify({ banners: config?.banners?.length, markets: config?.markets?.length }));

  const meAnon = await anon('/api/auth/me');
  check('anonymous visitor gets null user (no crash)', meAnon.status === 200 && meAnon.data?.user === null, JSON.stringify(meAnon.data));

  /* --------------------------------- auth --------------------------------- */

  const signup = await alice('/api/auth/signup', { method: 'POST', body: { name: 'Alice Demo', email: 'alice@demo.test', password: 'secret123' } });
  check('signup creates a demo account with a user id', [200, 201].includes(signup.status) && signup.data?.user?.email === 'alice@demo.test' && /^usr_/.test(signup.data?.user?.id || ''), JSON.stringify(signup.data).slice(0, 200));
  check('new account starts with zero demo balance', signup.data?.user?.usd === 0 && signup.data?.user?.bdt === 0, JSON.stringify(signup.data?.user));

  const dupe = await anon('/api/auth/signup', { method: 'POST', body: { name: 'Duplicate User', email: 'alice@demo.test', password: 'secret123' } });
  check('duplicate email is rejected', dupe.status === 409, `${dupe.status} ${JSON.stringify(dupe.data)}`);

  const weak = await anon('/api/auth/signup', { method: 'POST', body: { name: 'X', email: 'weak@demo.test', password: '123' } });
  check('short password is rejected', weak.status === 400, String(weak.status));

  const me = await alice('/api/auth/me');
  check('session cookie authenticates the demo user', me.data?.user?.email === 'alice@demo.test', JSON.stringify(me.data).slice(0, 160));

  const bobSignup = await bob('/api/auth/signup', { method: 'POST', body: { name: 'Bob Demo', email: 'bob@demo.test', password: 'secret123' } });
  const bobId = bobSignup.data?.user?.id;
  check('second demo account can register', Boolean(bobId), JSON.stringify(bobSignup.data).slice(0, 160));

  const forbidden = await alice('/api/admin/overview');
  check('a normal user cannot open the admin API', [401, 403].includes(forbidden.status), String(forbidden.status));

  /* -------------------------------- markets ------------------------------- */

  const markets = await anon('/api/markets');
  check('market list returns seeded assets with price, change and volume',
    markets.status === 200 && markets.data?.markets?.length >= 4 &&
    markets.data.markets.every((m) => typeof m.price === 'number' && typeof m.change === 'number' && typeof m.volume === 'number'),
    JSON.stringify(markets.data).slice(0, 240));

  const fav = await alice(`/api/markets/${markets.data.markets[0].id}/favorite`, { method: 'POST', body: {} });
  check('user can favourite a market asset', fav.status === 200, JSON.stringify(fav.data).slice(0, 160));

  /* ---------------------------------- P2P --------------------------------- */

  const agents = await anon('/api/agents?side=buy');
  check('P2P marketplace returns seeded demo offers', agents.status === 200 && agents.data?.agents?.length >= 3, JSON.stringify(agents.data).slice(0, 200));
  const agent = agents.data.agents[0];
  check('demo offers carry rate, limits, stock and accepted payment methods',
    typeof agent.rate === 'number' && agent.min > 0 && agent.max >= agent.min && agent.available > 0 && agent.methods.length > 0,
    JSON.stringify(agent));

  const badOrder = await alice('/api/orders', { method: 'POST', body: { agentId: agent.id, amount: agent.min / 2, method: agent.methods[0], kind: 'buy' } });
  check('order below the agent minimum is rejected', badOrder.status === 400, JSON.stringify(badOrder.data));

  /* --------------------------- funding + admin ---------------------------- */

  const methodId = config.methods[0].id;
  const receiptUpload = await alice('/api/files', { method: 'POST', body: { name: 'receipt.png', mime: 'image/png', purpose: 'slip', data: `data:image/png;base64,${PNG}` } });
  const slipId = receiptUpload.data?.file?.id;
  check('demo receipt upload is stored server-side', [200, 201].includes(receiptUpload.status) && Boolean(slipId), JSON.stringify(receiptUpload.data).slice(0, 200));

  const deposit = await alice('/api/deposits', { method: 'POST', body: { amount: 20000, methodId, reference: 'REF-DEMO-1', fileId: slipId } });
  const dep = deposit.data?.deposit;
  check('deposit request is created as pending', [200, 201].includes(deposit.status) && dep?.status === 'Pending', JSON.stringify(deposit.data).slice(0, 240));
  check('deposit stores the payment reference and receipt', dep?.reference === 'REF-DEMO-1' && dep?.fileId === slipId, JSON.stringify(dep));

  const smallDeposit = await alice('/api/deposits', { method: 'POST', body: { amount: 1, methodId } });
  check('deposit below the configured minimum is rejected', smallDeposit.status === 400, JSON.stringify(smallDeposit.data));

  const adminLogin = await admin('/api/auth/login', { method: 'POST', body: { email: 'admin@test.demo', password: 'Admin@6126' } });
  check('admin can log in with the seeded admin account', adminLogin.status === 200 && adminLogin.data?.user?.role === 'admin', JSON.stringify(adminLogin.data).slice(0, 200));

  const overview = await admin('/api/admin/overview');
  check('admin overview reports users and pending queues',
    overview.status === 200 && overview.data?.users === 3 && overview.data?.orders === 0 && overview.data?.pendingDeposits === 1,
    JSON.stringify(overview.data).slice(0, 300));

  const settingsSave = await admin('/api/admin/settings', { method: 'PATCH', body: { brand: 'SHAHINX PRO', slogan: 'Trade demo USD with confidence', buyRate: 121.25, sellRate: 122.5, demoNotice: 'Demo platform — no real money moves.', minDeposit: 500 } });
  check('admin can save branding, rates and the global notice', settingsSave.status === 200 && settingsSave.data?.config?.brand === 'SHAHINX PRO', JSON.stringify(settingsSave.data).slice(0, 220));

  const publicAfter = await anon('/api/config');
  check('saved settings are applied to the public site config',
    publicAfter.data?.config?.brand === 'SHAHINX PRO' && publicAfter.data?.config?.buyRate === 121.25 && publicAfter.data?.config?.minDeposit === 500,
    JSON.stringify(publicAfter.data?.config).slice(0, 260));

  const visibility = await admin('/api/admin/settings', { method: 'PATCH', body: { visibility: { banner: false, favorites: true }, labels: { buy: 'Buy USD', sell: 'Sell USD' } } });
  check('admin can toggle dashboard sections and button labels', visibility.status === 200 && visibility.data?.config?.visibility?.banner === false, JSON.stringify(visibility.data?.config?.visibility));

  const dashSave = await admin('/api/admin/settings', {
    method: 'PATCH',
    body: {
      theme: { accent: '#FCD535', bg: '#0B0E11', card: '#181A20', line: '#2B3139' },
      header: { search: true, notifications: false, support: true, profile: true },
      quickActions: [
        { key: 'deposit', label: 'Deposit', icon: 'deposit', enabled: true },
        { key: 'buy', label: 'Buy USD', icon: 'buy', enabled: true },
        { key: 'sell', label: 'Sell USD', icon: 'sell', enabled: true },
        { key: 'transfer', label: 'Transfer', icon: 'transfer', enabled: true },
        { key: 'more', label: 'More', icon: 'more', enabled: true },
        { key: 'withdraw', label: 'Withdraw', icon: 'withdraw', enabled: false }
      ],
      marketTabs: [
        { key: 'favorites', label: 'Favorites', enabled: true },
        { key: 'hot', label: 'Hot', enabled: true },
        { key: 'gainers', label: 'Gainers', enabled: true },
        { key: 'losers', label: 'Losers', enabled: true },
        { key: 'volume', label: '24H Volume', enabled: true }
      ]
    }
  });
  check('admin can save theme colours, header items, quick actions and market tabs',
    dashSave.status === 200 && dashSave.data?.config?.theme?.accent === '#FCD535' && dashSave.data?.config?.header?.notifications === false,
    JSON.stringify(dashSave.data?.config?.theme || dashSave.data).slice(0, 240));

  const dashPublic = await anon('/api/config');
  const pubQuick = dashPublic.data?.config?.quickActions || [];
  const pubTabs = dashPublic.data?.config?.marketTabs || [];
  check('saved quick actions reach the public dashboard config',
    pubQuick.length === 6 && pubQuick[4].label === 'More' && pubQuick[5].enabled === false, JSON.stringify(pubQuick).slice(0, 240));
  check('saved market tabs reach the public dashboard config',
    pubTabs.length === 5 && pubTabs[4].label === '24H Volume', JSON.stringify(pubTabs).slice(0, 200));

  const depApprove = await admin(`/api/admin/deposits/${dep.id}/approve`, { method: 'POST', body: {} });
  check('admin approval of a deposit returns a reviewed row', depApprove.status === 200 && /Approved/.test(JSON.stringify(depApprove.data)), JSON.stringify(depApprove.data).slice(0, 240));

  const walletAfterDeposit = await alice('/api/wallet');
  check('approved deposit credits the demo BDT wallet', Number(walletAfterDeposit.data?.user?.bdt || 0) >= 20000, JSON.stringify(walletAfterDeposit.data?.user));
  check('wallet exposes assets and a transaction ledger', Array.isArray(walletAfterDeposit.data?.assets) && walletAfterDeposit.data.assets.length >= 2 && Array.isArray(walletAfterDeposit.data?.ledger), JSON.stringify(walletAfterDeposit.data).slice(0, 240));

  /* ------------------------------ order flow ------------------------------ */

  const orderRes = await alice('/api/orders', { method: 'POST', body: { agentId: agent.id, amount: 100, method: agent.methods[0], kind: 'buy' } });
  const order = orderRes.data?.order;
  check('demo order is created through the backend', [200, 201].includes(orderRes.status) && Boolean(order?.id), JSON.stringify(orderRes.data).slice(0, 240));
  check('order total is computed server-side from the agent rate', Math.abs((order?.total || 0) - 100 * agent.rate) < 0.02, JSON.stringify(order));
  check('order starts in a pending state with agent and method recorded',
    /Pending|Waiting/.test(order?.status || '') && order?.agentName && order?.method, JSON.stringify(order));

  const anonOrder = await anon(`/api/orders/${order.id}`);
  check('another visitor cannot read the order', [401, 403, 404].includes(anonOrder.status), String(anonOrder.status));

  const slip = await alice(`/api/orders/${order.id}/slip`, { method: 'POST', body: { fileId: slipId } });
  check('receipt is attached to the demo order', slip.status === 200 && slip.data?.order?.slipFileId === slipId, JSON.stringify(slip.data).slice(0, 200));

  const slipFile = await alice(`/api/files/${slipId}`);
  check('stored receipt is served back to its owner', slipFile.status === 200 && (slipFile.headers.get('content-type') || '').startsWith('image/'), String(slipFile.status));

  const otherFile = await bob(`/api/files/${slipId}`);
  check('receipts are not readable by another account', [401, 403, 404].includes(otherFile.status), String(otherFile.status));

  const traversal = await alice('/api/files/..%2F..%2Fdb.json');
  check('file storage rejects path traversal', traversal.status === 404 || traversal.status === 400, String(traversal.status));

  const paid = await alice(`/api/orders/${order.id}/paid`, { method: 'POST', body: {} });
  check('demo payment confirmation settles the order', paid.status === 200 && /Completed|review/.test(paid.data?.order?.status || ''), JSON.stringify(paid.data).slice(0, 200));
  check('settled buy credits the demo USD balance', Number(paid.data?.user?.usd || 0) >= 100, JSON.stringify(paid.data?.user));

  /* -------------------------------- withdraw ------------------------------ */

  const withdraw = await alice('/api/withdrawals', { method: 'POST', body: { amount: 1000, methodId, account: '01700000000' } });
  const wd = withdraw.data?.withdrawal;
  check('withdrawal request is created with a fee and net amount', [200, 201].includes(withdraw.status) && wd?.status === 'Pending' && typeof wd?.fee === 'number' && Math.abs((wd.fee + wd.net) - 1000) < 0.02, JSON.stringify(withdraw.data).slice(0, 240));

  const tooMuch = await alice('/api/withdrawals', { method: 'POST', body: { amount: 999999, methodId, account: '01700000000' } });
  check('withdrawal above the available balance is rejected', tooMuch.status === 400, JSON.stringify(tooMuch.data));

  const wdApprove = await admin(`/api/admin/withdrawals/${wd.id}/approve`, { method: 'POST', body: {} });
  check('admin can approve a withdrawal', wdApprove.status === 200, JSON.stringify(wdApprove.data).slice(0, 200));

  const walletAfterWd = await alice('/api/wallet');
  check('approved withdrawal debits the held BDT balance', Number(walletAfterWd.data?.user?.bdt || 0) < Number(walletAfterDeposit.data?.user?.bdt || 0) - 900, JSON.stringify(walletAfterWd.data?.user));

  /* -------------------------------- transfer ------------------------------ */

  const transfer = await alice('/api/transfers', { method: 'POST', body: { receiver: 'bob@demo.test', amount: 10, note: 'demo split' } });
  check('transfer to another demo account completes', [200, 201].includes(transfer.status) && /Completed/.test(JSON.stringify(transfer.data)), JSON.stringify(transfer.data).slice(0, 240));

  const bobWallet = await bob('/api/wallet');
  check('receiver balance is credited by the transfer', Number(bobWallet.data?.user?.usd || 0) >= 10, JSON.stringify(bobWallet.data?.user));

  const selfTransfer = await alice('/api/transfers', { method: 'POST', body: { receiver: 'alice@demo.test', amount: 1 } });
  check('transferring to yourself is rejected', selfTransfer.status === 400, JSON.stringify(selfTransfer.data));

  const unknownTransfer = await alice('/api/transfers', { method: 'POST', body: { receiver: 'nobody@demo.test', amount: 1 } });
  check('transfer to an unknown account is rejected', unknownTransfer.status === 404, JSON.stringify(unknownTransfer.data));

  const transferList = await alice('/api/transfers');
  check('transfer history is listed for the sender', transferList.status === 200 && transferList.data?.transfers?.length === 1, JSON.stringify(transferList.data).slice(0, 200));

  /* ----------------------------------- KYC -------------------------------- */

  const kycMissing = await bob('/api/kyc', { method: 'POST', body: { fullName: 'Bob Demo', docNumber: '1234567890' } });
  check('KYC without a document upload is rejected', kycMissing.status === 400, JSON.stringify(kycMissing.data));

  const bobDoc = await bob('/api/files', { method: 'POST', body: { name: 'nid.png', mime: 'image/png', purpose: 'kyc', data: `data:image/png;base64,${PNG}` } });
  const bobDocId = bobDoc.data?.file?.id;
  const kyc = await bob('/api/kyc', { method: 'POST', body: { fullName: 'Bob Demo', docType: 'National ID', docNumber: '1234567890', fileId: bobDocId } });
  check('KYC submission with a document goes to pending review', [200, 201].includes(kyc.status) && kyc.data?.kyc?.status === 'Pending' && kyc.data?.user?.kycStatus === 'Pending', JSON.stringify(kyc.data).slice(0, 240));

  const kycList = await admin('/api/admin/collection/kyc');
  const kycRow = (kycList.data?.rows || []).find((r) => r.userId === bobId);
  check('admin sees the pending KYC submission', kycList.status === 200 && Boolean(kycRow), JSON.stringify(kycList.data).slice(0, 200));

  const kycApprove = await admin(`/api/admin/kyc/${kycRow.id}/approve`, { method: 'POST', body: {} });
  check('admin can approve KYC', kycApprove.status === 200, JSON.stringify(kycApprove.data).slice(0, 200));

  const bobMe = await bob('/api/auth/me');
  check('approved KYC is reflected on the user profile', bobMe.data?.user?.kycStatus === 'Approved', JSON.stringify(bobMe.data?.user));

  /* ------------------------------ admin CRUD ------------------------------ */

  const newAgent = await admin('/api/admin/collection/agents', { method: 'POST', body: { name: 'Admin Made Agent', rate: 119.9, available: 400, min: 5, max: 100, side: 'both', methods: [methodId], trades: 12, success: 99 } });
  const madeAgent = newAgent.data?.row;
  check('admin can create a demo agent', [200, 201].includes(newAgent.status) && Boolean(madeAgent?.id), JSON.stringify(newAgent.data).slice(0, 200));

  const patched = await admin(`/api/admin/collection/agents/${madeAgent.id}`, { method: 'PATCH', body: { rate: 118.5, enabled: false } });
  check('admin can edit and disable a demo agent', patched.status === 200 && patched.data?.row?.rate === 118.5 && patched.data?.row?.enabled === false, JSON.stringify(patched.data).slice(0, 200));

  const publicAgents = await anon('/api/agents');
  check('disabled demo agent disappears from the public P2P list', !publicAgents.data.agents.some((a) => a.id === madeAgent.id), JSON.stringify(publicAgents.data.agents.map((a) => a.id)));

  const deleted = await admin(`/api/admin/collection/agents/${madeAgent.id}`, { method: 'DELETE' });
  check('admin can delete a demo agent', deleted.status === 200, String(deleted.status));

  const methodAdd = await admin('/api/admin/collection/methods', { method: 'POST', body: { name: 'Sample Bank' } });
  const methodRow = methodAdd.data?.row;
  check('admin can add a payment method', [200, 201].includes(methodAdd.status) && methodRow?.name === 'Sample Bank', JSON.stringify(methodAdd.data).slice(0, 200));

  const methodDel = await admin(`/api/admin/collection/methods/${methodRow.id}`, { method: 'DELETE' });
  check('admin can delete a payment method', methodDel.status === 200, String(methodDel.status));

  const bannerAdd = await admin('/api/admin/collection/banners', { method: 'POST', body: { title: 'Zero fee week', subtitle: 'Demo promo only', tone: 'gold' } });
  check('admin can publish a dashboard banner', [200, 201].includes(bannerAdd.status) && bannerAdd.data?.row?.title === 'Zero fee week', JSON.stringify(bannerAdd.data).slice(0, 200));

  const bannerPublic = await anon('/api/config');
  check('published banner appears on the public dashboard config', (bannerPublic.data?.config?.banners || []).some((b) => b.title === 'Zero fee week'), JSON.stringify(bannerPublic.data?.config?.banners).slice(0, 240));

  const notifAdd = await admin('/api/admin/collection/notifications', { method: 'POST', body: { title: 'Demo maintenance', body: 'Ledger only' } });
  check('admin can publish a notification', [200, 201].includes(notifAdd.status), JSON.stringify(notifAdd.data).slice(0, 160));

  const users = await admin('/api/admin/collection/users');
  const aliceRow = (users.data?.rows || []).find((u) => u.email === 'alice@demo.test');
  check('admin sees registered users with KYC state', users.status === 200 && Boolean(aliceRow) && 'kycStatus' in aliceRow, JSON.stringify(users.data?.rows?.map((u) => u.email)));

  const blocked = await admin(`/api/admin/collection/users/${aliceRow.id}`, { method: 'PATCH', body: { blocked: true } });
  check('admin can block a demo account', blocked.status === 200 && blocked.data?.row?.blocked === true, JSON.stringify(blocked.data).slice(0, 160));
  const blockedOrder = await alice('/api/orders', { method: 'POST', body: { agentId: agent.id, amount: 100, method: agent.methods[0], kind: 'buy' } });
  check('blocked account cannot trade', [401, 403].includes(blockedOrder.status), `${blockedOrder.status} ${JSON.stringify(blockedOrder.data)}`);
  const blockedLogin = await anon('/api/auth/login', { method: 'POST', body: { email: 'alice@demo.test', password: 'secret123' } });
  check('blocked account cannot sign in again', [401, 403].includes(blockedLogin.status), `${blockedLogin.status} ${JSON.stringify(blockedLogin.data)}`);
  await admin(`/api/admin/collection/users/${aliceRow.id}`, { method: 'PATCH', body: { blocked: false } });
  const aliceBack = await client()('/api/auth/login', { method: 'POST', body: { email: 'alice@demo.test', password: 'secret123' } });
  check('unblocked account can sign in again', aliceBack.status === 200, JSON.stringify(aliceBack.data).slice(0, 160));
  alice.jar = aliceBack.jar;

  const bonus1 = await admin(`/api/admin/users/${aliceRow.id}/bonus`, { method: 'POST', body: { amount: 25, idemKey: 'bonus-demo-1', note: 'Welcome demo bonus' } });
  const bonus2 = await admin(`/api/admin/users/${aliceRow.id}/bonus`, { method: 'POST', body: { amount: 25, idemKey: 'bonus-demo-1', note: 'Welcome demo bonus' } });
  check('admin can credit a demo bonus', bonus1.status === 200, JSON.stringify(bonus1.data).slice(0, 200));
  check('the same bonus is never credited twice (idempotent ledger)', bonus2.status === 200 && bonus2.data?.duplicated === true, JSON.stringify(bonus2.data).slice(0, 200));

  const ordersAdmin = await admin('/api/admin/collection/orders');
  check('admin sees all demo orders', ordersAdmin.status === 200 && ordersAdmin.data?.rows?.length === 1, JSON.stringify(ordersAdmin.data?.rows?.length));

  const secondOrder = await alice('/api/orders', { method: 'POST', body: { agentId: agent.id, amount: 50, method: agent.methods[0], kind: 'buy' } });
  const order2 = secondOrder.data?.order;
  check('a second pending order can be opened for manual review', [200, 201].includes(secondOrder.status) && /Pending|Waiting/.test(order2?.status || ''), JSON.stringify(secondOrder.data).slice(0, 200));

  const orderComplete = await admin(`/api/admin/orders/${order2.id}/complete`, { method: 'POST', body: {} });
  check('admin can complete a pending order manually', orderComplete.status === 200 && /Completed/.test(orderComplete.data?.order?.status || ''), JSON.stringify(orderComplete.data).slice(0, 200));
  const orderReplay = await admin(`/api/admin/orders/${order2.id}/complete`, { method: 'POST', body: {} });
  check('completing the same order twice is rejected', orderReplay.status === 400, `${orderReplay.status} ${JSON.stringify(orderReplay.data)}`);

  const ledger = await admin('/api/admin/collection/ledger');
  check('transaction ledger records every balance movement', ledger.status === 200 && (ledger.data?.rows || []).length >= 5, JSON.stringify(ledger.data?.rows?.length));

  const audit = await admin('/api/admin/collection/audit');
  check('audit log records admin actions', audit.status === 200 && (audit.data?.rows || []).some((r) => String(r.action).startsWith('admin')), JSON.stringify(audit.data?.rows?.length));

  const ticket = await alice('/api/support', { method: 'POST', body: { subject: 'Demo question', message: 'How does the demo ledger work?' } });
  check('user can open a support ticket', [200, 201].includes(ticket.status) && ticket.data?.ticket?.status === 'Open', JSON.stringify(ticket.data).slice(0, 200));

  const ticketReply = await admin(`/api/admin/collection/tickets/${ticket.data.ticket.id}`, { method: 'PATCH', body: { status: 'Answered', reply: 'This is a demo ledger only.' } });
  check('admin can answer a support ticket', ticketReply.status === 200 && ticketReply.data?.row?.status === 'Answered', JSON.stringify(ticketReply.data).slice(0, 200));

  const userPw = await alice('/api/account/password', { method: 'POST', body: { current: 'secret123', next: 'secret456' } });
  check('user can change their password', userPw.status === 200, JSON.stringify(userPw.data));
  const relogin = await client()('/api/auth/login', { method: 'POST', body: { email: 'alice@demo.test', password: 'secret456' } });
  check('new user password works', relogin.status === 200, JSON.stringify(relogin.data).slice(0, 160));

  const badLogin = await anon('/api/auth/login', { method: 'POST', body: { email: 'alice@demo.test', password: 'wrongpass' } });
  check('wrong password is rejected', badLogin.status === 401, String(badLogin.status));

  const adminPw = await admin('/api/admin/password', { method: 'POST', body: { current: 'Admin@6126', next: 'Admin@6127' } });
  check('admin password can be changed', adminPw.status === 200, JSON.stringify(adminPw.data));
  const adminRelogin = await client()('/api/auth/login', { method: 'POST', body: { email: 'admin@test.demo', password: 'Admin@6127' } });
  check('new admin password works', adminRelogin.status === 200 && adminRelogin.data?.user?.role === 'admin', JSON.stringify(adminRelogin.data).slice(0, 160));

  /* --------------------------------- PWA ---------------------------------- */

  const shell = await fetch(`${base}/`);
  const html = shell.status === 200 ? await shell.text() : '';
  check('app shell is served with the module bootstrap', html.includes('/js/app.js') && html.includes('manifest.webmanifest'), html.slice(0, 160));

  const manifestRes = await fetch(`${base}/manifest.webmanifest`);
  const manifest = manifestRes.status === 200 ? await manifestRes.json() : null;
  check('PWA manifest is valid and installable (standalone, icons, start_url)',
    Boolean(manifest) && manifest.display === 'standalone' && manifest.start_url && (manifest.icons || []).length >= 2 && manifest.icons.some((i) => i.sizes === '512x512'),
    JSON.stringify(manifest).slice(0, 260));

  const swRes = await fetch(`${base}/sw.js`);
  const swText = swRes.status === 200 ? await swRes.text() : '';
  check('service worker is served with an install handler', /addEventListener\('install'/.test(swText) && /fetch/.test(swText), swText.slice(0, 120));

  const icon = await fetch(`${base}/icons/icon-512.png`);
  check('512px PNG app icon is served', icon.status === 200 && (icon.headers.get('content-type') || '').includes('png'), String(icon.status));

  const css = await fetch(`${base}/styles.css`);
  const cssText = css.status === 200 ? await css.text() : '';
  check('design system CSS is served (dark theme + gold accent)', cssText.includes('--accent') && cssText.includes('--bg') && cssText.includes('--card'), cssText.slice(0, 100));

  const logout = await alice('/api/auth/logout', { method: 'POST', body: {} });
  const afterLogout = await alice('/api/auth/me');
  check('logout clears the session', logout.status === 200 && afterLogout.data?.user === null, JSON.stringify(afterLogout.data));
} catch (err) {
  check('unexpected error during demo flow', false, err.stack || String(err));
} finally {
  child.kill('SIGTERM');
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('Failed checks:');
  for (const f of failed) console.log(' -', f.name);
  process.exitCode = 1;
}
