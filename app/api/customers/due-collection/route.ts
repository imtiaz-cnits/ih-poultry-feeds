import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { getAuthUser } from "@/lib/auth";
import { recordActivity } from "@/lib/audit-service";
import { getAccountByPaymentMethod, recordFinancialTransaction } from "@/lib/financial-service";
import { applyPaymentToDueSchedules } from "@/lib/due-schedule-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthUser(req);
    const fallbackUser = await prisma.users.findFirst({ select: { id: true } });
    const userId = user?.id || (fallbackUser ? Number(fallbackUser.id) : 7);

    const body = await req.json();
    const {
      customer_id,
      paid_amount,
      discount_amount,
      payment_method,
      transaction_id,
      order_id,
      note,
      category,
    } = body;

    if (!customer_id || !paid_amount) {
      return NextResponse.json(
        { status: "fail", message: "Customer and payment amount are required!" },
        { status: 400 }
      );
    }

    const custId = BigInt(customer_id);
    const paidNum = Math.max(0, parseFloat(String(paid_amount || "0")));
    const discNum = Math.max(0, parseFloat(String(discount_amount || "0")));
    const totalDeduction = paidNum + discNum;
    const colDate = body.due_collection_date ? new Date(body.due_collection_date) : new Date();
    const colDateStr = colDate.toISOString().split("T")[0];

    const result = await prisma.$transaction(async (tx) => {
      const customer = await tx.customers.findUnique({
        where: { id: custId },
      });

      if (!customer) {
        throw new Error("Customer not found");
      }

      const prevDue = parseFloat(customer.previous_due_amount || "0");
      const newCustomerDue = Number(Math.max(0, prevDue - totalDeduction).toFixed(2));

      // 1. Update customer previous due amount
      await tx.customers.update({
        where: { id: custId },
        data: {
          previous_due_amount: String(newCustomerDue),
        },
      });

      // 2. Create customer_payment_details record (encode category & clean note cleanly in transaction_id if provided)
      const catTag = category && String(category).trim() ? `[CAT:${String(category).trim()}]` : "";
      const rawTrxOrNote = transaction_id && String(transaction_id).trim()
        ? String(transaction_id).trim()
        : note && String(note).trim()
        ? String(note).trim()
        : "";
      const storedTrx = [catTag, rawTrxOrNote].filter(Boolean).join(" ").slice(0, 250) || null;

      const paymentDetail = await tx.customer_payment_details.create({
        data: {
          customer_id: custId,
          paid_amount: String(paidNum),
          discount_amount: String(discNum),
          due_amount: String(newCustomerDue),
          previous_due_amount: String(prevDue),
          payment_method: payment_method || "Cash",
          transaction_id: storedTrx,
          payment_status: newCustomerDue <= 0 ? "Paid" : "Partial",
          due_collection_date: colDate,
          user_id: BigInt(userId),
        },
      });

      // 3. Allocate payment & discount to target order (if provided) and FIFO across oldest unpaid orders
      let remainingPaid = paidNum;
      let remainingDiscount = discNum;
      const allocatedInvoiceNos: string[] = [];

      const applyToOrder = async (ord: {
        id: bigint;
        order_no: string | null;
        paid_amount: any;
        due_amount: any;
        discount_amount: any;
      }) => {
        const currentDue = Number(ord.due_amount || 0);
        if (currentDue <= 0 || (remainingPaid <= 0 && remainingDiscount <= 0)) return;

        const currentPaid = Number(ord.paid_amount || 0);
        const currentDisc = Number(ord.discount_amount || 0);

        const paidAlloc = Number(Math.min(remainingPaid, currentDue).toFixed(2));
        const dueAfterPaid = Number(Math.max(0, currentDue - paidAlloc).toFixed(2));
        const discAlloc = Number(Math.min(remainingDiscount, dueAfterPaid).toFixed(2));
        const totalAlloc = Number((paidAlloc + discAlloc).toFixed(2));

        if (totalAlloc <= 0) return;

        const newOrderPaid = Number((currentPaid + paidAlloc).toFixed(2));
        const newOrderDue = Number(Math.max(0, currentDue - totalAlloc).toFixed(2));
        const newOrderDisc = Number((currentDisc + discAlloc).toFixed(2));

        await tx.orders.update({
          where: { id: ord.id },
          data: {
            paid_amount: newOrderPaid,
            due_amount: newOrderDue,
            ...(discAlloc > 0 ? { discount_amount: newOrderDisc } : {}),
          },
        });

        if (paidAlloc > 0) {
          await tx.order_payment_details.create({
            data: {
              order_id: ord.id,
              paid_amount: paidAlloc,
              payment_method: payment_method || "Cash",
              transaction_id: transaction_id || null,
              payment_status: newOrderDue <= 0 ? "Paid" : "Partial",
              due_collection_date: colDateStr,
              user_id: BigInt(userId),
            },
          });
        }

        allocatedInvoiceNos.push(ord.order_no || `#${ord.id}`);
        remainingPaid = Number(Math.max(0, remainingPaid - paidAlloc).toFixed(2));
        remainingDiscount = Number(Math.max(0, remainingDiscount - discAlloc).toFixed(2));
      };

      if (order_id) {
        const targetOrder = await tx.orders.findUnique({
          where: { id: BigInt(order_id) },
          select: { id: true, order_no: true, paid_amount: true, due_amount: true, discount_amount: true },
        });
        if (targetOrder) {
          await applyToOrder(targetOrder);
        }
      }

      if (remainingPaid > 0 || remainingDiscount > 0) {
        const unpaidOrders = await tx.orders.findMany({
          where: {
            customer_id: custId,
            due_amount: { gt: 0 },
            ...(order_id ? { id: { not: BigInt(order_id) } } : {}),
          },
          orderBy: { id: "asc" },
          select: { id: true, order_no: true, paid_amount: true, due_amount: true, discount_amount: true },
        });

        for (const ord of unpaidOrders) {
          if (remainingPaid <= 0 && remainingDiscount <= 0) break;
          await applyToOrder(ord);
        }
      }

      // 3b. Reconcile any remaining historical order due drift so sum(orders.due_amount) <= newCustomerDue
      const postUnpaidOrders = await tx.orders.findMany({
        where: { customer_id: custId, due_amount: { gt: 0 } },
        orderBy: { id: "asc" },
        select: { id: true, paid_amount: true, due_amount: true },
      });
      const postOrdersDueSum = postUnpaidOrders.reduce((s, o) => s + Number(o.due_amount || 0), 0);
      let drift = Number(Math.max(0, postOrdersDueSum - newCustomerDue).toFixed(2));
      if (drift > 0.005) {
        for (const ord of postUnpaidOrders) {
          if (drift <= 0.005) break;
          const curDue = Number(ord.due_amount || 0);
          const curPaid = Number(ord.paid_amount || 0);
          const alloc = Number(Math.min(drift, curDue).toFixed(2));
          await tx.orders.update({
            where: { id: ord.id },
            data: {
              paid_amount: Number((curPaid + alloc).toFixed(2)),
              due_amount: Number(Math.max(0, curDue - alloc).toFixed(2)),
            },
          });
          drift = Number(Math.max(0, drift - alloc).toFixed(2));
        }
      }

      // 4. Record Party Ledger Entry (chronological balance sync without double-deducting customer due)
      const invSuffix = allocatedInvoiceNos.length > 0 ? ` | ইনভয়েস: ${allocatedInvoiceNos.join(", ")}` : "";
      const ledgerNote = [
        catTag,
        `বকেয়া আদায় (${payment_method || "Cash"})`,
        discNum > 0 ? `ডিসকাউন্ট: ৳${discNum.toFixed(2)}` : "",
        note && String(note).trim() ? String(note).trim() : "",
      ]
        .filter(Boolean)
        .join(" | ") + invSuffix;

      await tx.party_ledger_entries.create({
        data: {
          party_type: "CUSTOMER",
          customer_id: custId,
          transaction_type: "PAYMENT",
          reference_type: "DUE_COLLECTION",
          reference_id: paymentDetail.id,
          reference_no: transaction_id || `DUE-${paymentDetail.id}`,
          debit: new Prisma.Decimal("0.00"),
          credit: new Prisma.Decimal(totalDeduction.toFixed(2)),
          balance: new Prisma.Decimal(newCustomerDue.toFixed(2)),
          date: colDate,
          note: ledgerNote,
          user_id: BigInt(userId),
        },
      });

      // 5. Record Financial Account Inflow
      if (paidNum > 0) {
        try {
          const account = await getAccountByPaymentMethod(payment_method || "Cash", tx);
          if (account) {
            await recordFinancialTransaction(
              {
                accountId: account.id,
                transactionType: "INFLOW",
                amount: paidNum,
                referenceType: "DUE_COLLECTION",
                referenceId: paymentDetail.id,
                referenceNo: transaction_id || `DUE-${paymentDetail.id}`,
                date: colDate,
                note: `Customer Due Collection from ${customer.customer_name}${invSuffix}`,
                userId,
              },
              tx
            );
          }
        } catch {}
      }

      return {
        newCustomerDue,
        customerName: customer.customer_name,
        customerCode: customer.customer_id,
        allocatedInvoiceNos,
      };
    });

    // Reconcile step-by-step installment due schedules FIFO
    await applyPaymentToDueSchedules("CUSTOMER", Number(custId), totalDeduction, result.newCustomerDue);

    await recordActivity({
      req,
      userId,
      action: "DUE_COLLECTION",
      module: "Customers & Dues",
      entityId: String(customer_id),
      description: `Collected customer due: ৳ ${paidNum.toLocaleString()} from "${result.customerName}" (${result.customerCode}). Remaining Due: ৳ ${result.newCustomerDue}. Method: ${payment_method || "Cash"}.`,
    });

    return NextResponse.json({
      status: "success",
      message: "Customer due payment collected successfully!",
      new_due_amount: result.newCustomerDue,
      allocated_invoices: result.allocatedInvoiceNos,
    });
  } catch (error: any) {
    console.error("Customer Due Collection Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to collect due" },
      { status: 500 }
    );
  }
}
