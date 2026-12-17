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

export const dynamic = "force-dynamic";

// GET: All Suppliers (Newest first, with Closed Supplier status)
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim().toLowerCase();
    const statusParam = searchParams.get("status")?.trim().toUpperCase();

    const suppliers = await prisma.suppliers.findMany({
      orderBy: { id: "desc" },
      include: {
        purchases: {
          select: {
            id: true,
            grand_subtotal: true,
            paid_amount: true,
            due_amount: true,
          },
        },
      },
    });

    const metaMap = await fetchPartyDueMetaMap(
      "SUPPLIER",
      suppliers.map((s) => Number(s.id))
    );

    let formatted = suppliers.map((s: any) => {
      const payableDue = parseFloat(s.purchase_payable_amount || "0") || 0;
      const meta = metaMap.get(Number(s.id));
      const creditLimit = meta?.creditLimit ?? Number(s.credit_limit || BRAND.DEFAULT_DUE_LIMIT);
      const totalPurchases = s.purchases.length;
      const inferredStatus =
        s.supplier_status ||
        (String(s.note || "").includes("[CLOSED]") ? "CLOSED" : "ACTIVE");
      const dueStartDateStr = meta?.dueStartDate || null;
      const dueEndDateStr = meta?.dueEndDate || null;
      const schedule = buildPartyDueSummary(payableDue, meta);
      return {
        id: Number(s.id),
        supplier_id: s.supplier_id,
        name: s.name,
        company: s.company,
        mobile: s.mobile,
        address: s.address,
        email: s.email,
        img_url: s.img_url,
        purchase_payable_amount: payableDue,
        credit_limit: creditLimit,
        remaining_credit_limit: Number(Math.max(0, creditLimit - payableDue).toFixed(2)),
        is_over_limit: payableDue >= creditLimit && payableDue > 0,
        due_start_date: dueStartDateStr,
        due_end_date: dueEndDateStr,
        due_installments: meta?.installments || [],
        due_schedule: schedule,
        is_due_overdue: schedule.isOverdue,
        status: s.status || "active",
        supplier_status: inferredStatus,
        closed_at: s.closed_at || null,
        note: s.note || "",
        total_purchases: totalPurchases,
        created_at: s.created_at,
      };
    });

    if (statusParam === "ACTIVE" || statusParam === "CLOSED") {
      formatted = formatted.filter((s) => s.supplier_status === statusParam);
    }

    if (search) {
      formatted = formatted.filter(
        (s) =>
          s.name.toLowerCase().includes(search) ||
          s.company.toLowerCase().includes(search) ||
          s.mobile.includes(search) ||
          s.supplier_id.toLowerCase().includes(search)
      );
    }

    return NextResponse.json({
      status: "success",
      data: formatted,
    });
  } catch (error: any) {
    console.error("Suppliers GET Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to load suppliers" },
      { status: 500 }
    );
  }
}

// POST: Create Supplier
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthUser(req);
    const fallbackUser = await prisma.users.findFirst({ select: { id: true } });
    const userId = user?.id || (fallbackUser ? Number(fallbackUser.id) : 7);

    const body = await req.json();
    const {
      name,
      company,
      mobile,
      address,
      email,
      purchase_payable_amount,
      credit_limit,
      due_start_date,
      due_end_date,
      due_installments,
      status,
      supplier_status,
      note,
    } = body;

    const effLimit =
      credit_limit !== undefined && Number(credit_limit) > 0
        ? Number(credit_limit)
        : BRAND.DEFAULT_DUE_LIMIT;

    const effStatus = String(supplier_status || "ACTIVE").toUpperCase() === "CLOSED" ? "CLOSED" : "ACTIVE";
    const effCompany = (company || "").trim() || (effStatus === "CLOSED" ? String(name || "").trim() : "");

    if (!name || !effCompany || !mobile) {
      return NextResponse.json(
        { status: "fail", message: "Supplier name, company, and mobile number are required" },
        { status: 400 }
      );
    }

    // Auto-generate Supplier ID: SUPP-XXXX
    const lastSupplier = await prisma.suppliers.findFirst({
      orderBy: { id: "desc" },
      select: { id: true, supplier_id: true },
    });

    let nextNumber = 1;
    if (lastSupplier && lastSupplier.supplier_id) {
      const match = lastSupplier.supplier_id.match(/(\d+)$/);
      if (match) {
        nextNumber = parseInt(match[1], 10) + 1;
      } else {
        nextNumber = Number(lastSupplier.id) + 1;
      }
    }

    const generatedSupplierId = `SUPP-${String(nextNumber).padStart(4, "0")}`;

    let newSupplier: any;
    const baseSupplierData: any = {
      supplier_id: generatedSupplierId,
      name: name.trim(),
      company: effCompany,
      mobile: mobile.trim(),
      address: (address || "").trim(),
      email: email ? email.trim() : null,
      purchase_payable_amount: String(purchase_payable_amount || "0"),
      status: status || "active",
      note:
        effStatus === "CLOSED" && !String(note || "").includes("[CLOSED]")
          ? `[CLOSED] ${note ? String(note).trim() : ""}`.trim()
          : note
          ? String(note).trim()
          : null,
      user_id: BigInt(userId),
    };

    try {
      newSupplier = await prisma.suppliers.create({
        data: {
          ...baseSupplierData,
          supplier_status: effStatus,
          closed_at: effStatus === "CLOSED" ? new Date() : null,
        },
      });
    } catch {
      newSupplier = await prisma.suppliers.create({
        data: baseSupplierData,
      });
    }

    await savePartyDueSettings({
      partyType: "SUPPLIER",
      partyId: Number(newSupplier.id),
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
        module: "Suppliers",
        entityId: String(newSupplier.id),
        description: `Created ${effStatus} supplier "${newSupplier.name}" (${newSupplier.company || "-"}, ${generatedSupplierId}, Mobile: ${newSupplier.mobile}, Initial Payable: ৳ ${newSupplier.purchase_payable_amount || 0})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Supplier created successfully",
      data: {
        ...newSupplier,
        id: Number(newSupplier.id),
        user_id: Number(newSupplier.user_id),
        purchase_payable_amount: parseFloat(newSupplier.purchase_payable_amount || "0"),
        supplier_status: newSupplier.supplier_status,
        note: newSupplier.note || "",
      },
    });

  } catch (error: any) {
    console.error("Supplier Create Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to create supplier" },
      { status: 500 }
    );
  }
}
