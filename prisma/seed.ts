import { PrismaClient, Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding IH Poultry Feeds (M/S Imam Hasmi) database...");

  const hashedPassword = await bcrypt.hash("admin123", 10);

  const fullPermissions = JSON.stringify({
    dashboard: true,
    "sales-portal": true,
    purchases: true,
    poultry: true,
    stock_eggs: true,
    stock_feed: true,
    feed_egg_exchange: true,
    vehicles: true,
    daily_collection: true,
    suppliers: true,
    customers: true,
    memo: true,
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
  });

  // 1. Primary Admin Account
  let adminUser = await prisma.users.findFirst({
    where: { email: "admin@ihpoultryfeeds.com" },
  });

  if (!adminUser) {
    adminUser = await prisma.users.create({
      data: {
        name: "মোঃ শামীম সরদার (ওয়াসিম)",
        email: "admin@ihpoultryfeeds.com",
        mobile: "01787-222594",
        password: hashedPassword,
        role: "admin",
        status: "approved",
        otp: "000000",
        permissions: fullPermissions,
      },
    });
    console.log("Admin user created:", adminUser.email);
  }

  // 2. Super Admin / Developer Account
  const existingDev = await prisma.users.findFirst({
    where: { email: "dev@ihpoultryfeeds.com" },
  });
  if (!existingDev) {
    await prisma.users.create({
      data: {
        name: "CodeNext IT",
        email: "dev@ihpoultryfeeds.com",
        mobile: "01721-790088",
        password: hashedPassword,
        role: "super_admin",
        status: "approved",
        otp: "000000",
        permissions: fullPermissions,
      },
    });
    console.log("Super Admin created: dev@ihpoultryfeeds.com");
  }

  // 3. Brands
  const brandNames = ["CP Bangladesh", "Nourish Feed", "Quality Feeds", "General"];
  const brandMap = new Map<string, bigint>();
  for (const name of brandNames) {
    let b = await prisma.brands.findFirst({ where: { name } });
    if (!b) {
      b = await prisma.brands.create({
        data: { name, status: "active", user_id: adminUser.id },
      });
    }
    brandMap.set(name, b.id);
  }

  // 4. Categories
  const categoryNames = [
    "মুরগির ফিড (Poultry Feed)",
    "মাছের ফিড (Fish Feed)",
    "ডিম (Eggs)",
    "১ দিনের বাচ্চা (Day-Old Chicks)",
    "ভুট্টা (Corn)",
    "মুরগি (Poultry)",
    "ঔষধ ও ভ্যাকসিন (Medicine)",
    "ট্রে ও অন্যান্য (Trays & Misc)",
  ];
  const categoryMap = new Map<string, bigint>();
  for (const category_name of categoryNames) {
    let c = await prisma.categories.findFirst({ where: { category_name } });
    if (!c) {
      c = await prisma.categories.create({
        data: { category_name, status: "active", user_id: adminUser.id },
      });
    }
    categoryMap.set(category_name, c.id);
  }

  // 5. Units
  const unitNames = ["বস্তা (Bag)", "মণ (Mon)", "কেজি (Kg)", "গ্রাম (Gram)", "পিস (Pcs)", "হালি (Hali)", "খাঁচা (Tray)", "ডজন (Dozen)", "বোতল (Bottle)"];
  const unitMap = new Map<string, bigint>();
  for (const unit_name of unitNames) {
    let u = await prisma.units.findFirst({ where: { unit_name } });
    if (!u) {
      u = await prisma.units.create({
        data: { unit_name, status: "active", user_id: adminUser.id },
      });
    }
    unitMap.set(unit_name, u.id);
  }

  // 6. Business Units
  const businessUnits = [
    { code: "FEED", name: "মুরগি ও মাছের খাদ্য ব্যবসা (Poultry & Fish Feed Trading)" },
    { code: "EGG", name: "ডিম উৎপাদন ও বিক্রয় (Own Farm & Barter Eggs)" },
    { code: "POULTRY", name: "বাচ্চা মুরগি ও নিজস্ব খামার (Chicks & Own Layer Farm)" },
    { code: "CORN", name: "ভুট্টা ট্রেডিং (Corn — নগদ বিক্রয়)" },
    { code: "TRANSPORT", name: "নিজস্ব গাড়ি ও পরিবহন (Vehicle & Delivery Operations)" },
    { code: "GENERAL", name: "ঔষধ ও সাধারণ পরিচালনা (Medicine & General Operations)" },
  ];
  for (const bu of businessUnits) {
    await prisma.business_units.upsert({
      where: { code: bu.code },
      update: { name: bu.name },
      create: { code: bu.code, name: bu.name, status: "active", user_id: adminUser.id },
    });
  }

  // 7. Financial Accounts
  const defaultAccounts = [
    { account_name: "নগদ ক্যাশ (Main Cash)", account_type: "CASH", balance: 0.0 },
    { account_name: "বিকাশ অ্যাকাউন্ট (bKash)", account_type: "MFS", balance: 0.0 },
    { account_name: "নগদ অ্যাকাউন্ট (Nagad)", account_type: "MFS", balance: 0.0 },
    { account_name: "ব্যাংক হিসাব (Bank A/C)", account_type: "BANK", balance: 0.0 },
  ];
  for (const acc of defaultAccounts) {
    const exists = await prisma.financial_accounts.findFirst({
      where: { account_name: acc.account_name },
    });
    if (!exists) {
      await prisma.financial_accounts.create({
        data: {
          account_name: acc.account_name,
          account_type: acc.account_type,
          balance: acc.balance,
          status: "active",
          user_id: adminUser.id,
        },
      });
    }
  }

  // 8. Unit Conversions
  const pcsId = unitMap.get("পিস (Pcs)");
  const trayId = unitMap.get("খাঁচা (Tray)");
  const dozenId = unitMap.get("ডজন (Dozen)");
  const haliId = unitMap.get("হালি (Hali)");
  const kgId = unitMap.get("কেজি (Kg)");
  const gramId = unitMap.get("গ্রাম (Gram)");

  const conversions = [
    { from: trayId, to: pcsId, rate: 30, note: "১ খাঁচা / ট্রে = ৩০ পিস ডিম" },
    { from: dozenId, to: pcsId, rate: 12, note: "১ ডজন = ১২ পিস" },
    { from: haliId, to: pcsId, rate: 4, note: "১ হালি = ৪ পিস" },
    { from: kgId, to: gramId, rate: 1000, note: "১ কেজি = ১০০০ গ্রাম" },
  ];
  for (const c of conversions) {
    if (!c.from || !c.to) continue;
    const exists = await prisma.unit_conversions.findFirst({
      where: { from_unit_id: c.from, to_unit_id: c.to },
    });
    if (!exists) {
      await prisma.unit_conversions.create({
        data: {
          from_unit_id: c.from,
          to_unit_id: c.to,
          conversion_rate: c.rate,
          operator: "MULTIPLY",
          note: c.note,
          user_id: adminUser.id,
        },
      });
    }
  }

  // 9. Expense Types
  const expenseTypes = [
    "দোকান ও অফিস খরচ",
    "লোডিং ও লেবার খরচ",
    "ডেলিভারি ভাড়া (অফিস বহন)",
    "দড়ি ও প্যাকিং",
    "খামার পরিচালনা খরচ",
    "বিদ্যুৎ ও ইউটিলিটি",
    "অন্যান্য খরচ",
  ];
  for (const type_name of expenseTypes) {
    const exists = await prisma.expense_types.findFirst({ where: { type_name } });
    if (!exists) {
      await prisma.expense_types.create({
        data: { type_name, status: "active", user_id: adminUser.id },
      });
    }
  }

  // 10. Starter Suppliers (Feed Mill / Hatchery / Medicine)
  const suppCount = await prisma.suppliers.count();
  if (suppCount === 0) {
    await prisma.suppliers.createMany({
      data: [
        {
          supplier_id: "SUP-1001",
          name: "সিপি বাংলাদেশ ডিপো",
          company: "সিপি বাংলাদেশ কোঃ লিঃ",
          mobile: "01711-000111",
          address: "পাবনা / ঢাকা হেড অফিস",
          purchase_payable_amount: "0",
          status: "active",
          user_id: adminUser.id,
        },
        {
          supplier_id: "SUP-1002",
          name: "নারিশ হ্যাচারি অ্যান্ড ফিড",
          company: "নারিশ পোল্ট্রি লিঃ",
          mobile: "01711-000222",
          address: "বগুড়া ডিপো",
          purchase_payable_amount: "0",
          status: "active",
          user_id: adminUser.id,
        },
      ],
    });
  }

  // 11. Starter Customers
  const custCount = await prisma.customers.count();
  if (custCount === 0) {
    await prisma.customers.createMany({
      data: [
        {
          customer_id: "CUST-1001",
          customer_name: "সিরাজ (ডিম পাইকার)",
          mobile: "01712-345601",
          address_details: "যশোর",
          previous_due_amount: "0",
          user_id: adminUser.id,
        },
        {
          customer_id: "CUST-1002",
          customer_name: "বাবুল গণিটতলা",
          mobile: "01712-345602",
          address_details: "পাবনা সদর",
          previous_due_amount: "0",
          user_id: adminUser.id,
        },
        {
          customer_id: "CUST-1003",
          customer_name: "আলিমুল্লাহ পোল্ট্রি ফার্ম",
          mobile: "01712-345603",
          address_details: "সরদারপাড়া, পাবনা",
          previous_due_amount: "0",
          user_id: adminUser.id,
        },
        {
          customer_id: "CUST-1004",
          customer_name: "নগদ / খুচরা কাস্টমার",
          mobile: "01700-000000",
          address_details: "মেরিল রোড, পাবনা",
          previous_due_amount: "0",
          user_id: adminUser.id,
        },
      ],
    });
  }

  // 12. Starter Products (Poultry Feed 90% focus, Fish Feed 10% focus, Unified Eggs, Medicine)
  const prodCount = await prisma.products.count();
  if (prodCount === 0) {
    const cpBrandId = brandMap.get("CP Bangladesh")!;
    const genBrandId = brandMap.get("General")!;
    const poultryFeedCatId = categoryMap.get("মুরগির ফিড (Poultry Feed)")!;
    const fishFeedCatId = categoryMap.get("মাছের ফিড (Fish Feed)")!;
    const eggCatId = categoryMap.get("ডিম (Eggs)")!;
    const medCatId = categoryMap.get("ঔষধ ও ভ্যাকসিন (Medicine)")!;
    const bagUnitId = unitMap.get("বস্তা (Bag)")!;
    const pcsUnitId = unitMap.get("পিস (Pcs)")!;
    const bottleUnitId = unitMap.get("বোতল (Bottle)")!;

    const layerFeed = await prisma.products.create({
      data: {
        product_name: "সিপি লেয়ার ফিড ৫১০ (৫০ কেজি)",
        product_code: ["CP-LAYER-510"],
        quantity: "120",
        cost_price: "3050.00",
        sell_price: "3200.00",
        status: "active",
        brand_id: cpBrandId,
        category_id: poultryFeedCatId,
        unit_id: bagUnitId,
        user_id: adminUser.id,
      },
    });
    await prisma.feed_products.create({
      data: {
        product_id: layerFeed.id,
        feed_type: "Layer Mash / Pellet",
        target_type: "POULTRY",
        bag_weight_kg: new Prisma.Decimal("50.00"),
        manufacturer: "CP Bangladesh Co. Ltd.",
        user_id: adminUser.id,
      },
    });

    const broilerFeed = await prisma.products.create({
      data: {
        product_name: "সিপি ব্রয়লার স্টার্টার ৫১১ (৫০ কেজি)",
        product_code: ["CP-BROILER-511"],
        quantity: "80",
        cost_price: "3150.00",
        sell_price: "3320.00",
        status: "active",
        brand_id: cpBrandId,
        category_id: poultryFeedCatId,
        unit_id: bagUnitId,
        user_id: adminUser.id,
      },
    });
    await prisma.feed_products.create({
      data: {
        product_id: broilerFeed.id,
        feed_type: "Broiler Starter",
        target_type: "POULTRY",
        bag_weight_kg: new Prisma.Decimal("50.00"),
        manufacturer: "CP Bangladesh Co. Ltd.",
        user_id: adminUser.id,
      },
    });

    const fishFeed = await prisma.products.create({
      data: {
        product_name: "সিপি ফ্লোটিং ফিশ ফিড (২৫ কেজি)",
        product_code: ["CP-FISH-25"],
        quantity: "25",
        cost_price: "1650.00",
        sell_price: "1800.00",
        status: "active",
        brand_id: cpBrandId,
        category_id: fishFeedCatId,
        unit_id: bagUnitId,
        user_id: adminUser.id,
      },
    });
    await prisma.feed_products.create({
      data: {
        product_id: fishFeed.id,
        feed_type: "Floating Fish Feed",
        target_type: "FISH",
        bag_weight_kg: new Prisma.Decimal("25.00"),
        manufacturer: "CP Bangladesh Co. Ltd.",
        user_id: adminUser.id,
      },
    });

    // Unified Egg Master Product + 2nd Grade B Egg Product
    await prisma.products.createMany({
      data: [
        {
          product_name: "বড় ডিম (লাল / খামার ও বিনিময় স্টক)",
          product_code: ["EGG-UNIFIED"],
          quantity: "6000",
          cost_price: "8.80",
          sell_price: "9.55",
          status: "active",
          brand_id: genBrandId,
          category_id: eggCatId,
          unit_id: pcsUnitId,
          surface_finish: "EGG_UNIFIED",
          img_url: "/images/products/egg-large.svg",
          user_id: adminUser.id,
        },
        {
          product_name: "ছোট / সাদা ডিম (Grade B - খামার স্টক)",
          product_code: ["EGG-GRADE-B"],
          quantity: "1500",
          cost_price: "8.10",
          sell_price: "8.80",
          status: "active",
          brand_id: genBrandId,
          category_id: eggCatId,
          unit_id: pcsUnitId,
          surface_finish: "EGG_GRADE:SMALL",
          img_url: "/images/products/egg-small.svg",
          user_id: adminUser.id,
        },
      ],
    });

    // Veterinary Medicine Products
    await prisma.products.createMany({
      data: [
        {
          product_name: "নেক্রোসিন-ভেট (Necrocin-Vet 100ml)",
          product_code: ["MED-NECRO-100"],
          quantity: "40",
          cost_price: "280.00",
          sell_price: "340.00",
          status: "active",
          brand_id: genBrandId,
          category_id: medCatId,
          unit_id: bottleUnitId,
          user_id: adminUser.id,
        },
        {
          product_name: "ভিটামিন এডি৩ই প্লাস (100ml)",
          product_code: ["MED-AD3E-100"],
          quantity: "50",
          cost_price: "180.00",
          sell_price: "230.00",
          status: "active",
          brand_id: genBrandId,
          category_id: medCatId,
          unit_id: bottleUnitId,
          user_id: adminUser.id,
        },
      ],
    });
  }

  // 12b. Ensure 2 Corn (ভুট্টা) starter products exist (Cash-Only, No Exchange)
  const cornCatId = categoryMap.get("ভুট্টা (Corn)")!;
  const bagUnitForCorn = unitMap.get("বস্তা (Bag)")!;
  const genBrandForCorn = brandMap.get("General")!;
  const cornSeeds = [
    {
      product_name: "ভুট্টা দানাদার (৫০ কেজি বস্তা)",
      product_code: ["CORN-50KG"],
      quantity: "60",
      cost_price: "1550.00",
      sell_price: "1700.00",
    },
    {
      product_name: "ভাঙ্গা ভুট্টা (৫০ কেজি বস্তা)",
      product_code: ["CORN-CRUSH-50KG"],
      quantity: "40",
      cost_price: "1620.00",
      sell_price: "1780.00",
    },
  ];
  for (const cs of cornSeeds) {
    const existing = await prisma.products.findFirst({ where: { product_name: cs.product_name } });
    if (!existing) {
      await prisma.products.create({
        data: {
          product_name: cs.product_name,
          product_code: cs.product_code,
          quantity: cs.quantity,
          cost_price: cs.cost_price,
          sell_price: cs.sell_price,
          status: "active",
          brand_id: genBrandForCorn,
          category_id: cornCatId,
          unit_id: bagUnitForCorn,
          user_id: adminUser.id,
        },
      });
    }
  }

  // 13. Starter Own Poultry Farm (3,000+ own laying hens) + Day-Old Chick Trading Batch
  const flockCount = await prisma.poultry_flocks.count();
  if (flockCount === 0) {
    const past200Days = new Date();
    past200Days.setDate(past200Days.getDate() - 200);
    const past180Days = new Date();
    past180Days.setDate(past180Days.getDate() - 180);

    await prisma.poultry_flocks.createMany({
      data: [
        {
          flock_code: "OWN-SHED-01",
          shed_name: "নিজস্ব লেয়ার শেড ১",
          breed: "লেয়ার (হাই-লাইন ব্রাউন)",
          flock_purpose: "OWN_LAYER",
          initial_chicks_count: 1650,
          current_birds_count: 1600,
          cost_price_per_bird: new Prisma.Decimal("55.00"),
          sell_price_per_bird: new Prisma.Decimal("350.00"),
          housing_date: past200Days,
          status: "ACTIVE",
          note: "নিজস্ব ডিম পাড়া মুরগি | খাবার: 120g/দিন",
          user_id: adminUser.id,
        },
        {
          flock_code: "OWN-SHED-02",
          shed_name: "নিজস্ব লেয়ার শেড ২",
          breed: "লেয়ার (ব্রাউন)",
          flock_purpose: "OWN_LAYER",
          initial_chicks_count: 1600,
          current_birds_count: 1550,
          cost_price_per_bird: new Prisma.Decimal("55.00"),
          sell_price_per_bird: new Prisma.Decimal("350.00"),
          housing_date: past180Days,
          status: "ACTIVE",
          note: "নিজস্ব ডিম পাড়া মুরগি | খাবার: 120g/দিন",
          user_id: adminUser.id,
        },
        {
          flock_code: "CHICK-TRD-01",
          shed_name: "বাচ্চা বিক্রয় স্টক (১ দিনের বাচ্চা)",
          breed: "সিপি লেয়ার বাচ্চা (১ দিন)",
          flock_purpose: "CHICK_TRADING",
          initial_chicks_count: 1000,
          current_birds_count: 1000,
          cost_price_per_bird: new Prisma.Decimal("48.00"),
          sell_price_per_bird: new Prisma.Decimal("58.00"),
          housing_date: new Date(),
          status: "ACTIVE",
          note: "বিক্রয়ের জন্য ক্রয়কৃত ১ দিনের মুরগির বাচ্চা | দর: 48",
          user_id: adminUser.id,
        },
        {
          flock_code: "CHICK-TRD-02",
          shed_name: "ব্রয়লার বাচ্চা স্টক (১ দিনের বাচ্চা)",
          breed: "কব-৫০০ ব্রয়লার বাচ্চা (১ দিন)",
          flock_purpose: "CHICK_TRADING",
          initial_chicks_count: 800,
          current_birds_count: 800,
          cost_price_per_bird: new Prisma.Decimal("42.00"),
          sell_price_per_bird: new Prisma.Decimal("52.00"),
          housing_date: new Date(),
          status: "ACTIVE",
          note: "বিক্রয়ের জন্য ক্রয়কৃত ১ দিনের ব্রয়লার বাচ্চা | দর: 42",
          user_id: adminUser.id,
        },
      ],
    });
  }

  // 14. Starter Own Vehicles, Drivers & Loaders
  const vehicleCount = await prisma.vehicles.count();
  if (vehicleCount === 0) {
    const driver1 = await prisma.vehicle_staff.create({
      data: {
        name: "মোঃ রফিকুল ইসলাম",
        mobile: "01715-111222",
        staff_role: "DRIVER",
        license_no: "PAB-DL-4821",
        monthly_salary: new Prisma.Decimal("15000.00"),
        per_trip_rate: new Prisma.Decimal("300.00"),
        status: "ACTIVE",
        user_id: adminUser.id,
      },
    });
    const driver2 = await prisma.vehicle_staff.create({
      data: {
        name: "মোঃ সুমন মিয়া",
        mobile: "01715-333444",
        staff_role: "DRIVER",
        license_no: "PAB-DL-5910",
        monthly_salary: new Prisma.Decimal("13000.00"),
        per_trip_rate: new Prisma.Decimal("250.00"),
        status: "ACTIVE",
        user_id: adminUser.id,
      },
    });
    await prisma.vehicle_staff.createMany({
      data: [
        {
          name: "মোঃ ইমরান",
          mobile: "01718-555666",
          staff_role: "LOADER",
          per_trip_rate: new Prisma.Decimal("250.00"),
          status: "ACTIVE",
          user_id: adminUser.id,
        },
        {
          name: "মোঃ রাশেদ",
          mobile: "01718-777888",
          staff_role: "LOADER",
          per_trip_rate: new Prisma.Decimal("200.00"),
          status: "ACTIVE",
          user_id: adminUser.id,
        },
      ],
    });

    await prisma.vehicles.createMany({
      data: [
        {
          vehicle_no: "পাবনা-ন-১১-৪৫১২",
          vehicle_name: "টাটা ১.৫ টন পিকআপ (বড় গাড়ি)",
          vehicle_type: "PICKUP",
          capacity_info: "৬০ বস্তা ফিড / ৩ টন",
          default_driver_id: driver1.id,
          status: "ACTIVE",
          user_id: adminUser.id,
        },
        {
          vehicle_no: "পাবনা-ট-১১-২২৮৯",
          vehicle_name: "মাহিন্দ্রা পিকআপ ভ্যান (ছোট গাড়ি)",
          vehicle_type: "VAN",
          capacity_info: "৩৫ বস্তা ফিড / ডিম পরিবহন",
          default_driver_id: driver2.id,
          status: "ACTIVE",
          user_id: adminUser.id,
        },
      ],
    });
  }

  console.log("IH Poultry Feeds seed completed successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
