import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { getAccountByPaymentMethod } from "@/lib/financial-service";
import { logAudit, recordActivity } from "@/lib/audit-service";
import { isPublicCustomerRecord } from "@/lib/public-customer-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const orderId = BigInt(id);

    const order = await prisma.orders.findUnique({
      where: { id: orderId },
      include: {
        customers: true,
        order_details: {
          include: {
            products: {
              include: {
                units: true,
                categories: true,
              },
            },
          },
        },
        order_payment_details: true,
        vehicle_trips: {
          include: {
            vehicles: { select: { vehicle_no: true, vehicle_name: true } },
            driver: { select: { name: true, mobile: true } },
          },
        },
        challans: {
          select: {
            id: true,
            challan_no: true,
            challan_date: true,
            status: true,
          },
        },
        users: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ status: "fail", message: "Invoice not found" }, { status: 404 });
    }

    // Fetch stock_movements for this order to recover exact sold unit & egg grade label per line item
    const movements = await prisma.stock_movements.findMany({
      where: {
        OR: [
          { reference_type: "ORDER", reference_id: order.id },
          { reference_no: order.order_no || "" },
        ],
      },
      orderBy: { id: "asc" },
    });

    const subTotal = Number(order.sub_total || 0);
    const delivery = Number(order.delivery_charge || 0);
    const officeDelivery = Number(order.office_delivery_charge || 0);
    const deliveryPayer = order.delivery_charge_payer || "CUSTOMER";
    const discount = Number(order.discount_amount || 0);
    const returnAdj = Number(order.return_adjustment_amount || 0);
    const netPayable = Math.max(0, subTotal + delivery - (discount + returnAdj));
    const paid = Number(order.paid_amount || 0);
    const due = Number(order.due_amount || 0);
    const isPublicCust = order.customers ? isPublicCustomerRecord(order.customers) : false;
    const liveCustomerDue = Math.max(0, parseFloat(order.customers?.previous_due_amount || "0") || 0);
    const snapshotPrevDue = Math.max(0, Number(order.previous_due_amount || 0));
    // Reconcile stale previous_due snapshot whenever due was later paid off from customer profile (and always 0 for standalone Public Customer counter sales)
    const effectivePrevDue = isPublicCust
      ? 0
      : Number(Math.max(0, Math.min(snapshotPrevDue, Math.max(0, liveCustomerDue - due))).toFixed(2));
    const mappedTrips = (order.vehicle_trips || []).map((t) => ({
      id: Number(t.id),
      trip_no: t.trip_no,
      vehicle_no: t.vehicles?.vehicle_no || "—",
      vehicle_name: t.vehicles?.vehicle_name || "—",
      driver_name: t.driver_name || t.driver?.name || "—",
      driver_mobile: t.driver_mobile || t.driver?.mobile || "",
      loader_names: t.loader_names || "—",
      destination: t.destination,
      delivery_charge: Number(t.delivery_charge || 0),
      charge_paid_by: t.charge_paid_by,
      loading_cost: Number(t.loading_cost || 0),
    }));
    const trip = mappedTrips[0] || null;

    return NextResponse.json({
      status: "success",
      data: {
        id: Number(order.id),
        order_no: order.order_no,
        invoice_date: order.invoice_date ? order.invoice_date.toISOString().split("T")[0] : null,
        created_at: order.created_at,
        order_note: order.order_note,
        sub_total: subTotal,
        delivery_charge: delivery,
        delivery_charge_payer: deliveryPayer,
        office_delivery_charge: officeDelivery,
        discount_amount: discount,
        return_adjustment_amount: returnAdj,
        net_payable: netPayable,
        paid_amount: paid,
        due_amount: due,
        previous_due_amount: effectivePrevDue,
        challan_status: order.challan_status || "NOT_REQUIRED",
        has_challan: !!order.challans,
        vehicle_trip: trip,
        vehicle_trips: mappedTrips,
        challan: order.challans
          ? {
              id: Number(order.challans.id),
              challan_no: order.challans.challan_no,
              challan_date: order.challans.challan_date,
              status: order.challans.status,
            }
          : null,
        cashier: order.users?.name || "Admin",
        customer: order.customers
          ? {
              id: Number(order.customers.id),
              customer_id: order.customers.customer_id,
              customer_name: order.customers.customer_name,
              mobile: order.customers.mobile,
              address_details: order.customers.address_details,
              previous_due_amount: parseFloat(order.customers.previous_due_amount || "0"),
            }
          : null,
        details: (() => {
          const usedMovementIds = new Set<bigint>();
          return order.order_details.map((d) => {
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
          const sellPrice = parseFloat(d.selling_price || "0");
          const unit = unitMatch ? unitMatch[1] : d.products?.units?.unit_name || "Pcs";
          const displayName = gradeMatch
            ? gradeMatch[1]
            : nameMatch
            ? nameMatch[1]
            : d.products?.product_name || "N/A";

          return {
            id: Number(d.id),
            product_id: Number(d.product_id),
            product_name: displayName,
            is_public_item: isPublicItem,
            qty_label: qtyLabelMatch ? qtyLabelMatch[1] : null,
            grade: d.products?.grade || null,
            category: isPublicItem ? "খুচরা / পাবলিক" : d.products?.categories?.category_name || null,
            quantity: qty,
            pieces_total: pcsMatch ? parseInt(pcsMatch[1], 10) : null,
            price: parseFloat(d.price || "0"),
            selling_price: sellPrice,
            unit,
            line_total: sellPrice * qty,
          };
          });
        })(),
        payments: order.order_payment_details.map((pm) => ({
          id: Number(pm.id),
          paid_amount: Number(pm.paid_amount || 0),
          payment_method: pm.payment_method || "Cash",
          payment_status: pm.payment_status || "Paid",
          transaction_id: pm.transaction_id,
          date: pm.due_collection_date,
        })),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { id } = await params;
    const orderId = BigInt(id);

    const order = await prisma.orders.findUnique({
      where: { id: orderId },
      include: {
        customers: true,
        users: { select: { name: true, email: true } },
        order_details: {
          include: {
            products: {
              include: { units: true, categories: true },
            },
          },
        },
        order_payment_details: true,
        product_returns: true,
        vehicle_trips: true,
        challans: true,
      },
    });

    if (!order) {
      return NextResponse.json(
        { status: "fail", message: "ইনভয়েস বা মেমো পাওয়া যায়নি।" },
        { status: 404 }
      );
    }

    const orderNo = order.order_no || `IH-${order.id}`;
    const subTotal = Number(order.sub_total || 0);
    const delivery = Number(order.delivery_charge || 0);
    const discount = Number(order.discount_amount || 0);
    const returnAdj = Number(order.return_adjustment_amount || 0);
    const netPayable = Math.max(0, Number((subTotal + delivery - (discount + returnAdj)).toFixed(2)));
    const totalPaid = Number(order.paid_amount || 0);
    const dueAmount = Number(order.due_amount || 0);
    const paymentMethod = order.order_payment_details[0]?.payment_method || "Cash";

    const deletedSnapshot = {
      id: Number(order.id),
      order_no: orderNo,
      invoice_date: order.invoice_date ? order.invoice_date.toISOString().split("T")[0] : null,
      deleted_at: new Date().toISOString(),
      deleted_by_name: authResult.user.name || "Admin",
      customer_name: order.customers?.customer_name || "Walk-in Customer",
      sub_total: subTotal,
      delivery_charge: delivery,
      office_delivery_charge: Number(order.office_delivery_charge || 0),
      delivery_charge_payer: order.delivery_charge_payer,
      net_payable: netPayable,
      paid_amount: totalPaid,
      due_amount: dueAmount,
    };

    await prisma.$transaction(async (tx) => {
      const orderStockMovements = await tx.stock_movements.findMany({
        where: {
          movement_type: "SALE_OUTWARD",
          OR: [
            { reference_type: "ORDER", reference_id: order.id },
            { reference_no: orderNo },
          ],
        },
        orderBy: { id: "asc" },
      });

      const returnedQtyByProduct = new Map<number, number>();
      for (const ret of order.product_returns || []) {
        const pid = Number(ret.product_id);
        returnedQtyByProduct.set(pid, (returnedQtyByProduct.get(pid) || 0) + (parseFloat(String(ret.quantity || "0")) || 0));
      }

      // 1. Restore Stock (Eggs, Flocks/Chicks, Feed, Medicine, General)
      const restoredEggProductIds = new Set<number>();
      for (const d of order.order_details) {
        const prodId = Number(d.product_id);
        const prod = await tx.products.findUnique({
          where: { id: d.product_id },
          select: { id: true, quantity: true, surface_finish: true },
        });
        if (!prod) continue;

        const sf = prod.surface_finish || "";
        if (sf === "PUBLIC_RETAIL") {
          continue;
        }
        const rawLineQty = parseFloat(String(d.quantity || "0")) || 0;
        const alreadyReturned = returnedQtyByProduct.get(prodId) || 0;
        const matchingMoves = orderStockMovements.filter((m) => Number(m.product_id) === prodId);

        if (sf === "EGG_UNIFIED" || sf.startsWith("EGG_GRADE:") || sf === "EGG_BROKEN") {
          const primaryEggMove =
            matchingMoves.find((m) => (m.note || "").includes("ক্যাশ মেমো") || (m.note || "").includes("বিক্রয় মেমো")) ||
            matchingMoves[0];
          const piecesSold = primaryEggMove ? Number(primaryEggMove.quantity || 0) : rawLineQty;
          const netRestore = Math.max(0, piecesSold - alreadyReturned);
          if (netRestore > 0 && !restoredEggProductIds.has(prodId)) {
            const curQty = parseFloat(prod.quantity || "0") || 0;
            await tx.products.update({
              where: { id: prod.id },
              data: { quantity: String(Math.round(curQty + netRestore)) },
            });
            restoredEggProductIds.add(prodId);
          }
          continue;
        }

        if (sf.startsWith("FLOCK:")) {
          const fidStr = sf.slice(6).trim();
          const moveWithTag = matchingMoves.find((m) => /\[SOLD_PCS:(\d+)\]/.test(m.note || ""));
          const pcsMatch = moveWithTag?.note?.match(/\[SOLD_PCS:(\d+)\]/);
          const birdsSold = pcsMatch ? parseInt(pcsMatch[1], 10) : Math.round(rawLineQty);
          const netBirdsRestore = Math.max(0, birdsSold - Math.round(alreadyReturned));

          if (fidStr && !isNaN(Number(fidStr)) && netBirdsRestore > 0) {
            const flock = await tx.poultry_flocks.findUnique({ where: { id: BigInt(fidStr) } });
            if (flock) {
              const restoredBirds = flock.current_birds_count + netBirdsRestore;
              await tx.poultry_flocks.update({
                where: { id: flock.id },
                data: { current_birds_count: restoredBirds },
              });
              await tx.products.update({
                where: { id: prod.id },
                data: { quantity: String(restoredBirds) },
              });
            }
          }
          continue;
        }

        const moveQty = matchingMoves.length > 0 ? Number(matchingMoves[0].quantity || 0) : rawLineQty;
        const netRestore = Math.max(0, Number((moveQty - alreadyReturned).toFixed(3)));
        if (netRestore > 0) {
          const curQty = parseFloat(prod.quantity || "0") || 0;
          await tx.products.update({
            where: { id: prod.id },
            data: { quantity: Number((curQty + netRestore).toFixed(3)).toString() },
          });
        }
      }

      // 2. Clean up linked Vehicle Trips and their trip expense financials
      for (const trip of order.vehicle_trips || []) {
        const tripFins = await tx.financial_transactions.findMany({
          where: { reference_no: trip.trip_no },
        });
        for (const ft of tripFins) {
          const amt = Number(ft.amount || 0);
          if (amt > 0) {
            await tx.financial_accounts.update({
              where: { id: ft.account_id },
              data: {
                balance:
                  ft.transaction_type === "INFLOW"
                    ? { decrement: new Prisma.Decimal(amt.toFixed(2)) }
                    : { increment: new Prisma.Decimal(amt.toFixed(2)) },
              },
            });
          }
          await tx.financial_transactions.delete({ where: { id: ft.id } });
        }
        await tx.vehicle_trips.delete({ where: { id: trip.id } });
      }

      // 3. Delete stock movements
      await tx.stock_movements.deleteMany({
        where: {
          OR: [
            { reference_type: "ORDER", reference_id: order.id },
            { reference_no: orderNo },
          ],
        },
      });

      // 4. Revert Financial Accounts for payments on this order
      const linkedFinTxns = await tx.financial_transactions.findMany({
        where: {
          OR: [
            { reference_type: "SALE_PAYMENT", reference_id: order.id },
            { reference_type: "SALE_PAYMENT", reference_no: orderNo },
          ],
        },
      });
      for (const ft of linkedFinTxns) {
        const amt = Number(ft.amount || 0);
        if (amt > 0 && ft.transaction_type === "INFLOW") {
          await tx.financial_accounts.update({
            where: { id: ft.account_id },
            data: { balance: { decrement: new Prisma.Decimal(amt.toFixed(2)) } },
          });
        }
        await tx.financial_transactions.delete({ where: { id: ft.id } });
      }
      if (linkedFinTxns.length === 0 && totalPaid > 0) {
        const fallbackAcc = await getAccountByPaymentMethod(paymentMethod, tx);
        if (fallbackAcc) {
          await tx.financial_accounts.update({
            where: { id: fallbackAcc.id },
            data: { balance: { decrement: new Prisma.Decimal(totalPaid.toFixed(2)) } },
          });
        }
      }

      // 5. Revert Customer Due Balance & Ledger
      if (order.customer_id) {
        const customer = await tx.customers.findUnique({ where: { id: order.customer_id } });
        if (customer && dueAmount > 0) {
          const currentDue = parseFloat(customer.previous_due_amount || "0") || 0;
          const newDue = Number(Math.max(0, currentDue - dueAmount).toFixed(2));
          await tx.customers.update({
            where: { id: order.customer_id },
            data: { previous_due_amount: newDue.toFixed(2) },
          });
        }
        await tx.party_ledger_entries.deleteMany({
          where: {
            party_type: "CUSTOMER",
            customer_id: order.customer_id,
            OR: [
              { reference_type: "ORDER", reference_id: order.id },
              { reference_no: orderNo },
            ],
          },
        });
      }

      if (order.challans) {
        await tx.challan_items.deleteMany({ where: { challan_id: order.challans.id } });
        await tx.challans.delete({ where: { id: order.challans.id } });
      }
      if (order.product_returns && order.product_returns.length > 0) {
        await tx.product_returns.deleteMany({ where: { order_id: order.id } });
      }
      await tx.order_payment_details.deleteMany({ where: { order_id: order.id } });
      await tx.order_details.deleteMany({ where: { order_id: order.id } });
      await tx.orders.delete({ where: { id: order.id } });

      await logAudit(
        {
          userId: authResult.user.id,
          action: "DELETE",
          entityType: "DELETED_INVOICE",
          entityId: String(order.id),
          oldValues: deletedSnapshot,
          newValues: { description: `Deleted memo #${orderNo} (${deletedSnapshot.customer_name})` },
        },
        tx
      );
    });

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "DELETE",
        module: "Sales & Invoicing",
        entityId: orderNo,
        description: `Deleted memo #${orderNo} and reversed stock, transport & accounts`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "মেমো সফলভাবে মুছে ফেলা হয়েছে এবং সংশ্লিষ্ট স্টক, গাড়ি ট্রিপ ও হিসাব সমন্বয় করা হয়েছে।",
    });
  } catch (error: any) {
    console.error("Invoice DELETE Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "মেমো মুছে ফেলতে ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}
