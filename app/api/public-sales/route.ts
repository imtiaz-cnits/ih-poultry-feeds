import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getOrCreatePublicCustomer } from "@/lib/public-customer-service";
import { formatUnitBangla } from "@/lib/tiles-calculator";

export const dynamic = "force-dynamic";

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * GET /api/public-sales?date=YYYY-MM-DD&search=...
 * Returns all normal Cash Memos / Invoices sold under the fixed Public Customer
 * for the selected date (defaults to Today; supports viewing any previous day from calendar).
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const dateParam = (searchParams.get("date") || "").trim() || getLocalTodayIso();
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const publicCustomer = await getOrCreatePublicCustomer(authResult.user.id);

    const [y, m, d] = dateParam.split("-").map(Number);
    const utcDate = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0, 0));
    const dayStart = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
    const dayEnd = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);

    const orders = await prisma.orders.findMany({
      where: {
        customer_id: publicCustomer.id,
        OR: [
          { invoice_date: utcDate },
          { invoice_date: null, created_at: { gte: dayStart, lte: dayEnd } },
        ],
      },
      orderBy: { id: "desc" },
      include: {
        order_details: {
          include: {
            products: {
              include: {
                units: { select: { unit_name: true } },
              },
            },
          },
        },
        order_payment_details: {
          orderBy: { id: "desc" },
          take: 1,
        },
      },
    });

    const formattedOrders = orders
      .map((o) => {
        const lines = o.order_details.map((od) => {
          const qty = parseFloat(od.quantity || "0") || 0;
          const sellPrice = parseFloat(od.selling_price || "0") || 0;
          return {
            id: Number(od.id),
            product_id: Number(od.product_id),
            product_name: od.products?.product_name || "পণ্য",
            unit: formatUnitBangla(od.products?.units?.unit_name || "পিস"),
            quantity: qty,
            unit_price: sellPrice,
            line_total: Number((qty * sellPrice).toFixed(2)),
          };
        });
        const subTotal = Number(o.sub_total || 0);
        const paid = Number(o.paid_amount || 0);
        const due = Number(o.due_amount || 0);
        const discount = Number(o.discount_amount || 0);
        const delivery = Number(o.delivery_charge || 0);
        return {
          id: Number(o.id),
          order_no: o.order_no || `IH-${o.id}`,
          date: dateParam,
          created_at: o.created_at.toISOString(),
          sub_total: subTotal,
          discount_amount: discount,
          delivery_charge: delivery,
          paid_amount: paid,
          due_amount: due,
          payment_method: o.order_payment_details?.[0]?.payment_method || "Cash",
          note: o.order_note || "",
          items: lines,
          items_summary: lines
            .map((it) => `${it.product_name} (${it.quantity} ${it.unit})`)
            .join(", "),
        };
      })
      .filter((ord) => {
        if (!search) return true;
        return (
          ord.order_no.toLowerCase().includes(search) ||
          ord.items_summary.toLowerCase().includes(search) ||
          ord.payment_method.toLowerCase().includes(search) ||
          ord.note.toLowerCase().includes(search)
        );
      });

    const totalSales = Number(
      formattedOrders.reduce((s, o) => s + o.sub_total, 0).toFixed(2)
    );
    const totalPaid = Number(
      formattedOrders.reduce((s, o) => s + o.paid_amount, 0).toFixed(2)
    );
    const totalDue = Number(
      formattedOrders.reduce((s, o) => s + o.due_amount, 0).toFixed(2)
    );
    const totalItemsCount = formattedOrders.reduce((s, o) => s + o.items.length, 0);

    return NextResponse.json({
      status: "success",
      data: {
        date: dateParam,
        public_customer: {
          id: Number(publicCustomer.id),
          customer_id: publicCustomer.customer_id,
          customer_name: publicCustomer.customer_name,
          mobile: publicCustomer.mobile,
        },
        summary: {
          total_memos: formattedOrders.length,
          total_items: totalItemsCount,
          total_sales: totalSales,
          total_paid: totalPaid,
          total_due: totalDue,
        },
        orders: formattedOrders,
      },
    });
  } catch (error: any) {
    console.error("Public Sales GET Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "পাবলিক বিক্রয় তালিকা লোড ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}
