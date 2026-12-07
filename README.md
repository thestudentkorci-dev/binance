# SHAHIN USD EXCHANGE — Demo Only

> ⚠️ **সম্পূর্ণ ডেমো।** এখানে কোনো বাস্তব USD কেনা-বেচা, পেমেন্ট, ব্যাংক/মোবাইল ব্যাংকিং সংযোগ বা টাকা স্থানান্তর নেই। সব ব্যালেন্স, এজেন্ট, রেট, অর্ডার ও KYC ডকুমেন্ট নমুনা (sample) ডেটা।

আপনার দেওয়া `SHAHIN_USD_EXCHANGE_DEMO_ALL_IN_ONE.html` ফাইলটি **ডিজাইন রেফারেন্স** হিসেবে ব্যবহার করা হয়েছে। এর CSS এবং প্রতিটি পেজের layout/মার্কআপ হুবহু রাখা হয়েছে; শুধু ডেটার উৎস এখন AppJet-এর নিজস্ব ব্যাকএন্ড।

## যা যোগ করা হয়েছে (AppJet Backend)

| স্তর | বিবরণ |
|---|---|
| Database | নিজস্ব ডকুমেন্ট স্টোর `data/db.json` (atomic write), স্কিমা: settings, methods, agents, users, sessions, orders, kyc, files, audit |
| Authentication | নিজস্ব scrypt পাসওয়ার্ড হ্যাশিং + HttpOnly, SameSite=Lax সেশন কুকি (৭ দিন), রোল-ভিত্তিক অ্যাক্সেস (user / admin) |
| Storage | `data/uploads/` — KYC ডকুমেন্ট ও ডেমো পেমেন্ট স্লিপ সার্ভারে সংরক্ষিত; ফাইল শুধু মালিক বা অ্যাডমিন দেখতে পারে, path traversal ব্লকড |
| API | `server/index.js` — auth, config, agents, orders, wallet, KYC, files এবং সম্পূর্ণ admin CRUD |

## পেজ ও ফিচার (সবই অক্ষত)

Home Dashboard · P2P Trading · Buy USD · Order Details · Wallet · Markets · Profile · Signup · Login · KYC · Admin Panel (Overview / Agents / Settings / Users-KYC / Orders)

## Admin Panel থেকে যা নিয়ন্ত্রণ করা যায়

- **Branding**: সাইটের নাম, হোম ব্যানার টেক্সট, ডেমো BDT/USD রেট
- **Bonus**: সাইনআপ ডেমো বোনাসের পরিমাণ এবং on/off (KYC অ্যাপ্রুভ হলে একবারই ক্রেডিট হয়)
- **Payment methods**: নতুন মেথড যোগ, enable/disable, ডিলিট
- **Agents**: ডেমো এজেন্ট তৈরি/এডিট/ডিলিট, রেট, লিমিট, Available USD, মেথড, verified ব্যাজ, enable/disable — সাথে সাথে P2P লিস্টে প্রতিফলিত হয়
- **Users/KYC**: ইউজারের ডেমো ব্যালেন্স/বোনাস সেট, KYC Approve/Reject, রোল পরিবর্তন
- **Orders**: সব ডেমো অর্ডার দেখা, স্ট্যাটাস আপডেট (Awaiting → Payment Marked → Completed/Cancelled), স্টোর করা ডেমো স্লিপ দেখা
- **Admin password**: Settings → Admin password থেকে পরিবর্তন

## চালানো

```bash
npm start          # http://localhost:3000
npm run check      # ৪৮টি এন্ড-টু-এন্ড ফাংশনাল চেক
```

ডকার: `docker build -t shahin-demo . && docker run -p 3000:3000 shahin-demo`

### Environment variables

| নাম | ডিফল্ট | কাজ |
|---|---|---|
| `PORT` | `3000` | সার্ভার পোর্ট |
| `DATA_DIR` | `./data` | ডাটাবেস ও আপলোডের ডিরেক্টরি |
| `ADMIN_EMAIL` | `admin@shahin.demo` | প্রথম বুটে তৈরি অ্যাডমিন ইমেইল |
| `ADMIN_PASSWORD` | `Admin@6126` | প্রথম বুটে তৈরি অ্যাডমিন পাসওয়ার্ড |

> প্রথমবার চালু হওয়ার পর অ্যাডমিন অ্যাকাউন্ট ডাটাবেসে সেভ হয়; পরে `ADMIN_*` বদলালে পুরোনো অ্যাকাউন্টই থাকে। পাসওয়ার্ড Settings → Admin password থেকে বদলান।

### ডিফল্ট ডেমো অ্যাডমিন

```
URL:      /admin6126
Email:    admin@shahin.demo
Password: Admin@6126
```

## গুরুত্বপূর্ণ সীমাবদ্ধতা

- **ডেটা সংরক্ষণ**: বর্তমান হোস্টিং প্ল্যানে persistent disk নেই, তাই ডেটা কনটেইনার ফাইলসিস্টেমে থাকে এবং **রি-ডিপ্লয়ে/রিস্টার্টে রিসেট হতে পারে**। স্থায়ী ডেটার জন্য Starter/Pro প্ল্যানে আপগ্রেড করে persistent disk যোগ করতে হবে।
- `data/` ফোল্ডার Git-এ কমিট হয় না (`.gitignore`), তাই কেউ ক্লোন করলে পরিষ্কার ডাটাবেস + সিড ডেটা পাবে।
- ডেমো KYC/স্লিপে কখনো আসল NID, পাসপোর্ট, সেলফি বা পেমেন্ট রসিদ আপলোড করবেন না।
- এজেন্টের নম্বর/অ্যাকাউন্ট ফিল্ড শুধু UI ডেমো (`01XXXXXXXXX`, `SAMPLE-ACCOUNT`) — এগুলোতে টাকা পাঠানো যাবে না।

## API (সংক্ষেপ)

```
GET    /api/health | /api/config | /api/agents
POST   /api/auth/signup | /api/auth/login | /api/auth/logout | /api/auth/password
GET    /api/auth/me | /api/wallet | /api/orders | /api/orders/:id | /api/kyc
POST   /api/orders | /api/orders/:id/confirm | /api/orders/:id/slip | /api/kyc
GET    /api/files/:id
GET    /api/admin/overview | /api/admin/agents | /api/admin/settings | /api/admin/users | /api/admin/orders
POST   /api/admin/agents | /api/admin/methods
PATCH  /api/admin/agents/:id | /api/admin/methods/:id | /api/admin/users/:id | /api/admin/orders/:id
PUT    /api/admin/settings
DELETE /api/admin/agents/:id | /api/admin/methods/:id
```
