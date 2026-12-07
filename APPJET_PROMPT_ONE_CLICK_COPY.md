# APPJET AI PROMPT — IMPORT EXISTING SHAHIN USD EXCHANGE DEMO
You are given a working frontend prototype ZIP. Treat its UI, layout, route names, text, page hierarchy, colors, spacing, and user flows as the reference. Do not redesign, simplify, rename, or omit screens. Preserve the current UI and improve only where required for responsive behavior and accessibility.

Convert the prototype into a full-stack DEMO-ONLY application using AppJet AI's native database, authentication, private file storage, and server-side functions. Replace localStorage demo persistence with secure backend persistence while keeping the same visual design.

Important boundaries:
- This is a clearly labeled simulation, not Binance and not a real financial service.
- Keep original SHAHIN branding; do not use Binance trademarks/logo or make users believe this is Binance.
- No real USD, BDT, bKash, Nagad, Rocket, bank, card, crypto, or external payment integrations.
- Every agent, rate, payment reference, balance, payment slip, KYC document, and order is fictional demo data.
- Payment references must be masked/sample values like 01XXXXXXXXX and visibly say NOT FOR PAYMENT.
- KYC upload must use fictional test documents only. Do not solicit real NID/passport/selfies.
- Persistent DEMO ONLY banner on every financial flow.
- Demo balances are not redeemable, transferable outside the app, withdrawable, or real assets.

Required backend:
1. Authentication: signup/login/logout/password reset, secure password hashing, role-based authorization.
2. Profiles and demo KYC submissions with private file storage and admin review.
3. Configurable signup bonus (default $100 demo), enabled/disabled by Admin; credited exactly once only after admin approval.
4. Admin-managed demo agents: name, avatar, verified-demo flag, method, sample payment reference, fictional rate, available demo USD, min/max limits, trades count, completion rate, enabled status.
5. Admin-managed payment methods: Nagad, Rocket, Bank Transfer, editable labels/icons. Logos uploaded to private/controlled storage. Never connect to real payment providers.
6. P2P demo order flow: amount, calculated illustrative BDT total, selected method, unique order number, mock receipt preview with DEMO watermark, status timeline.
7. Admin panel at /admin6126 (route is not authentication); secure server-side admin role check. Do not hardcode admin credentials in frontend or source. Provision admin through secure AppJet environment/bootstrap and require password change/MFA where available.
8. Wallet with immutable ledger; no user-editable balances. Server-side atomic updates, idempotency keys, audit logs.
9. Reports, notifications, branding controls, and settings.
10. Enforce access policies so users cannot access other users' KYC files or change balances/roles.

Keep all UI labels and page structures from the ZIP. Before finalizing, test signup, login, KYC submit, admin approval, one-time bonus, agent creation/edit, payment method changes, P2P order creation, mock receipt, order status update, wallet and mobile layout. Report incomplete features honestly.
