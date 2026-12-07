# ShahinX Exchange — Demo USD Exchange & P2P Marketplace

> ⚠️ **Global demo notice (shown on every page):** this is an experimental platform. No real money is charged, paid out or transferred. All balances, agents, rates, orders and KYC documents are demo data on the platform's own ledger.

A mobile-first, dark + gold USD exchange platform: dashboard, P2P marketplace, buy/sell order flow, deposit, withdrawal, transfer, wallet, profile/KYC and a full admin control center — all driven by the platform's own backend, database, authentication and file storage.

## Stack

| Layer | Detail |
|---|---|
| Server | Node.js (stdlib only — no third-party runtime packages), `server/index.js` |
| Database | Document store `data/db.json` with atomic writes, `server/store.js` |
| Auth | scrypt password hashing, HttpOnly + SameSite=Lax session cookie (7 days), role-based access (`user` / `admin`) |
| Storage | `data/uploads/` for KYC documents and demo payment receipts; only owner or admin can read, path traversal blocked |
| Frontend | Vanilla ES modules in `public/js/` (hash router), `public/styles.css` + `public/admin.css` |
| PWA | `public/manifest.webmanifest`, `public/sw.js`, generated icons in `public/icons/` |

## Pages

Home dashboard · Markets · P2P marketplace (Buy / Sell tabs) · Buy/Sell order + order details · Deposit · Withdraw · Transfer · Wallet · Profile · KYC · Security · Support · Notifications · Search · Signup/Login · Admin control center.

### Home dashboard

Compact header (logo + name, search, notifications, support, profile), total USD balance with hide/show and 24H change, quick actions (Deposit, Withdraw, Buy USD, Sell USD, Transfer, More), promotional slider, market tabs (Favorites / Hot / Gainers / Losers / 24H Volume) with asset logo, name, price, change and mini chart, P2P snapshot, wallet snapshot, recent activity, fixed bottom navigation.

### P2P marketplace

Separate Buy USD / Sell USD tabs, payment-method filter (bKash, Nagad, Rocket, Bank Transfer — logos admin-managed), agent cards with profile image, verification badge, payment logo, rate, available USD, min/max limit, transaction count and success rate. Choosing an agent opens the order flow: amount input with automatic BDT calculation, server-computed totals, order ID, status timeline, receipt upload and history.

### Deposit / Withdraw / Transfer

- **Deposit** — amount, method, admin-defined payment instructions and account number, reference, receipt upload, Pending/Approved/Rejected, history.
- **Withdraw** — available balance, amount, method, account details, fee and net amount, confirmation, Pending/Approved/Rejected, history.
- **Transfer** — receiver email or user ID, USD amount, confirmation, transaction ID, status and history.

All of these post to the demo ledger inside a single database transaction with idempotency keys, so a repeated submit cannot apply twice.

### Wallet & profile

Total / available / frozen balance, asset list, full transaction history, deposit/withdraw/transfer shortcuts, profile details (email, user ID), account security (password change, session handling), KYC submission with document upload, KYC status and rejection reason.

## Admin control center

`/#/admin` (also reachable at `/admin6126`). Sign in with an admin account.

Sections: Dashboard overview · General settings · Website branding · Logo management · Dashboard management · Navigation · Security settings · Agent management · Payment methods · Payment logo upload · Payment accounts · Buy/Sell rates · Agent stock · Market management · Deposit management · Withdrawal management · Transfer management · Order management · KYC management · User management · Bonus management · Banner management · Notifications · Support inbox · Reports & audit.

Every section supports create, edit, delete and enable/disable. Branding (site name, logo, favicon, accent colour, slogan, banners, payment names/logos, agent names/images) is fully admin-editable without touching code, and changes appear on the public pages immediately.

## Run

```bash
npm start          # http://localhost:3000
npm run check      # 89 end-to-end functional checks
npm run icons      # regenerate PWA icons
```

Docker: `docker build -t shahinx-demo . && docker run -p 3000:3000 shahinx-demo`

### Environment variables

| Name | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `DATA_DIR` | `./data` | Database and upload directory |
| `ADMIN_EMAIL` | `admin@shahinx.demo` | Admin account created on first boot |
| `ADMIN_PASSWORD` | `Admin@6126` | Password for that first-boot admin |

> The admin account is persisted on first boot; later `ADMIN_*` changes do not overwrite it. Change the password in Admin → Security settings.

### Demo admin login

```
URL:      /#/admin   (or /admin6126)
Email:    admin@shahinx.demo
Password: Admin@6126
```

## API

```
GET    /api/health | /api/config | /api/agents | /api/markets | /api/banners
POST   /api/auth/signup | /api/auth/login | /api/auth/logout | /api/auth/password
GET    /api/auth/me | /api/wallet | /api/transactions | /api/orders | /api/orders/:id
POST   /api/orders | /api/orders/:id/confirm | /api/orders/:id/slip
GET    /api/deposits | /api/withdrawals | /api/transfers | /api/kyc | /api/notifications
POST   /api/deposits | /api/withdrawals | /api/transfers | /api/kyc | /api/support
GET    /api/files/:id
GET    /api/admin/overview | /api/admin/collection/:name | /api/admin/settings | /api/admin/audit
POST   /api/admin/collection/:name | /api/admin/orders/:id/:action | /api/admin/deposits/:id/:action
PATCH  /api/admin/collection/:name/:id | /api/admin/settings
DELETE /api/admin/collection/:name/:id
POST   /api/admin/kyc/:id/:action | /api/admin/withdrawals/:id/:action
```

## Limitations

- **Demo only** — no real payment, bank/MFS integration or money movement. Never upload real NID, passport, selfie or payment receipts.
- **Data persistence** — the current hosting plan has no persistent disk, so data lives on the container filesystem and can reset on redeploy/restart. For durable data, upgrade to Starter/Pro and attach a persistent disk.
- `data/` is git-ignored, so a fresh clone starts with a clean database plus seed demo data.
