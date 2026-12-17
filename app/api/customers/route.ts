import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { getAuthUser } from "@/lib/auth";
import { recordActivity } from "@/lib/audit-service";
import { BRAND } from "@/lib/brand";
import {
  buildPartyDueSummary,
  fetchPartyDueMetaMap,
  savePartyDueSettings,
} from "@/lib/due-schedule-service";
import {
  getOrCreatePublicCustomer,
  isPublicCustomerRecord,
} from "@/lib/public-customer-service";

export const dynamic = "force-dynamic";

// GET: All Customers (Newest first, with Closed Customer status & 15 Lakh credit limit)
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim().toLowerCase();
    const statusParam = searchParams.get("status")?.trim().toUpperCase();
    const includePublic = searchParams.get("include_public") === "1";

    // Ensure fixed Public Customer exists when requested by Sales Portal
    if (includePublic) {
      try {
        await getOrCreatePublicCustomer();
      } catch {}
    }

    const customers = await prisma.customers.findMany({
      where:
        statusParam === "ACTIVE"
          ? includePublic
            ? { customer_status: { in: ["ACTIVE", "PUBLIC"] } }
            : { customer_status: "ACTIVE" }
          : statusParam === "CLOSED"
          ? { customer_status: "CLOSED" }
          : undefined,
      orderBy: { id: "desc" },
    });

    const visibleCustomers = includePublic
      ? customers
      : customers.filter((c) => !isPublicCustomerRecord(c));

    const metaMap = await fetchPartyDueMetaMap(
      "CUSTOMER",
      visibleCustomers.map((c) => Number(c.id))
    );

    let formatted = visibleCustomers.map((c) => {
      const due = parseFloat(c.previous_due_amount || "0") || 0;
      const meta = metaMap.get(Number(c.id));
      const creditLimit = meta?.creditLimit ?? Number(c.credit_limit || BRAND.DEFAULT_DUE_LIMIT);
      const dueStartDateStr = meta?.dueStartDate || null;
      const dueEndDateStr = meta?.dueEndDate || null;
      const isPub = isPublicCustomerRecord(c);
      const schedule = isPub
        ? buildPartyDueSummary(0, null)
        : buildPartyDueSummary(due, meta);
      return {
        ...c,
        id: Number(c.id),
        user_id: Number(c.user_id),
        previous_due_amount: due,
        customer_status: isPub ? "PUBLIC" : c.customer_status || "ACTIVE",
        is_public: isPub,
        credit_limit: creditLimit,
        remaining_credit_limit: Number(Math.max(0, creditLimit - due).toFixed(2)),
        is_over_limit: !isPub && due >= creditLimit && due > 0,
        due_start_date: dueStartDateStr,
        due_end_date: dueEndDateStr,
        due_installments: meta?.installments || [],
        due_schedule: schedule,
        is_due_overdue: !isPub && schedule.isOverdue,
        note: c.note || "",
      };
    });

    if (includePublic) {
      // Pin fixed Public Customer at the top of Sales Portal dropdown
      formatted.sort((a, b) => (a.is_public === b.is_public ? 0 : a.is_public ? -1 : 1));
    }

    if (search) {
      formatted = formatted.filter(
        (c) =>
          c.customer_name.toLowerCase().includes(search) ||
          c.mobile.includes(search) ||
          c.customer_id.toLowerCase().includes(search)
      );
    }

    return NextResponse.json({
      status: "success",
      data: formatted,
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to load customers" },
      { status: 500 }
    );
  }
}

// POST: Create Customer (Auto generate CUST-XXXX)
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthUser(req);
    const fallbackUser = await prisma.users.findFirst({ select: { id: true } });
    const userId = user?.id || (fallbackUser ? Number(fallbackUser.id) : 7);

    const body = await req.json();
    const {
      customer_name,
      mobile,
      address_details,
      email,
      nid,
      previous_due_amount,
      customer_status,
      credit_limit,
      due_start_date,
      due_end_date,
      due_installments,
      note,
    } = body;

    if (!customer_name || !mobile) {
      return NextResponse.json(
        { status: "fail", message: "Customer name and mobile number are required" },
        { status: 400 }
      );
    }

    const effStatus = String(customer_status || "ACTIVE").toUpperCase() === "CLOSED" ? "CLOSED" : "ACTIVE";
    const effLimit =
      credit_limit !== undefined && Number(credit_limit) > 0
        ? Number(credit_limit)
        : BRAND.DEFAULT_DUE_LIMIT;

    // Auto-generate customer ID: CUST-XXXX
    const lastCustomer = await prisma.customers.findFirst({
      orderBy: { id: "desc" },
      select: { id: true, customer_id: true },
    });

    let nextNumber = 1;
    if (lastCustomer && lastCustomer.customer_id) {
      const match = lastCustomer.customer_id.match(/(\d+)$/);
      if (match) {
        nextNumber = parseInt(match[1], 10) + 1;
      } else {
        nextNumber = Number(lastCustomer.id) + 1;
      }
    }

    const generatedCustomerId = `CUST-${String(nextNumber).padStart(4, "0")}`;

    const newCustomer = await prisma.customers.create({
      data: {
        customer_id: generatedCustomerId,
        customer_name: customer_name.trim(),
        mobile: mobile.trim(),
        address_details: address_details || null,
        email: email || null,
        nid: nid || null,
        previous_due_amount: String(previous_due_amount || "0"),
        customer_status: effStatus,
        credit_limit: new Prisma.Decimal(effLimit.toFixed(2)),
        closed_at: effStatus === "CLOSED" ? new Date() : null,
        note: note ? String(note).trim() : null,
        user_id: BigInt(userId),
      },
    });

    await savePartyDueSettings({
      partyType: "CUSTOMER",
      partyId: Number(newCustomer.id),
      creditLimit: effLimit,
      dueStartDate: due_start_date || null,
      dueEndDate: due_end_date || null,
      installments: Array.isArray(due_installments) ? due_installments : undefined,
    });

    try {
      await recordActivity({
        req,
        userId,
        action: "CREATE",
        module: "Customers",
        entityId: String(newCustomer.id),
        description: `Created ${effStatus} customer "${newCustomer.customer_name}" (${generatedCustomerId}, Mobile: ${newCustomer.mobile}, Initial Due: ৳ ${newCustomer.previous_due_amount || 0})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Customer created successfully",
      customer: {
        ...newCustomer,
        id: Number(newCustomer.id),
        user_id: Number(newCustomer.user_id),
        previous_due_amount: parseFloat(newCustomer.previous_due_amount || "0"),
        customer_status: newCustomer.customer_status,
        credit_limit: Number(newCustomer.credit_limit || BRAND.DEFAULT_DUE_LIMIT),
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to create customer" },
      { status: 500 }
    );
  }
}
