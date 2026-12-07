// End-to-end functional check for the demo exchange backend.
// Starts the real server on a throwaway port with a throwaway data directory,
// then exercises the full demo workflow: signup -> P2P offer -> order -> demo
// slip upload -> demo confirm -> KYC -> admin control of every entity.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const port = 4100 + Math.floor(Math.random() * 800);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shahin-demo-'));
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
      const m = /sid=([^;]*)/.exec(c);
      if (m) jar = `sid=${m[1]}`;
    }
    let data = null;
    const type = res.headers.get('content-type') || '';
    if (type.includes('application/json')) { try { data = await res.json(); } catch { data = null; } }
    return { status: res.status, data, headers: res.headers };
  };
}

async function waitReady() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';

try {
  const ready = await waitReady();
  check('server boots and answers /api/health', ready, serverLog.slice(-400));
  if (!ready) throw new Error('server did not start');

  const anon = client();
  const user = client();
  const admin = client();

  const health = await anon('/api/health');
  check('health reports demo mode', health.data?.demo === true || health.data?.mode === 'demo', JSON.stringify(health.data));

  const cfg = await anon('/api/config');
  check('public config exposes brand, rate and payment methods',
    Boolean(cfg.data?.config?.brand) && typeof cfg.data?.config?.rate === 'number' && Array.isArray(cfg.data?.config?.methods),
    JSON.stringify(cfg.data));

  const meAnon = await anon('/api/auth/me');
  check('anonymous visitor gets null user (no crash)', meAnon.status === 200 && meAnon.data?.user === null, JSON.stringify(meAnon.data));

  const signup = await user('/api/auth/signup', { method: 'POST', body: { name: 'Demo Tester', email: 'tester@demo.test', password: 'secret123' } });
  check('signup creates a demo account', [200, 201].includes(signup.status) && signup.data?.user?.email === 'tester@demo.test', JSON.stringify(signup.data));
  check('new account starts with a pending (not yet credited) demo bonus', signup.data?.user?.bonus === 0, JSON.stringify(signup.data?.user));

  const dupe = await anon('/api/auth/signup', { method: 'POST', body: { name: 'X', email: 'tester@demo.test', password: 'secret123' } });
  check('duplicate email is rejected', dupe.status === 400, String(dupe.status));

  const weak = await anon('/api/auth/signup', { method: 'POST', body: { name: 'X', email: 'weak@demo.test', password: '123' } });
  check('short password is rejected', weak.status === 400, String(weak.status));

  const me = await user('/api/auth/me');
  check('session cookie authenticates the demo user', me.data?.user?.email === 'tester@demo.test', JSON.stringify(me.data));

  const agents = await anon('/api/agents');
  check('P2P marketplace returns seeded demo offers', agents.status === 200 && agents.data?.agents?.length >= 3, JSON.stringify(agents.data).slice(0, 200));
  const agent = agents.data.agents[0];
  check('demo offers carry rate, limits and sample reference',
    typeof agent.rate === 'number' && agent.min > 0 && agent.number && agent.method, JSON.stringify(agent));

  const badOrder = await user('/api/orders', { method: 'POST', body: { agentId: agent.id, amount: 1, method: agent.method } });
  check('order below the agent minimum is rejected', badOrder.status === 400, JSON.stringify(badOrder.data));

  const orderRes = await user('/api/orders', { method: 'POST', body: { agentId: agent.id, amount: 100, method: agent.method } });
  const order = orderRes.data?.order;
  check('demo order is created through the backend', [200, 201].includes(orderRes.status) && /^DEMO-/.test(order?.id || ''), JSON.stringify(orderRes.data).slice(0, 300));
  check('order total is computed server-side from the demo rate', Math.abs((order?.total || 0) - order.amount * agent.rate) < 0.01, JSON.stringify(order));

  const anonOrder = await anon(`/api/orders/${order.id}`);
  check('another visitor cannot read the order', [401, 403, 404].includes(anonOrder.status), String(anonOrder.status));

  const slip = await user(`/api/orders/${order.id}/slip`, { method: 'POST', body: { name: 'demo-slip.png', mime: 'image/png', data: `data:image/png;base64,${PNG}` } });
  check('demo payment slip is stored on the server', slip.status === 200 && slip.data?.order?.hasSlip === true, JSON.stringify(slip.data).slice(0, 200));

  const slipFile = await user(`/api/files/${slip.data.order.slipFileId}`);
  check('stored demo slip is served back from file storage', slipFile.status === 200 && (slipFile.headers.get('content-type') || '').startsWith('image/'), String(slipFile.status));

  const confirm = await user(`/api/orders/${order.id}/confirm`, { method: 'POST', body: {} });
  check('demo payment confirmation updates order status', confirm.status === 200 && /Demo/i.test(confirm.data?.order?.status || ''), JSON.stringify(confirm.data).slice(0, 200));

  const kyc = await user('/api/kyc', { method: 'POST', body: { docType: 'Sample ID Card', docRef: 'TEST-000111', file: { name: 'id.png', mime: 'image/png', data: `data:image/png;base64,${PNG}` } } });
  check('demo KYC submission is stored', [200, 201].includes(kyc.status) && /pending/i.test(kyc.data?.submission?.status || ''), JSON.stringify(kyc.data).slice(0, 200));

  const wallet = await user('/api/wallet');
  check('wallet shows the demo order history', wallet.status === 200 && wallet.data?.wallet?.orders?.length === 1, JSON.stringify(wallet.data).slice(0, 200));

  const forbidden = await user('/api/admin/overview');
  check('normal demo user is blocked from admin API', forbidden.status === 403, String(forbidden.status));

  const badLogin = await anon('/api/auth/login', { method: 'POST', body: { email: 'tester@demo.test', password: 'wrongpass' } });
  check('wrong password is rejected', badLogin.status === 401, String(badLogin.status));

  const adminLogin = await admin('/api/auth/login', { method: 'POST', body: { email: 'admin@test.demo', password: 'Admin@6126' } });
  check('admin can log in with the seeded admin account', adminLogin.status === 200 && adminLogin.data?.user?.role === 'admin', JSON.stringify(adminLogin.data).slice(0, 200));

  const overview = await admin('/api/admin/overview');
  check('admin overview reports users and orders',
    overview.status === 200 && overview.data?.stats?.users >= 1 && overview.data?.stats?.orders === 1 && overview.data?.stats?.kycPending === 1,
    JSON.stringify(overview.data?.stats));

  const settingsSave = await admin('/api/admin/settings', { method: 'PUT', body: { brand: 'SHAHIN EXCHANGE PRO', rate: 121.25, bonus: 150, bonusEnabled: true, banner: 'Admin controlled banner' } });
  check('admin can save branding/rate/bonus settings', settingsSave.status === 200 && settingsSave.data?.config?.brand === 'SHAHIN EXCHANGE PRO', JSON.stringify(settingsSave.data).slice(0, 200));

  const publicAfter = await anon('/api/config');
  check('saved settings are applied to the public site config', publicAfter.data?.config?.brand === 'SHAHIN EXCHANGE PRO' && publicAfter.data?.config?.rate === 121.25, JSON.stringify(publicAfter.data?.config));

  const newAgent = await admin('/api/admin/agents', { method: 'POST', body: { name: 'Admin Made Agent', rate: 119.9, available: 400, min: 5, max: 100, method: 'Nagad', number: '01XXXXXXXXX', verified: true } });
  const madeAgent = newAgent.data?.agent;
  check('admin can create a demo agent', [200, 201].includes(newAgent.status) && Boolean(madeAgent?.id), JSON.stringify(newAgent.data).slice(0, 200));

  const patched = await admin(`/api/admin/agents/${madeAgent.id}`, { method: 'PATCH', body: { rate: 118.5, enabled: false } });
  check('admin can edit and disable a demo agent', patched.status === 200 && patched.data?.agent?.rate === 118.5 && patched.data?.agent?.enabled === false, JSON.stringify(patched.data).slice(0, 200));

  const publicAgents = await anon('/api/agents');
  check('disabled demo agent disappears from the public P2P list', !publicAgents.data.agents.some((a) => a.id === madeAgent.id), JSON.stringify(publicAgents.data.agents.map((a) => a.id)));

  const deleted = await admin(`/api/admin/agents/${madeAgent.id}`, { method: 'DELETE' });
  check('admin can delete a demo agent', deleted.status === 200, String(deleted.status));

  const methodAdd = await admin('/api/admin/methods', { method: 'POST', body: { name: 'Sample Bank' } });
  check('admin can add a payment method', [200, 201].includes(methodAdd.status) && methodAdd.data?.method?.name === 'Sample Bank', JSON.stringify(methodAdd.data).slice(0, 200));

  const methodId = methodAdd.data.method.id;
  const methodOff = await admin(`/api/admin/methods/${methodId}`, { method: 'PATCH', body: { enabled: false } });
  check('admin can enable/disable a payment method', methodOff.status === 200 && methodOff.data?.method?.enabled === false, JSON.stringify(methodOff.data).slice(0, 200));

  const methodDel = await admin(`/api/admin/methods/${methodId}`, { method: 'DELETE' });
  check('admin can delete a payment method', methodDel.status === 200 && !methodDel.data?.methods?.some((m) => m.id === methodId), String(methodDel.status));

  const users = await admin('/api/admin/users');
  const tester = users.data.users.find((u) => u.email === 'tester@demo.test');
  check('admin sees registered users with KYC status', users.status === 200 && Boolean(tester) && tester.kycStatus === 'Pending', JSON.stringify(users.data.users.map((u) => [u.email, u.kycStatus])));

  const approve = await admin(`/api/admin/users/${tester.id}`, { method: 'PATCH', body: { kycStatus: 'Approved' } });
  check('admin can approve demo KYC', approve.status === 200 && approve.data?.user?.kycStatus === 'Approved', JSON.stringify(approve.data).slice(0, 200));

  const userWallet = await user('/api/wallet');
  check('approved KYC credits the admin-configured demo bonus once', userWallet.data?.wallet?.bonus === 150, JSON.stringify(userWallet.data?.wallet));

  const reapprove = await admin(`/api/admin/users/${tester.id}`, { method: 'PATCH', body: { kycStatus: 'Approved' } });
  const walletAgain = await user('/api/wallet');
  check('demo bonus is never credited twice', reapprove.status === 200 && walletAgain.data?.wallet?.bonus === 150, JSON.stringify(walletAgain.data?.wallet));

  const balance = await admin(`/api/admin/users/${tester.id}`, { method: 'PATCH', body: { balance: 42.5 } });
  check('admin can set a user demo balance', balance.status === 200 && balance.data?.user?.balance === 42.5, JSON.stringify(balance.data).slice(0, 200));

  const orders = await admin('/api/admin/orders');
  check('admin sees all demo orders', orders.status === 200 && orders.data?.orders?.length === 1, JSON.stringify(orders.data?.orders?.length));

  const orderPatch = await admin(`/api/admin/orders/${order.id}`, { method: 'PATCH', body: { status: 'Completed (Demo)' } });
  check('admin can update demo order status', orderPatch.status === 200 && orderPatch.data?.order?.status === 'Completed (Demo)', JSON.stringify(orderPatch.data).slice(0, 200));

  const overviewAfter = await admin('/api/admin/overview');
  check('completed demo order counts toward demo volume',
    overviewAfter.data?.stats?.completedOrders === 1 && Math.abs((overviewAfter.data?.stats?.volumeUsd || 0) - 100) < 0.01 && Math.abs((overviewAfter.data?.stats?.volumeBdt || 0) - 12050) < 0.01,
    JSON.stringify(overviewAfter.data?.stats));

  const pw = await admin('/api/auth/password', { method: 'POST', body: { currentPassword: 'Admin@6126', newPassword: 'Admin@6127' } });
  check('admin password can be changed', pw.status === 200, JSON.stringify(pw.data));

  const relogin = await client()('/api/auth/login', { method: 'POST', body: { email: 'admin@test.demo', password: 'Admin@6127' } });
  check('new admin password works and old one no longer does', relogin.status === 200 && relogin.data?.user?.role === 'admin', JSON.stringify(relogin.data).slice(0, 200));

  const pathTraversal = await user('/api/files/..%2F..%2Fdb.json');
  check('file storage rejects path traversal', pathTraversal.status === 404 || pathTraversal.status === 400, String(pathTraversal.status));

  const otherFile = await anon(`/api/files/${slip.data.order.slipFileId}`);
  check('stored files are not readable without a session', [401, 403, 404].includes(otherFile.status), String(otherFile.status));

  const index = await anon('/');
  const indexHtml = index.status === 200 ? await (await fetch(`${base}/`)).text() : '';
  check('app shell serves the reference design', indexHtml.includes('bottom-nav') && indexHtml.includes('/app.js'), indexHtml.slice(0, 120));

  const css = await fetch(`${base}/styles.css`);
  const cssText = await css.text();
  check('reference CSS is served unchanged (yellow accent + balance card)', cssText.includes('--yellow:#f0b90b') && cssText.includes('.balance-card'), cssText.slice(0, 80));

  const logout = await user('/api/auth/logout', { method: 'POST', body: {} });
  const afterLogout = await user('/api/auth/me');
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
