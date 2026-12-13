# IH Poultry Feeds (মেসার্স ইমাম হাসমী) — Project Rules & Agent Instructions
## Architecture, Brand Standards & Business Scope

> [!IMPORTANT]
> This document specifies strict architectural, styling, branding, database, and business-logic rules for all AI agents and developers working on the **IH Poultry Feeds (`মেসার্স ইমাম হাসমী`) Feed, Egg, Chicks & Own-Vehicle Logistics Management System**.
> This is an independent codebase with its own dedicated database (`ih_poultry_feeds_db`), environment configuration, brand identity, and business workflows.

---

### 1. Project Identity & Verified Tech Stack [STRICT]
1. **Business Brand (English)**: `IH POULTRY FEEDS`
2. **Registered Firm (Bangla)**: `মেসার্স ইমাম হাসমী` (`M/S Imam Hasmi`)
3. **Proprietor**: `প্রোপ্রাইটর: মোঃ শামীম সরদার (ওয়াসিম)`
4. **Authorized Dealership**: `ডিলার: সিপি বাংলাদেশ কোঃ লিঃ (CP Bangladesh Co. Ltd.)`
5. **Contact Phones**: `০১৭৮৭-২২২৫৯৪ (ওয়াসিম)` | `০১৭২১-৭৯০০৮৮ (হাসান)`
6. **Address**: `মেরিল রোড, সরদারপাড়া, প্রাইমারী স্কুল সংলগ্ন, পাবনা সদর, পাবনা।`
7. **Core Scope**: `১ দিনের মুরগির বাচ্চা, মুরগি ও মাছের খাদ্য (৯০% পোল্ট্রি / ১০% ফিশ ফিড), ভুট্টা (Corn), সকল প্রকার দেশী-বিদেশী ঔষধ ও ডিম পাইকারী ও খুচরা বিক্রয় — এবং নিজস্ব গাড়ি ও পরিবহন ব্যবস্থাপনা।`
8. **Project Structure (NO `src` FOLDER)**:
   - The project root directly contains `app/`, `components/`, `lib/`, `prisma/`, `public/`, etc.
   - Under no circumstances should a `src/` directory be created or used.
9. **Verified Engine & Frameworks**:
   - **Framework**: Next.js 16+ (App Router with Turbopack)
   - **Language**: TypeScript (`tsconfig.json` with strict mode and `@/*` path aliases)
   - **ORM**: Prisma ORM (`prisma/schema.prisma`)
   - **Database**: MySQL 8+ (`ih_poultry_feeds_db` via `DATABASE_URL` in `.env`)
   - **Styling**: Tailwind CSS v4 (`@tailwindcss/turbopack`, `@import "tailwindcss";` in `app/globals.css`)
   - **Icons**: Lucide React (`lucide-react`)
   - **State**: Zustand (`zustand`)
   - **Auth**: JWT (`jsonwebtoken`) & Bcrypt (`bcryptjs`)
   - **Centralized Brand Config**: `lib/brand.ts`
10. **Verified Development & Verification Commands**:
    - `npm run dev` : Starts Next.js development server with Turbopack (`http://localhost:3000`)
    - `npm run build` : Builds production bundle and runs strict type-checks
    - `npm run start` : Launches production server (default port `3010`)
    - `npm run lint` : Runs ESLint verification
    - `npx prisma generate` : Generates Prisma client types
    - `npx prisma db push` : Pushes Prisma schema changes to `ih_poultry_feeds_db`

---

### 2. Exact Logo File Mapping & Favicon Integration [STRICT]
All brand image assets reside directly in `public/`:

1. **Main Application Logo (`logo1.png`)**:
   - **File Path**: `/logo1.png` (`public/logo1.png`)
   - **Visual**: Horizontal navy-and-gold corporate crest with wheat/corn & poultry mark and `"IH POULTRY FEEDS / M/S IMAM HASMI"`.
   - **Locations Used**:
     - Dashboard sidebar header (`components/sidebar.tsx`)
     - Topbar branding (`components/topbar.tsx`)
     - Official Cash Memo & Sales Invoice (`app/(dashboard)/invoices/[id]/page.tsx`)
     - Thermal POS receipt (`components/pos/thermal-receipt.tsx`)
     - Delivery challan print receipt (`components/challan/challan-print-receipt.tsx`)
     - Purchase invoice, return vouchers, and report print headers.
   - *Rule*: Never substitute `logo2.png` into the dashboard or print headers.

2. **Authentication Emblem (`logo2.png`)**:
   - **File Path**: `/logo2.png` (`public/logo2.png`)
   - **Visual**: Circular navy-and-gold wheat wreath emblem with poultry, egg, and `"IH POULTRY FEEDS"` banner.
   - **Locations Used**:
     - Login page desktop hero & mobile header (`app/login/page.tsx`)
     - Signup & future authentication screens (`app/signup/page.tsx`).
   - *Rule*: Dedicated strictly to authentication screens.

3. **Application Favicon (`fav-icon.png`)**:
   - **File Path**: `/fav-icon.png` (`public/fav-icon.png`) + PNG icon variants (`icon.png`, `icon-192.png`, `icon-512.png`)
   - **Visual**: Deep Royal Navy rounded-square icon with solid white `IH` monogram and golden wheat accent.
   - **Locations Used**: Browser tab icon & Apple touch icon in `app/layout.tsx`.

---

### 3. Brand Color Palette & Design Tokens [STRICT]

| Purpose | Name | Hex Code | Tailwind / CSS Token |
| :--- | :--- | :--- | :--- |
| **Primary** | Royal Grain Navy | `#1E3A5F` (Deep `#132642`) | `--color-primary: #1E3A5F`, `bg-[#1E3A5F]` |
| **Accent** | Harvest Feed Gold | `#D97706` (Bright `#F59E0B`) | `--color-accent: #D97706`, `amber-600` / `amber-500` |
| **Secondary** | Fresh Teal | `#0D9488` | `--color-secondary: #0D9488`, `teal-600` |
| **Background (Light)** | Warm Oat / Grain White | `#FAF7F2` | `--background: #FAF7F2` |
| **Surface (Light)** | Pure White | `#FFFFFF` | `bg-white` |
| **Text** | Deep Slate Navy | `#1E293B` | `--foreground: #1E293B`, `slate-800` |

#### Styling Guidelines:
1. **Dominant Palette (ZERO GREEN POLICY)**:
   - **Royal Grain Navy (`#1E3A5F` / `#132642` / `#274C77`)** is the primary brand color for the sidebar, table headers, primary action buttons, active tabs, and modal headers.
   - **No Green (`green-*`, `emerald-*`, `#14532d`, `#166534`, `#15803d`, `#16a34a`)** is allowed anywhere in headings, modals, buttons, badges, or text; always use Royal Grain Navy (`#1E3A5F` / `sky-*`) instead.
   - **Harvest Feed Gold (`#D97706` / `#F59E0B`)** is the signature feed-industry accent for highlights, active nav indicators, vehicle/delivery callouts, and key badges.
   - **Teal (`#0D9488`)** may only be used sparingly for secondary badges if needed, never green.
2. **Preserve Semantic Status Colors**:
   - Danger / Delete / Due / Limit Cross: Red / Rose (`#DC2626`)
   - Paid / Positive / Active: Royal Grain Navy (`#1E3A5F`) / Sky (`sky-600`)
   - Warning / Partial / Pending / Closed Customer: Amber (`#D97706`)
3. **Dark Mode Tokens**:
   - Background: `#090E1A`
   - Card / Modal Surface: `#0F172A` (`slate-900`)
   - Input / Control Background: `#1E293B` (`slate-800/90`)
   - Border Colors: Light `#CBD5E1`, Dark `#334155` (`1.5px` crisp borders)
4. **Typography Standards**:
   - English & Numeric: **`Valley Sans`** (`sans-serif`)
   - Bangla Text: **`Baloo Da 2`** (`sans-serif`)

---

### 4. Core Business Operations & Accounting Rules [CRITICAL]

#### A. Six Core Sectors & Cash-Only vs Exchange Rules
- **Sectors**:
  1. **ডিম (Egg)** — Own 3,000+ layer farm eggs + customer barter eggs sold from `EGG_UNIFIED`; egg loading always prompts for Driver & Egg Loader entry.
  2. **ফিড (Feed)** — 90% Poultry Feed (prioritized first) & 10% Fish Feed (`feed_products`, `products`, `feed_stock_logs`, `internal_feed_issues`).
  3. **বাচ্চা (Chicks)** — Day-old chicks (`১ দিনের বাচ্চা`), **Cash-Only (No Egg Exchange)**.
  4. **ভুট্টা (Corn)** — Dedicated Corn sector (`CORN` business unit & `ভুট্টা (Corn)` category), **Cash-Only (No Egg Exchange)**.
  5. **মেডিসিন (Medicine)** — Poultry medicine & vaccines.
  6. **ভেহিক্যাল ম্যানেজমেন্ট (Vehicle Management)** — Own vehicles, dynamic per-Driver & per-Loader bill/expense tracking, and separate Vehicle P&L.
- **Important**: Live fish pond farming (`fish_ponds`, `fish_batches`, `fish_harvests`, live fish selling) is **NOT** part of this project and must never be re-introduced. Fish Feed (10%) is traded as a feed product only.
- Internal feed issued to our own 3,000+ layer farm (`internal_feed_issues`) transfers cost to own flock cost and NEVER generates external sales revenue.

#### F. Closed Customers & ৳ 15,00,000 Due Limit Notifications
- `customers.customer_status` (`ACTIVE` | `CLOSED`) tracks previous closed customers (`আগের ক্লোজড কাস্টমার`) separately so old dues can be recorded and collected without appearing in active new-sales customer lists.
- `customers.credit_limit` defaults to **`৳ 15,00,000`** (`1500000.00`). Whenever a customer's due crosses their limit, high-priority notifications appear in `/api/notifications` + Topbar Notification bell, plus inline alerts in `/sales-portal`, `/customers`, `/customer-dues`, and `/customers/[id]`.

#### B. Day-Old Chicks Trading & Own 3,000+ Layer Farm (`/chicken`, `/eggs`)
- `poultry_flocks` tracks two distinct purposes via `flock_purpose`:
  1. **`OWN_LAYER`**: Own 3,000+ laying hens across sheds (`Shed-1`, `Shed-2`, etc.) producing daily eggs (`egg_collections` -> `EGG_UNIFIED` sellable stock).
  2. **`CHICK_TRADING`**: Day-old chicks (`১ দিনের বাচ্চা` — Layer, Broiler, Sonali) purchased from hatcheries/dealers and sold to farm customers via Sales Portal (`cost_price_per_bird` & `sell_price_per_bird`).

#### C. Customer Egg-for-Feed Exchange / Barter (`/feed-egg-exchange`)
- **Seller / Feed-Supplier Perspective (Flipped Accounting)**:
  - Customers buy feed on credit and often supply farm eggs to IH Poultry Feeds in exchange for feed or against their due balance.
  - Recording a Customer Egg Exchange (`lib/feed-egg-barter-service.ts`):
    1. **Increases** IH Poultry Feeds' sellable egg inventory (`EGG_UNIFIED` `+pieces`, `egg_stock_logs` `BARTER_IN`).
    2. **Reduces** the Customer's receivable due (`customers.previous_due_amount` and `party_ledgers` credit entry).
    3. If egg value exceeds the customer's due, tracks excess credit / cash payout cleanly.
  - IH Poultry Feeds then sells both **barter-collected eggs** and **own-farm layer eggs** through the unified egg inventory with grade labels (`বড় ডিম`, `হাই মিডিয়াম`, etc.) and `Tray × 30 × Per-Piece Rate` billing.

#### D. Own Vehicle, Driver, Loader & Separate Vehicle P&L (`/vehicles`)
- Dedicated normalized tables: `vehicles`, `vehicle_staff` (`DRIVER`, `LOADER`, `HELPER`), `vehicle_trips`, `vehicle_expenses`.
- Every dispatch/trip records:
  - **Vehicle (`কোন গাড়ি`)**, **Driver (`কোন ড্রাইভার`)**, **Loader (`কে মাল গাড়িতে লোড করছে`)**, **Destination (`কোথায় যাবে`)**, **Cargo Summary**, **Separate Transport Party (Customer/Supplier/Own Office)**, and **Delivery Charge (`ভাড়া`)**.
- **Strict Delivery Charge Payer Rule (`delivery_charge_payer`)**:
  1. **`CUSTOMER` (কাস্টমার দিবে)**:
     - Added to `orders.delivery_charge` and included in Customer's Invoice Grand Total (`sub_total`).
     - `orders.office_delivery_charge = 0`.
     - Shown on Cash Memo as `ডেলিভারি চার্জ (কাস্টমার): +৳ X`.
     - Credited as Vehicle Trip revenue (`vehicle_trips.delivery_charge`).
  2. **`OFFICE` (অফিস হতে কর্তন)**:
     - `orders.delivery_charge = 0` (adds **৳ 0** to the customer's payable bill!).
     - `orders.office_delivery_charge = fare`.
     - Explicitly printed on the Cash Memo & Thermal Receipt: `ডেলিভারি চার্জ: ৳ X (অফিস হতে কর্তন — কাস্টমার বিলে যোগ হয়নি)`.
     - Credited as Vehicle Trip revenue (`charge_paid_by = "OFFICE"`, `paid_amount = fare`, `due_amount = 0`) AND deducted from the trading business's Net Profit!
- **Separate Vehicle Profit & Loss**:
  - Vehicle Revenue = Sum of all non-cancelled `vehicle_trips.delivery_charge` (both Customer-paid and Office-paid).
  - Vehicle Expenses = Trip Direct Costs (`loading_cost + driver_allowance + fuel_cost + toll_other_cost`) + General Vehicle Expenses (`vehicle_expenses`: diesel, repair, driver salary, loader wages, fitness/permit).
  - **Vehicle Net Profit** = `Vehicle Revenue − Vehicle Expenses`, displayed separately on `/vehicles`, `/dashboard`, and `/reports/accounting`.

#### E. Official Cash Memo & Daily Collection Khata
- **Cash Memo (`/invoices/[id]`, `components/pos/thermal-receipt.tsx`)**:
  - Displays `বিসমিল্লাহির রাহমানির রাহীম`, **মেসার্স ইমাম হাসমী** letterhead, proprietor, CP Bangladesh dealership, phones, Pabna address, vehicle/driver/loader dispatch strip, item lines (including `বড় ডিম (১২৫০×৩০) = ৩৭,৫০০ × ৯.৫৫` format), and the settlement summary box: `বর্তমান বিল`, `ডেলিভারি চার্জ (কাস্টমার / অফিস কর্তন)`, `পূর্বের জের`, `মোট`, `জমা (Cash/Bank/bKash)`, and `পাওনা (বাকি)`.
- **Daily Collection Khata (`/daily-collection`)**:
  - 4-column printable daily register (`ডিম` | `টাকা / ক্রেতা` | `কালেকশন` | `খরচ`) with Bengali weekday/date heading, quick collection entry, and quick expense entry.

---

### 5. POS / Sales Portal & Layout Standards [STRICT]
1. **100vh Full Screen Sales Portal (`/sales-portal`) & Mobile Floating Cart Navbar**:
   - Desktop must fill `100vh` (`100dvh`) without outer page scrolling. Product grid and cart list scroll independently (`overflow-y-auto`); totals, payment controls, delivery payer toggle (`কাস্টমার দিবে` vs `অফিস দিবে`), vehicle/driver/loader dispatch selector, and checkout actions stay pinned at bottom.
   - Mobile (`< lg`) pins a floating bottom bar (`বিক্রয় কার্ট`) to switch cleanly between the Sales Portal product view and Cart view.
2. **Custom Form Controls & Clean Prints**:
   - **Zero native `<select>`**: Always use `CustomSelect` (auto-enables search filter whenever options > 5).
   - **Zero native `<input type="date">`**: Always use `CustomDatePicker` so every date field opens the interactive calendar.
   - **Clean Print Views**: All print receipts & statements use plain `<img src={BRAND.LOGO_MAIN} />` (`/logo1.png?v=ih2026`), portal/flat print wrappers (`data-print-modal="true"` / `.modal-print-portal`) with zero modal overlay or card chrome, and include Driver name/mobile & Loader details on invoices.
2. **Data Ordering Standards**:
   - All list queries and APIs sort descending: `orderBy: { id: 'desc' }`.
   - Reset pagination to page 1 after creating a new record.
3. **Currency Formatting**:
   - Always format BDT monetary values with `formatBdCurrency()` (e.g., `৳ 24,800.00`).
4. **Form Controls & Modals**:
   - Inputs & Selects: `height: 42px`.
   - Modal Container: `border-radius: 16px`, max-height `90vh`–`95vh`, Royal Grain Navy (`#1E3A5F`) gradient header with circular red close button (`#DC2626`).
5. **Sticky Page Footer**:
   - Pinned at bottom of dashboard views (suppressed on `/sales-portal` and `/pos`):
   - `© <Year> IH POULTRY FEEDS (মেসার্স ইমাম হাসমী) | Software By: CodeNext IT`

---

### 6. Database & Transaction Safety Rules [CRITICAL]
1. **Dedicated Database Isolation**:
   - Always target `ih_poultry_feeds_db` in `.env`. Never alter or connect to external/unrelated databases.
2. **Atomic Transactions**:
   - Every multi-table write (sales checkout + stock deduction + customer ledger + vehicle trip creation, barter egg intake, invoice deletion reversal, vehicle expense posting) MUST run inside `prisma.$transaction()`.
3. **Security**:
   - Never commit `.env` secrets or production database dumps.

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
