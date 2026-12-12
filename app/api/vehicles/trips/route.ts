import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { createVehicleTripInTx, getOrCreateTransportBU } from "@/lib/vehicle-service";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { recordActivity } from "@/lib/audit-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const {
      vehicle_id,
      driver_id,
      driver_name,
      loader_names,
      cargo_type,
      cargo_summary,
      destination,
      party_type,
      customer_id,
      supplier_id,
      party_name,
      order_id,
      delivery_charge,
      charge_paid_by,
      loading_cost,
      driver_allowance,
      fuel_cost,
      toll_other_cost,
      collected_amount,
      payment_method,
      trip_date,
      status,
      note,
    } = body;

    if (!vehicle_id || !destination?.trim()) {
      return NextResponse.json(
        { status: "fail", message: "গাড়ি এবং গন্তব্য (কোথায় যাবে) আবশ্যক" },
        { status: 400 }
      );
    }

    const trip = await prisma.$transaction(async (tx) => {
      return createVehicleTripInTx(tx, {
        vehicleId: Number(vehicle_id),
        driverId: driver_id ? Number(driver_id) : null,
        driverName: driver_name,
        loaderNames: loader_names,
        cargoType: cargo_type || "FEED",
        cargoSummary: cargo_summary,
        destination: destination.trim(),
        partyType: party_type || "CUSTOMER",
        customerId: customer_id ? Number(customer_id) : null,
        supplierId: supplier_id ? Number(supplier_id) : null,
        partyName: party_name,
        orderId: order_id ? Number(order_id) : null,
        deliveryCharge: Number(delivery_charge || 0),
        chargePaidBy: charge_paid_by || "CUSTOMER",
        loadingCost: Number(loading_cost || 0),
        driverAllowance: Number(driver_allowance || 0),
        fuelCost: Number(fuel_cost || 0),
        tollOtherCost: Number(toll_other_cost || 0),
        collectedAmount: Number(collected_amount || 0),
        paymentMethod: payment_method || "Cash",
        tripDate: trip_date ? new Date(trip_date) : new Date(),
        status: status || "DELIVERED",
        note,
        userId: authResult.user.id,
        recordFinancials: true,
      });
    });

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "CREATE",
        module: "Vehicles",
        entityId: trip.trip_no,
        description: `Recorded vehicle trip ${trip.trip_no} to ${destination} (Fare: ৳${delivery_charge || 0}, PaidBy: ${charge_paid_by || "CUSTOMER"})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "গাড়ির ট্রিপ ও ডেলিভারি হিসাব সফলভাবে সংরক্ষিত হয়েছে!",
      data: { id: Number(trip.id), trip_no: trip.trip_no },
    });
  } catch (error: any) {
    console.error("Vehicle Trip POST Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "ট্রিপ সংরক্ষণ ব্যর্থ হয়েছে" },
      { status: 400 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const { id, action, collect_amount, payment_method, status, delivery_charge, charge_paid_by, loading_cost, driver_allowance, fuel_cost, toll_other_cost, loader_names, destination, note } = body;

    if (!id) return NextResponse.json({ status: "fail", message: "ট্রিপ আইডি আবশ্যক" }, { status: 400 });
    const tripId = BigInt(id);

    if (action === "COLLECT_DUE") {
      const payAmt = Number(collect_amount || 0);
      if (payAmt <= 0) {
        return NextResponse.json({ status: "fail", message: "সঠিক আদায়ের পরিমাণ দিন" }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        const trip = await tx.vehicle_trips.findUnique({ where: { id: tripId } });
        if (!trip) throw new Error("ট্রিপ পাওয়া যায়নি");

        const currentDue = Number(trip.due_amount || 0);
        const applied = Math.min(currentDue, payAmt);
        const newCollected = Number(trip.collected_amount || 0) + applied;
        const newDue = Math.max(0, Number((currentDue - applied).toFixed(2)));

        await tx.vehicle_trips.update({
          where: { id: tripId },
          data: {
            collected_amount: new Prisma.Decimal(newCollected.toFixed(2)),
            due_amount: new Prisma.Decimal(newDue.toFixed(2)),
          },
        });

        const transportBu = await getOrCreateTransportBU(tx, authResult.user.id);
        const finAcc = await getAccountByPaymentMethod(payment_method || "Cash", tx);
        if (finAcc && applied > 0) {
          await recordFinancialTransaction(
            {
              accountId: finAcc.id,
              businessUnitId: transportBu.id,
              transactionType: "INFLOW",
              amount: applied,
              referenceType: "TRANSPORT_FARE",
              referenceId: trip.id,
              referenceNo: trip.trip_no,
              date: new Date(),
              note: `গাড়ি ভাড়া বকেয়া আদায় (${trip.trip_no} - ${payment_method || "Cash"})`,
              userId: authResult.user.id,
            },
            tx
          );
        }
      });

      return NextResponse.json({ status: "success", message: "গাড়ির বকেয়া ভাড়া সফলভাবে আদায় হয়েছে!" });
    }

    const existing = await prisma.vehicle_trips.findUnique({ where: { id: tripId } });
    if (!existing) return NextResponse.json({ status: "fail", message: "ট্রিপ পাওয়া যায়নি" }, { status: 404 });

    const newCharge = delivery_charge !== undefined ? Number(delivery_charge) : Number(existing.delivery_charge);
    const newPayer = charge_paid_by || existing.charge_paid_by;
    const collected = newPayer === "OFFICE" ? newCharge : Math.min(newCharge, Number(existing.collected_amount));
    const due = newPayer === "OFFICE" ? 0 : Math.max(0, newCharge - collected);

    await prisma.vehicle_trips.update({
      where: { id: tripId },
      data: {
        ...(status ? { status } : {}),
        ...(destination ? { destination: destination.trim() } : {}),
        ...(loader_names !== undefined ? { loader_names: loader_names?.trim() || null } : {}),
        delivery_charge: new Prisma.Decimal(newCharge.toFixed(2)),
        charge_paid_by: newPayer,
        collected_amount: new Prisma.Decimal(collected.toFixed(2)),
        due_amount: new Prisma.Decimal(due.toFixed(2)),
        ...(loading_cost !== undefined ? { loading_cost: new Prisma.Decimal(Number(loading_cost || 0).toFixed(2)) } : {}),
        ...(driver_allowance !== undefined ? { driver_allowance: new Prisma.Decimal(Number(driver_allowance || 0).toFixed(2)) } : {}),
        ...(fuel_cost !== undefined ? { fuel_cost: new Prisma.Decimal(Number(fuel_cost || 0).toFixed(2)) } : {}),
        ...(toll_other_cost !== undefined ? { toll_other_cost: new Prisma.Decimal(Number(toll_other_cost || 0).toFixed(2)) } : {}),
        ...(note !== undefined ? { note: note?.trim() || null } : {}),
      },
    });

    return NextResponse.json({ status: "success", message: "ট্রিপ তথ্য সফলভাবে হালনাগাদ হয়েছে!" });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message || "আপডেট ব্যর্থ" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ status: "fail", message: "আইডি আবশ্যক" }, { status: 400 });

    const tripId = BigInt(id);
    await prisma.$transaction(async (tx) => {
      const trip = await tx.vehicle_trips.findUnique({ where: { id: tripId } });
      if (!trip) throw new Error("ট্রিপ পাওয়া যায়নি");

      // Revert any financial transactions tied to this trip
      const finTxns = await tx.financial_transactions.findMany({
        where: { reference_no: trip.trip_no },
      });
      for (const ft of finTxns) {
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

      await tx.vehicle_trips.delete({ where: { id: tripId } });
    });

    return NextResponse.json({ status: "success", message: "ট্রিপ রেকর্ড মুছে ফেলা ও হিসাব সমন্বয় হয়েছে!" });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message || "মুছে ফেলা যায়নি" }, { status: 400 });
  }
}
