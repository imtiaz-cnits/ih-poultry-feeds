export type SystemRole = "admin" | "manager" | "staff";

export const SUPER_ADMIN_EMAIL = "dev@ihpoultryfeeds.com";
export const DEV_EMAILS = ["dev@ihpoultryfeeds.com"];

export function isDevUser(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return DEV_EMAILS.includes(normalized);
}

export const ALLOWED_SYSTEM_ROLES: readonly SystemRole[] = [
  "admin",
  "manager",
  "staff",
] as const;

export function isValidSystemRole(role: string): role is SystemRole {
  return (ALLOWED_SYSTEM_ROLES as readonly string[]).includes(role);
}

export function isSuperAdminRole(role?: string | null): boolean {
  return (role || "").trim().toLowerCase() === "super_admin";
}

export function isAdminRole(role?: string | null): boolean {
  const normalized = (role || "").trim().toLowerCase();
  return normalized === "admin" || normalized === "super_admin";
}

export function isProtectedSuperAdmin(user?: {
  email?: string | null;
  role?: string | null;
} | null): boolean {
  if (!user) return false;
  return (
    isDevUser(user.email) ||
    isSuperAdminRole(user.role) ||
    user.email === SUPER_ADMIN_EMAIL
  );
}

export const SYSTEM_ROLE_OPTIONS: {
  value: SystemRole;
  label: string;
  subLabel: string;
  badge: string;
}[] = [
  {
    value: "staff",
    label: "Staff (স্টাফ)",
    subLabel: "Sales, feed, egg, chick & transport operations",
    badge: "Operations",
  },
  {
    value: "manager",
    label: "Manager (ম্যানেজার)",
    subLabel: "Full operations, vehicle P&L & financial reports",
    badge: "Management",
  },
  {
    value: "admin",
    label: "Admin (অ্যাডমিন)",
    subLabel: "Full system access & user approvals",
    badge: "Full Access",
  },
];

export const SIDEBAR_MODULES: {
  key: string;
  label: string;
  desc: string;
  submenus?: { key: string; label: string; desc: string }[];
}[] = [
  { key: "dashboard", label: "ড্যাশবোর্ড (Dashboard)", desc: "মূল সার্বিক ড্যাশবোর্ড ওভারভিউ, ফিড ও গাড়ির হিসাব" },
  { key: "sales-portal", label: "বিক্রয় পোর্টাল (Sales Portal)", desc: "ফিড, ডিম, বাচ্চা মুরগি ও ঔষধের দ্রুত বিক্রয় ও গাড়ি নির্ধারণ" },
  { key: "daily_collection", label: "ডেইলি কালেকশন (Daily Collection)", desc: "দৈনিক ডিম বিক্রয়, কালেকশন ও খরচের সমন্বিত খাতা" },
  { key: "stock_feed", label: "ফিডের স্টক (Feed Inventory)", desc: "মুরগি (৯০%) ও মাছের (১০%) ফিড ক্রয়, স্টক ও বিতরণ" },
  { key: "stock_corn", label: "ভুট্টার স্টক (Corn Stock)", desc: "ভুট্টা ক্রয়, স্টক ও নগদ বিক্রয় হিসাব" },
  { key: "feed_egg_exchange", label: "বিনিময় (Exchange & Barter)", desc: "পণ্য ও ডিম বিনিময়, কাস্টমার/সাপ্লায়ার হিসাব সমন্বয়" },
  { key: "vehicles", label: "গাড়ি ও পরিবহন (Vehicles & Delivery)", desc: "নিজস্ব গাড়ি, ড্রাইভার, লোডার, ট্রিপ ভাড়া, খরচ ও আলাদা লাভ" },
  { key: "poultry", label: "বাচ্চা ও মুরগি (Chicks & Own Farm)", desc: "১ দিনের বাচ্চা ক্রয়-বিক্রয় এবং নিজস্ব ৩,০০০+ লেয়ার শেড" },
  { key: "stock_eggs", label: "ডিমের স্টক (Egg Stock)", desc: "নিজস্ব খামার ও বিনিময় হতে প্রাপ্ত ডিমের মজুত ও বিক্রয়" },
  { key: "purchases", label: "পণ্য ক্রয় (Purchases)", desc: "ফিড, ভুট্টা, বাচ্চা, ঔষধ ও অন্যান্য পণ্য ক্রয় ও ইনওয়ার্ড স্টক" },
  { key: "products", label: "পণ্য ও স্টক তালিকা (Products)", desc: "ডিম, ফিড, ভুট্টা, ঔষধ ও বাচ্চা পণ্যের মূল তালিকা ও দর নির্ধারণ" },
  { key: "customers", label: "কাস্টমার (Customers)", desc: "পাইকারি ও খুচরা কাস্টমার তালিকা ও বকেয়া খাতা" },
  { key: "suppliers", label: "সরবরাহকারী (Suppliers)", desc: "ফিড মিল, হ্যাচারি ও ঔষধ সরবরাহকারী প্রোফাইল ও দেনা" },
  { key: "memo", label: "মেমো (Cash Memos)", desc: "বিক্রয় মেমো, পূর্বের জের-পাওনা হিসাব ও প্রিন্ট ভাউচার" },
  { key: "medications", label: "ঔষধ ও ভ্যাকসিন (Medicine)", desc: "ঔষধ স্টক এবং নিজস্ব শেডের ভ্যাকসিন সূচি" },
  { key: "expenses", label: "খরচসমূহ (Expenses)", desc: "দৈনিক অফিস, দোকান ও খামার পরিচালন খরচ" },
  {
    key: "reports",
    label: "রিপোর্ট (Reports)",
    desc: "ব্যবসায়িক বিশ্লেষণ, গাড়ির লাভ-ক্ষতি ও আর্থিক বিবরণী",
    submenus: [
      { key: "reports_income_expense", label: "আয় ও ব্যয় (Income & Expenses)", desc: "সার্বিক লাভ-ক্ষতি ও আয়-ব্যয়ের হিসাব" },
      { key: "reports_sales", label: "বিক্রয় রিপোর্ট (Sales Report)", desc: "দৈনিক ও তারিখভিত্তিক বিক্রয় বিবরণী" },
      { key: "reports_ledger", label: "দৈনিক লেজার (Daily Ledger)", desc: "দৈনিক ক্যাশবুক ও লেজার হিসাব" },
    ],
  },
  {
    key: "settings",
    label: "সেটিংস (Settings)",
    desc: "সিস্টেম ও অ্যাকাউন্ট কনফিগারেশন",
    submenus: [
      { key: "settings_users", label: "ইউজার ও রোল (Users & Roles)", desc: "ব্যবহারকারী তৈরি ও পারমিশন নিয়ন্ত্রণ" },
      { key: "settings_profile", label: "প্রোফাইল (Profile)", desc: "ব্যবহারকারীর নিজস্ব প্রোফাইল ও পাসওয়ার্ড" },
      { key: "settings_logs", label: "ইউজার লগ (User Logs)", desc: "সিস্টেম অ্যাক্টিভিটি হিস্ট্রি লগ" },
    ],
  },
];

export const DEFAULT_PERMISSIONS: Record<string, boolean> = {
  dashboard: true,
  "sales-portal": true,
  daily_collection: true,
  purchases: true,
  products: true,
  poultry: true,
  vehicles: true,
  suppliers: true,
  customers: true,
  memo: true,
  stock_eggs: true,
  stock_feed: true,
  stock_corn: true,
  feed_egg_exchange: true,
  medications: true,
  expenses: true,
  reports: true,
  reports_income_expense: true,
  reports_sales: true,
  reports_ledger: true,
  settings: true,
  settings_users: true,
  settings_profile: true,
  settings_logs: true,
};

export const ROLE_PRESETS: Record<SystemRole, Record<string, boolean>> = {
  admin: {
    dashboard: true,
    "sales-portal": true,
    daily_collection: true,
    purchases: true,
    products: true,
    poultry: true,
    vehicles: true,
    suppliers: true,
    customers: true,
    memo: true,
    stock_eggs: true,
    stock_feed: true,
    stock_corn: true,
    feed_egg_exchange: true,
    medications: true,
    expenses: true,
    reports: true,
    reports_income_expense: true,
    reports_sales: true,
    reports_ledger: true,
    settings: true,
    settings_users: false,
    settings_profile: true,
    settings_logs: true,
  },
  manager: {
    dashboard: true,
    "sales-portal": true,
    daily_collection: true,
    purchases: true,
    products: true,
    poultry: true,
    vehicles: true,
    suppliers: true,
    customers: true,
    memo: true,
    stock_eggs: true,
    stock_feed: true,
    stock_corn: true,
    feed_egg_exchange: true,
    medications: true,
    expenses: true,
    reports: true,
    reports_income_expense: true,
    reports_sales: true,
    reports_ledger: true,
    settings: true,
    settings_users: false,
    settings_profile: true,
    settings_logs: false,
  },
  staff: {
    dashboard: true,
    "sales-portal": true,
    daily_collection: true,
    purchases: false,
    products: true,
    poultry: true,
    vehicles: true,
    suppliers: false,
    customers: true,
    memo: true,
    stock_eggs: true,
    stock_feed: true,
    stock_corn: true,
    feed_egg_exchange: true,
    medications: true,
    expenses: true,
    reports: false,
    reports_income_expense: false,
    reports_sales: false,
    reports_ledger: false,
    settings: false,
    settings_users: false,
    settings_profile: true,
    settings_logs: false,
  },
};
