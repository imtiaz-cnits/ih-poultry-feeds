import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isPublicCustomerRecord } from "@/lib/public-customer-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const invoiceId = searchParams.get("id");

    const includeObj = {
      customers: true,
      users: true,
      order_details: {
        include: {
          products: { include: { units: true, categories: true } },
        },
      },
      order_payment_details: {
        orderBy: { id: "desc" as const },
        take: 1,
      },
      vehicle_trips: {
        include: {
          vehicles: { select: { vehicle_no: true, vehicle_name: true } },
          driver: { select: { name: true, mobile: true } },
        },
      },
    };

    const order: any = invoiceId
      ? await prisma.orders.findUnique({ where: { id: BigInt(invoiceId) }, include: includeObj })
      : await prisma.orders.findFirst({ orderBy: { id: "desc" }, include: includeObj });

    if (!order) {
      return NextResponse.json({ status: "error", message: "Order not found" }, { status: 404 });
    }

    const movements = await prisma.stock_movements.findMany({
      where: {
        OR: [
          { reference_type: "ORDER", reference_id: order.id },
          { reference_no: order.order_no || "" },
        ],
      },
      orderBy: { id: "asc" },
    });

    const customer = order.customers || {
      customer_name: "নগদ কাস্টমার",
      mobile: "N/A",
      address_details: "",
      previous_due_amount: "0",
    };

    const latestPayment = order.order_payment_details?.[0];
    const mappedTrips = (order.vehicle_trips || []).map((t: any) => ({
      trip_no: t.trip_no,
      vehicle_no: t.vehicles?.vehicle_no || "—",
      vehicle_name: t.vehicles?.vehicle_name || "—",
      driver_name: t.driver_name || t.driver?.name || "—",
      driver_mobile: t.driver_mobile || t.driver?.mobile || "",
      loader_names: t.loader_names || "—",
      destination: t.destination,
      delivery_charge: Number(t.delivery_charge || 0),
      charge_paid_by: t.charge_paid_by,
    }));
    const trip = mappedTrips[0] || null;

    const usedMovementIds = new Set<bigint>();
    const details = order.order_details.map((d: any) => {
      const mv = movements.find(
        (m) => !usedMovementIds.has(m.id) && Number(m.product_id) === Number(d.product_id)
      );
      if (mv) usedMovementIds.add(mv.id);
      const noteStr = mv?.note || "";
      const unitMatch = noteStr.match(/\[UNIT:([^\]]+)\]/);
      const gradeMatch = noteStr.match(/\[EGG_GRADE:([^\]]+)\]/);
      const pcsMatch = noteStr.match(/\[PIECES:(\d+)\]/);
      const nameMatch = noteStr.match(/\[NAME:([^\]]+)\]/);
      const qtyLabelMatch = noteStr.match(/\[QTY_LABEL:([^\]]+)\]/);
      const isPublicItem = noteStr.includes("[PUBLIC_RETAIL]") || d.products?.surface_finish === "PUBLIC_RETAIL";
      const qty = parseFloat(d.quantity || "0");
      const price = parseFloat(d.selling_price || d.price || "0");

      return {
        product_name: gradeMatch ? gradeMatch[1] : nameMatch ? nameMatch[1] : d.products?.product_name || "N/A",
        is_public_item: isPublicItem,
        qty_label: qtyLabelMatch ? qtyLabelMatch[1] : null,
        unit: unitMatch ? unitMatch[1] : d.products?.units?.unit_name || "Pcs",
        category: isPublicItem ? "খুচরা / পাবলিক" : d.products?.categories?.category_name || null,
        pieces_total: pcsMatch ? parseInt(pcsMatch[1], 10) : null,
        quantity: qty,
        price,
        total: price * qty,
      };
    });

    const isPublicCust = order.customers ? isPublicCustomerRecord(order.customers) : false;
    const liveCustomerDue = Math.max(0, parseFloat(order.customers?.previous_due_amount || "0") || 0);
    const orderDueNum = Math.max(0, Number(order.due_amount || 0));
    const snapshotPrevDue = Math.max(0, Number(order.previous_due_amount || 0));
    const effectivePrevDue = isPublicCust
      ? 0
      : Number(Math.max(0, Math.min(snapshotPrevDue, Math.max(0, liveCustomerDue - orderDueNum))).toFixed(2));

    const rows = {
      id: Number(order.id),
      order_no: order.order_no,
      invoice_date: order.invoice_date
        ? new Date(order.invoice_date).toLocaleDateString("en-GB")
        : new Date(order.created_at).toLocaleDateString("en-GB"),
      order_note: order.order_note,
      sub_total: Number(order.sub_total || 0),
      discount_amount: Number(order.discount_amount || 0),
      delivery_charge: Number(order.delivery_charge || 0),
      delivery_charge_payer: order.delivery_charge_payer || "CUSTOMER",
      office_delivery_charge: Number(order.office_delivery_charge || 0),
      return_adjustment_amount: Number(order.return_adjustment_amount || 0),
      paid_amount: Number(order.paid_amount || 0),
      due_amount: orderDueNum,
      previous_due_amount: effectivePrevDue,
      payment_method: latestPayment?.payment_method || "Cash",
      transaction_id: latestPayment?.transaction_id || null,
      vehicle_trip: trip,
      vehicle_trips: mappedTrips,
      customer: {
        customer_name: customer.customer_name,
        mobile: customer.mobile,
        address_details: customer.address_details || "",
      },
      cashier: order.users?.name || "Admin",
      details,
    };

    return NextResponse.json({ status: "success", rows });
  } catch (error: any) {
    console.error("Print Receipt Error:", error);
    return NextResponse.json({ status: "error", message: error?.message }, { status: 500 });
  }
}
