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
      supplier_id,
      paid_amount,
      discount_amount,
      payment_method,
      transaction_id,
      due_collection_date,
      purchase_id,
      note,
    } = body;

    if (!supplier_id || !paid_amount) {
      return NextResponse.json(
        { status: "fail", message: "Supplier and paid amount are required" },
        { status: 400 }
      );
    }

    const suppId = BigInt(supplier_id);
    const paidNum = Math.max(0, parseFloat(String(paid_amount || "0")));
    const discNum = Math.max(0, parseFloat(String(discount_amount || "0")));
    const colDate = due_collection_date ? new Date(due_collection_date) : new Date();

    const result = await prisma.$transaction(async (tx) => {
      const supplier = await tx.suppliers.findUnique({
        where: { id: suppId },
      });

      if (!supplier) {
        throw new Error("Supplier not found");
      }

      const currentDue = parseFloat(supplier.purchase_payable_amount || "0");
      const deduction = paidNum + discNum;
      const newDue = Number(Math.max(0, currentDue - deduction).toFixed(2));

      // 1. Create due collection record
      const collection = await tx.supplier_due_collections.create({
        data: {
          supplier_id: suppId,
          paid_amount: String(paidNum),
          discount_amount: String(discNum),
          due_amount: String(newDue),
          purchase_payable_amount: String(currentDue),
          payment_method: payment_method || "Cash",
          transaction_id: transaction_id || null,
          payment_status: newDue <= 0 ? "Paid" : "Partial",
          due_collection_date: colDate,
          user_id: BigInt(userId),
        },
      });

      // 2. Update supplier's balance
      await tx.suppliers.update({
        where: { id: suppId },
        data: {
          purchase_payable_amount: String(newDue),
        },
      });

      // 3. Allocate payment & discount to target purchase (if provided) and FIFO across oldest unpaid purchases
      let remainingPaid = paidNum;
      let remainingDiscount = discNum;
      const allocatedPurchaseNos: string[] = [];

      const applyToPurchase = async (pur: {
        id: bigint;
        purchase_id: string;
        paid_amount: string | null;
        due_amount: string | null;
      }) => {
        const curPurDue = parseFloat(pur.due_amount || "0");
        if (curPurDue <= 0 || (remainingPaid <= 0 && remainingDiscount <= 0)) return;

        const curPurPaid = parseFloat(pur.paid_amount || "0");
        const paidAlloc = Number(Math.min(remainingPaid, curPurDue).toFixed(2));
        const dueAfterPaid = Number(Math.max(0, curPurDue - paidAlloc).toFixed(2));
        const discAlloc = Number(Math.min(remainingDiscount, dueAfterPaid).toFixed(2));
        const totalAlloc = Number((paidAlloc + discAlloc).toFixed(2));

        if (totalAlloc <= 0) return;

        const newPurPaid = Number((curPurPaid + paidAlloc).toFixed(2));
        const newPurDue = Number(Math.max(0, curPurDue - totalAlloc).toFixed(2));

        await tx.purchases.update({
          where: { id: pur.id },
          data: {
            paid_amount: String(newPurPaid),
            due_amount: String(newPurDue),
          },
        });

        if (paidAlloc > 0) {
          await tx.purchase_payment_details.create({
            data: {
              purchases_id: pur.id,
              paid_amount: String(paidAlloc),
              payment_method: payment_method || "Cash",
              transaction_id: transaction_id || null,
              purchase_due_collection_date: colDate,
              payment_status: newPurDue <= 0 ? "Paid" : "Partial",
              user_id: BigInt(userId),
            },
          });
        }

        allocatedPurchaseNos.push(pur.purchase_id);
        remainingPaid = Number(Math.max(0, remainingPaid - paidAlloc).toFixed(2));
        remainingDiscount = Number(Math.max(0, remainingDiscount - discAlloc).toFixed(2));
      };

      if (purchase_id) {
        const targetPur = await tx.purchases.findUnique({
          where: { id: BigInt(purchase_id) },
          select: { id: true, purchase_id: true, paid_amount: true, due_amount: true },
        });
        if (targetPur) {
          await applyToPurchase(targetPur);
        }
      }

      if (remainingPaid > 0 || remainingDiscount > 0) {
        const allSupplierPurchases = await tx.purchases.findMany({
          where: {
            supplier_id: suppId,
            ...(purchase_id ? { id: { not: BigInt(purchase_id) } } : {}),
          },
          orderBy: { id: "asc" },
          select: { id: true, purchase_id: true, paid_amount: true, due_amount: true },
        });

        const unpaidPurchases = allSupplierPurchases.filter(
          (p) => parseFloat(p.due_amount || "0") > 0
        );

        for (const pur of unpaidPurchases) {
          if (remainingPaid <= 0 && remainingDiscount <= 0) break;
          await applyToPurchase(pur);
        }
      }

      // 3b. Reconcile any remaining historical purchase due drift so sum(purchases.due_amount) <= newDue
      const postPurchases = await tx.purchases.findMany({
        where: { supplier_id: suppId },
        orderBy: { id: "asc" },
        select: { id: true, paid_amount: true, due_amount: true },
      });
      const postUnpaid = postPurchases.filter((p) => parseFloat(p.due_amount || "0") > 0);
      const postDueSum = postUnpaid.reduce((s, p) => s + parseFloat(p.due_amount || "0"), 0);
      let drift = Number(Math.max(0, postDueSum - newDue).toFixed(2));
      if (drift > 0.005) {
        for (const pur of postUnpaid) {
          if (drift <= 0.005) break;
          const curDue = parseFloat(pur.due_amount || "0");
          const curPaid = parseFloat(pur.paid_amount || "0");
          const alloc = Number(Math.min(drift, curDue).toFixed(2));
          await tx.purchases.update({
            where: { id: pur.id },
            data: {
              paid_amount: String(Number((curPaid + alloc).toFixed(2))),
              due_amount: String(Number(Math.max(0, curDue - alloc).toFixed(2))),
            },
          });
          drift = Number(Math.max(0, drift - alloc).toFixed(2));
        }
      }

      // 4. Record Party Ledger Entry (chronological balance sync without double-deducting supplier payable)
      const purSuffix =
        allocatedPurchaseNos.length > 0 ? ` | ক্রয় মেমো: ${allocatedPurchaseNos.join(", ")}` : "";
      const ledgerNote =
        [
          `সরবরাহকারী বকেয়া পরিশোধ (${payment_method || "Cash"})`,
          discNum > 0 ? `ডিসকাউন্ট: ৳${discNum.toFixed(2)}` : "",
          note && String(note).trim() ? String(note).trim() : "",
        ]
          .filter(Boolean)
          .join(" | ") + purSuffix;

      await tx.party_ledger_entries.create({
        data: {
          party_type: "SUPPLIER",
          supplier_id: suppId,
          transaction_type: "PAYMENT",
          reference_type: "PURCHASE_PAYMENT",
          reference_id: collection.id,
          reference_no: transaction_id || `SUP-PAY-${collection.id}`,
          debit: new Prisma.Decimal(deduction.toFixed(2)),
          credit: new Prisma.Decimal("0.00"),
          balance: new Prisma.Decimal(newDue.toFixed(2)),
          date: colDate,
          note: ledgerNote,
          user_id: BigInt(userId),
        },
      });

      // 5. Record Financial Account Outflow
      if (paidNum > 0) {
        try {
          const account = await getAccountByPaymentMethod(payment_method || "Cash", tx);
          if (account) {
            await recordFinancialTransaction(
              {
                accountId: account.id,
                transactionType: "OUTFLOW",
                amount: paidNum,
                referenceType: "PURCHASE_PAYMENT",
                referenceId: collection.id,
                referenceNo: transaction_id || `SUP-PAY-${collection.id}`,
                date: colDate,
                note: `Supplier Due Payment to ${supplier.name || supplier.company}${purSuffix}`,
                userId,
                allowOverdraft: true,
              },
              tx
            );
          }
        } catch {}
      }

      return {
        collection,
        newDue,
        supplierName: supplier.name || supplier.company,
        allocatedPurchaseNos,
      };
    });

    // Reconcile step-by-step installment payable schedules FIFO
    await applyPaymentToDueSchedules("SUPPLIER", Number(suppId), paidNum + discNum, result.newDue);

    try {
      await recordActivity({
        req,
        userId,
        action: "DUE_COLLECTION",
        module: "Suppliers",
        entityId: String(result.collection.id),
        description: `Paid supplier due ৳ ${paidNum.toLocaleString()} to "${result.supplierName}". Remaining Payable: ৳ ${result.newDue.toLocaleString()}. Method: ${payment_method || "Cash"}.`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Supplier due payment recorded successfully",
      new_due_amount: result.newDue,
      collection_id: Number(result.collection.id),
      allocated_purchases: result.allocatedPurchaseNos,
    });
  } catch (error: any) {
    console.error("Supplier Due Collection Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to record due payment" },
      { status: 500 }
    );
  }
}
