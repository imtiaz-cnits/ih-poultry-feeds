import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { createVehicleTripInTx, getOrCreateTransportBU } from "@/lib/vehicle-service";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { recordActivity } from "@/lib/audit-service";

export const dynamic = "force-dynamic";

function splitEvenly(total: number, count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [Number(total.toFixed(2))];
  const base = Math.floor((total / count) * 100) / 100;
  const rem = Number((total - base * count).toFixed(2));
  return Array.from({ length: count }, (_, idx) =>
    Number((base + (idx === 0 ? rem : 0)).toFixed(2))
  );
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const {
      vehicle_id,
      vehicle_ids,
      driver_id,
      driver_ids,
      driver_name,
      driver_names,
      driver_mobile,
      driver_mobiles,
      loader_names,
      loader_names_list,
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

    const normalizedVehicleIds: number[] = Array.isArray(vehicle_ids) && vehicle_ids.length > 0
      ? Array.from(new Set(vehicle_ids.map((id: any) => Number(id)).filter((n: number) => n > 0)))
      : vehicle_id && Number(vehicle_id) > 0
      ? [Number(vehicle_id)]
      : [];

    if (normalizedVehicleIds.length === 0 || !destination?.trim()) {
      return NextResponse.json(
        { status: "fail", message: "অন্তত একটি গাড়ি এবং গন্তব্য (কোথায় যাবে) আবশ্যক" },
        { status: 400 }
      );
    }

    const primaryDriverId =
      Array.isArray(driver_ids) && driver_ids.length > 0 && Number(driver_ids[0]) > 0
        ? Number(driver_ids[0])
        : driver_id && Number(driver_id) > 0
        ? Number(driver_id)
        : null;

    const joinedDriverNames =
      Array.isArray(driver_names) && driver_names.length > 0
        ? driver_names.map((s: any) => String(s || "").trim()).filter(Boolean).join(", ")
        : driver_name
        ? String(driver_name).trim()
        : null;

    const joinedDriverMobiles =
      Array.isArray(driver_mobiles) && driver_mobiles.length > 0
        ? driver_mobiles.map((s: any) => String(s || "").trim()).filter(Boolean).join(", ")
        : driver_mobile
        ? String(driver_mobile).trim()
        : null;

    const joinedLoaderNames =
      Array.isArray(loader_names_list) && loader_names_list.length > 0
        ? loader_names_list.map((s: any) => String(s || "").trim()).filter(Boolean).join(", ")
        : loader_names
        ? String(loader_names).trim()
        : null;

    const n = normalizedVehicleIds.length;
    const fareSplits = splitEvenly(Number(delivery_charge || 0), n);
    const collectedSplits = splitEvenly(Number(collected_amount || 0), n);
    const loadingSplits = splitEvenly(Number(loading_cost || 0), n);
    const allowanceSplits = splitEvenly(Number(driver_allowance || 0), n);
    const fuelSplits = splitEvenly(Number(fuel_cost || 0), n);
    const tollSplits = splitEvenly(Number(toll_other_cost || 0), n);
    const parsedDate = trip_date ? new Date(trip_date) : new Date();

    const createdTrips = await prisma.$transaction(async (tx) => {
      const results = [];
      for (let i = 0; i < n; i++) {
        const groupTag = n > 1 ? ` (যৌথ ট্রিপ — গাড়ি ${i + 1}/${n})` : "";
        const tripNote = `${note ? String(note).trim() : ""}${groupTag}`.trim() || null;
        const t = await createVehicleTripInTx(tx, {
          vehicleId: normalizedVehicleIds[i],
          driverId: primaryDriverId,
          driverName: joinedDriverNames,
          driverMobile: joinedDriverMobiles,
          loaderNames: joinedLoaderNames,
          cargoType: cargo_type || "FEED",
          cargoSummary: cargo_summary,
          destination: destination.trim(),
          partyType: party_type || "CUSTOMER",
          customerId: customer_id ? Number(customer_id) : null,
          supplierId: supplier_id ? Number(supplier_id) : null,
          partyName: party_name,
          orderId: order_id ? Number(order_id) : null,
          deliveryCharge: fareSplits[i] || 0,
          chargePaidBy: charge_paid_by || "CUSTOMER",
          loadingCost: loadingSplits[i] || 0,
          driverAllowance: allowanceSplits[i] || 0,
          fuelCost: fuelSplits[i] || 0,
          tollOtherCost: tollSplits[i] || 0,
          collectedAmount: collectedSplits[i] || 0,
          paymentMethod: payment_method || "Cash",
          tripDate: parsedDate,
          status: status || "DELIVERED",
          note: tripNote,
          userId: authResult.user.id,
          recordFinancials: true,
        });
        results.push(t);
      }
      return results;
    });

    const primaryTrip = createdTrips[0];
    const tripNos = createdTrips.map((t) => t.trip_no);

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "CREATE",
        module: "Vehicles",
        entityId: tripNos.join(","),
        description: `Recorded ${n} vehicle trip(s) [${tripNos.join(", ")}] to ${destination} (Fare: ৳${delivery_charge || 0}, PaidBy: ${charge_paid_by || "CUSTOMER"})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message:
        n > 1
          ? `${n}টি গাড়ির যৌথ ট্রিপ ও ডেলিভারি হিসাব (${tripNos.join(", ")}) সফলভাবে সংরক্ষিত হয়েছে!`
          : "গাড়ির ট্রিপ ও ডেলিভারি হিসাব সফলভাবে সংরক্ষিত হয়েছে!",
      data: {
        id: Number(primaryTrip.id),
        trip_no: primaryTrip.trip_no,
        trip_nos: tripNos,
      },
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

    const { collected_amount } = body;
    const newCharge = delivery_charge !== undefined ? Math.max(0, Number(delivery_charge || 0)) : Number(existing.delivery_charge);
    const newPayer = charge_paid_by || existing.charge_paid_by;
    const prevCollected = Number(existing.collected_amount || 0);
    const nextCollected =
      newPayer === "OFFICE"
        ? newCharge
        : collected_amount !== undefined
        ? Math.min(newCharge, Math.max(0, Number(collected_amount || 0)))
        : Math.min(newCharge, prevCollected);
    const due = newPayer === "OFFICE" ? 0 : Math.max(0, Number((newCharge - nextCollected).toFixed(2)));

    await prisma.$transaction(async (tx) => {
      await tx.vehicle_trips.update({
        where: { id: tripId },
        data: {
          ...(status ? { status } : {}),
          ...(destination ? { destination: destination.trim() } : {}),
          ...(loader_names !== undefined ? { loader_names: loader_names?.trim() || null } : {}),
          delivery_charge: new Prisma.Decimal(newCharge.toFixed(2)),
          charge_paid_by: newPayer,
          collected_amount: new Prisma.Decimal(nextCollected.toFixed(2)),
          due_amount: new Prisma.Decimal(due.toFixed(2)),
          ...(loading_cost !== undefined ? { loading_cost: new Prisma.Decimal(Math.max(0, Number(loading_cost || 0)).toFixed(2)) } : {}),
          ...(driver_allowance !== undefined ? { driver_allowance: new Prisma.Decimal(Math.max(0, Number(driver_allowance || 0)).toFixed(2)) } : {}),
          ...(fuel_cost !== undefined ? { fuel_cost: new Prisma.Decimal(Math.max(0, Number(fuel_cost || 0)).toFixed(2)) } : {}),
          ...(toll_other_cost !== undefined ? { toll_other_cost: new Prisma.Decimal(Math.max(0, Number(toll_other_cost || 0)).toFixed(2)) } : {}),
          ...(note !== undefined ? { note: note?.trim() || null } : {}),
        },
      });

      // Record additional cash/bank inflow when collected_amount increased on a non-office trip
      const addedCollected = Number((nextCollected - prevCollected).toFixed(2));
      if (newPayer !== "OFFICE" && addedCollected > 0.005) {
        const transportBu = await getOrCreateTransportBU(tx, authResult.user.id);
        const finAcc = await getAccountByPaymentMethod(payment_method || "Cash", tx);
        if (finAcc) {
          await recordFinancialTransaction(
            {
              accountId: finAcc.id,
              businessUnitId: transportBu.id,
              transactionType: "INFLOW",
              amount: addedCollected,
              referenceType: "TRANSPORT_FARE",
              referenceId: existing.id,
              referenceNo: existing.trip_no,
              date: new Date(),
              note: `গাড়ি ভাড়া আদায় হালনাগাদ (${existing.trip_no})`,
              userId: authResult.user.id,
            },
            tx
          );
        }
      }
    });

    return NextResponse.json({ status: "success", message: "ট্রিপের ভাড়া ও খরচ সফলভাবে হালনাগাদ হয়েছে!" });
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
