import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { generateVehicleExpenseNo, getOrCreateTransportBU } from "@/lib/vehicle-service";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { recordActivity } from "@/lib/audit-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const { vehicle_id, staff_id, expense_category, amount, payment_method, date, note } = body;

    const amtNum = Number(amount || 0);
    if (!vehicle_id || !expense_category || amtNum <= 0) {
      return NextResponse.json(
        { status: "fail", message: "গাড়ি, খরচের ধরন এবং সঠিক টাকার পরিমাণ আবশ্যক" },
        { status: 400 }
      );
    }

    const expNo = generateVehicleExpenseNo();
    const expDate = date ? new Date(date) : new Date();

    const created = await prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicles.findUnique({ where: { id: BigInt(vehicle_id) } });
      if (!vehicle) throw new Error("নির্বাচিত গাড়ি পাওয়া যায়নি");

      const rec = await tx.vehicle_expenses.create({
        data: {
          expense_no: expNo,
          vehicle_id: BigInt(vehicle_id),
          staff_id: staff_id ? BigInt(staff_id) : null,
          expense_category,
          amount: new Prisma.Decimal(amtNum.toFixed(2)),
          payment_method: payment_method || "Cash",
          date: expDate,
          note: note?.trim() || null,
          user_id: BigInt(authResult.user.id),
        },
      });

      const transportBu = await getOrCreateTransportBU(tx, authResult.user.id);
      const finAcc = await getAccountByPaymentMethod(payment_method || "Cash", tx);
      if (finAcc) {
        await recordFinancialTransaction(
          {
            accountId: finAcc.id,
            businessUnitId: transportBu.id,
            transactionType: "OUTFLOW",
            amount: amtNum,
            referenceType: "VEHICLE_EXPENSE",
            referenceId: rec.id,
            referenceNo: expNo,
            date: expDate,
            note: `গাড়ির খরচ (${vehicle.vehicle_no} • ${expense_category})${note ? ` — ${note}` : ""}`,
            userId: authResult.user.id,
            allowOverdraft: true,
          },
          tx
        );
      }

      return rec;
    });

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "CREATE",
        module: "Vehicles",
        entityId: expNo,
        description: `Recorded vehicle expense ${expNo}: ${expense_category} ৳${amtNum}`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "গাড়ির খরচ সফলভাবে সংরক্ষিত হয়েছে!",
      data: { id: Number(created.id), expense_no: created.expense_no },
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message || "খরচ সংরক্ষণ ব্যর্থ" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ status: "fail", message: "আইডি আবশ্যক" }, { status: 400 });

    const expId = BigInt(id);
    await prisma.$transaction(async (tx) => {
      const exp = await tx.vehicle_expenses.findUnique({ where: { id: expId } });
      if (!exp) throw new Error("খরচের রেকর্ড পাওয়া যায়নি");

      const finTxns = await tx.financial_transactions.findMany({
        where: { reference_no: exp.expense_no },
      });
      for (const ft of finTxns) {
        const amt = Number(ft.amount || 0);
        if (amt > 0 && ft.transaction_type === "OUTFLOW") {
          await tx.financial_accounts.update({
            where: { id: ft.account_id },
            data: { balance: { increment: new Prisma.Decimal(amt.toFixed(2)) } },
          });
        }
        await tx.financial_transactions.delete({ where: { id: ft.id } });
      }

      await tx.vehicle_expenses.delete({ where: { id: expId } });
    });

    return NextResponse.json({ status: "success", message: "গাড়ির খরচ বাতিল এবং অ্যাকাউন্ট ব্যালেন্স ফেরত দেওয়া হয়েছে!" });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message || "মুছে ফেলা যায়নি" }, { status: 400 });
  }
}
