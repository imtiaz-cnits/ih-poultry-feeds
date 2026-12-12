# IH POULTRY FEEDS (মেসার্স ইমাম হাসমী) — Feed, Egg, Chicks & Own-Vehicle Logistics ERP
### Authorized Dealer: CP Bangladesh Co. Ltd. | Software by: CodeNext IT

---

## 1. System Overview & Tech Stack

**IH Poultry Feeds (`মেসার্স ইমাম হাসমী`)** is a complete feed distribution, poultry egg trading, day-old chicks, own layer farm, and own-vehicle transport management system built with Next.js 16+ App Router, TypeScript, Prisma ORM, and MySQL 8+.

- **Business Identity**: `IH POULTRY FEEDS` — `মেসার্স ইমাম হাসমী` (প্রোপ্রাইটর: মোঃ শামীম সরদার ওয়াসিম, মেরিল রোড, সরদারপাড়া, পাবনা সদর, পাবনা)
- **Framework**: Next.js 16+ (App Router + Turbopack), React 19, TypeScript (strict)
- **Database & ORM**: MySQL 8.0+ (`ih_poultry_feeds_db`), Prisma ORM v6.4.1
- **Styling**: Tailwind CSS v4 with Royal Grain Navy (`#1E3A5F`), Harvest Feed Gold (`#D97706`), Teal (`#0D9488`), and Warm Oat (`#FAF7F2`) palette
- **Typography**: `Valley Sans` (English & numbers) + `Baloo Da 2` (Bangla)
- **Brand Assets**: `public/logo1.png` (Dashboard & Print), `public/logo2.png` (Login), `public/fav-icon.png` (Favicon)
- **Authentication**: JWT Cookie + Bearer token with Bcrypt hashing and Role-Based Access Control

---

## 2. Core Business Capabilities

1. **Feed Trading (90% Poultry Feed & 10% Fish Feed)** (`/feed`, `/purchases`):
   - Bag & Kg inventory tracking, supplier procurement, wholesale/retail selling, stock logs, and internal feed issue to own layer farm sheds.
2. **Day-Old Chicks Trading & Own 3,000+ Layer Farm** (`/chicken`, `/eggs`):
   - Separate management for **Own Layer Farm (`OWN_LAYER`)** producing daily eggs and **Day-Old Chicks Trading (`CHICK_TRADING`)** (Layer, Broiler, Sonali).
3. **Customer Egg-for-Feed Exchange (Barter)** (`/feed-egg-exchange`):
   - Receive eggs from farm customers against their feed bills -> automatically **increases sellable Egg Stock** (`EGG_UNIFIED`) and **reduces Customer Due**.
4. **Own Vehicle, Driver, Loader & Separate Vehicle P&L** (`/vehicles`):
   - Track own vehicles, drivers, loaders (`কে মাল লোড করছে`), trip destination, cargo, transport party accounts, trip direct costs, and general vehicle expenses (diesel, repair, driver/loader wages).
   - **Customer vs Office Delivery Charge Rule**:
     - If **Customer pays**, fare adds to the Customer Invoice and Vehicle Revenue.
     - If **Office pays**, fare shows on the Invoice as `অফিস হতে কর্তন` (adds `৳ 0` to customer bill), counts as Vehicle Revenue, and deducts from Trading Net Profit.
   - Displays **Separate Vehicle Net Profit** independently on Dashboard, Vehicles, and Consolidated Accounting reports.
5. **100vh Sales Portal & Official Cash Memo** (`/sales-portal`, `/invoices/[id]`):
   - Fast tab-based selling for Feed, Eggs (with grade & `Tray × 30 × Rate` calculator), Chicks, and Medicine, inline Own Vehicle/Driver/Loader dispatch, and printable **মেসার্স ইমাম হাসমী** Cash Memo (`পূর্বের জের`, `মোট`, `জমা`, `পাওনা`).
6. **4-Column Daily Collection Khata** (`/daily-collection`):
   - Daily register (`ডিম` | `টাকা/ক্রেতা` | `কালেকশন` | `খরচ`) with Bengali weekday/date title, quick entry modals, and A4 print layout.

---

## 3. Environment & Setup

### `.env` Configuration
```env
DATABASE_URL="mysql://root:@127.0.0.1:3306/ih_poultry_feeds_db"
JWT_SECRET="ih-poultry-feeds-super-secret-jwt-key-2026"
NEXT_PUBLIC_APP_NAME="IH Poultry Feeds | মেসার্স ইমাম হাসমী"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### Commands
```bash
# Install dependencies
npm install

# Generate Prisma Client & sync schema to ih_poultry_feeds_db
npx prisma generate
npx prisma db push

# Seed initial IH Poultry Feeds data
npx jiti prisma/seed.ts

# Development server
npm run dev

# Production build & run (port 3010)
npm run build
npm run start
```

---

## 4. Seeded Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@ihpoultryfeeds.com` | `admin123` |
| **Super Admin** | `dev@ihpoultryfeeds.com` | `admin123` |

---

## 5. Key Routes

- `/dashboard` — Real-time overview, Feed/Egg/Farm snapshot, and **Separate Vehicle P&L**
- `/sales-portal` — 100vh POS terminal with Feed, Egg, Chicks, Medicine, and inline Vehicle Dispatch
- `/daily-collection` — 4-column printable Daily Collection Khata (`ডেইলি কালেকশন`)
- `/vehicles` — Own Vehicle, Driver, Loader, Trip Dispatch, Transport Parties & Separate Vehicle P&L
- `/feed` — Poultry & Fish Feed bag/kg inventory and internal own-farm issue
- `/feed-egg-exchange` — Customer Egg-for-Feed barter settlement
- `/eggs` — Unified Egg stock (own farm + barter), collection, breakage & sales
- `/chicken` — Own 3,000+ Layer Farm & Day-Old Chicks Trading management
- `/medications` — Poultry medicines & vaccines (`Necrocin-Vet`, `AD3E`, etc.)
- `/invoices`, `/purchases`, `/customers`, `/suppliers`, `/expenses`, `/reports/accounting`, `/reports/daily-ledger`
