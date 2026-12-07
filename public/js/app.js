// ShahinX Exchange — bootstrap: routes, PWA hooks, shell.
import { state, api, refreshConfig, mountShell, startRouter, route, toast, syncHeader } from './core.js';
import * as pages from './pages.js';
import * as admin from './admin.js';

/* -------------------------------- routes --------------------------------- */

route('home', pages.home);
route('markets', pages.marketsPage);
route('orders', pages.ordersPage);
route('p2p', pages.p2pPage);
route('trade', pages.tradePage, 'none');
route('order', pages.orderPage, 'none');
route('deposit', pages.depositPage, 'none');
route('withdraw', pages.withdrawPage, 'none');
route('transfer', pages.transferPage, 'none');
route('wallet', pages.walletPage);
route('profile', pages.profilePage);
route('kyc', pages.kycPage, 'none');
route('security', pages.securityPage, 'none');
route('support', pages.supportPage, 'none');
route('notifications', pages.notificationsPage, 'none');
route('search', pages.searchPage, 'none');
route('auth', pages.authPage, 'none');
route('admin', admin.adminPage, 'none');
route('404', pages.notFound, 'none');

/* --------------------------------- boot ---------------------------------- */

/* Path links like /admin6126 or /p2p must land on the matching hash route,
   because the app itself routes on the hash. */
function normalizePath() {
  const raw = location.pathname.replace(/^\/+|\/+$/g, '');
  if (!raw || location.hash) return;
  const first = raw.split('/')[0].toLowerCase();
  const key = first === 'admin6126' || first === 'admin' ? 'admin' : first;
  if (!state.routes[key]) return;
  history.replaceState(null, '', `/#/${key}`);
}

async function boot() {
  try {
    await refreshConfig();
  } catch (err) {
    console.error('config failed', err);
    toast('Could not reach the server. Retrying…', 'err');
    setTimeout(boot, 2500);
    return;
  }
  mountShell();
  normalizePath();
  startRouter();
  if (state.config && state.config.maintenance) {
    toast('Maintenance mode is active — demo data may change.', 'err');
  }
  registerPWA();
  wireInstall();
}

function registerPWA() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('SW registration failed', err));
  });
}

function wireInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.installPrompt = e;
    document.dispatchEvent(new CustomEvent('install:available'));
  });
  window.addEventListener('appinstalled', () => {
    state.installPrompt = null;
    document.dispatchEvent(new CustomEvent('install:done'));
  });
}

/* Install button helper used by profile page. */
export async function promptInstall() {
  if (!state.installPrompt) {
    toast('Use your browser menu → “Add to Home screen”.', '');
    return false;
  }
  state.installPrompt.prompt();
  const choice = await state.installPrompt.userChoice;
  state.installPrompt = null;
  if (choice && choice.outcome === 'accepted') {
    toast('Installing ShahinX…', 'ok');
    return true;
  }
  toast('Install dismissed', '');
  return false;
}

boot();
