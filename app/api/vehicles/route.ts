import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getVehicleDashboardData } from "@/lib/vehicle-service";
import { recordActivity } from "@/lib/audit-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const vehicleIdParam = searchParams.get("vehicle_id");
    const startDate = searchParams.get("start_date");
    const endDate = searchParams.get("end_date");

    const data = await getVehicleDashboardData({
      vehicleId: vehicleIdParam && vehicleIdParam !== "all" ? Number(vehicleIdParam) : null,
      startDate,
      endDate,
    });

    return NextResponse.json({ status: "success", data });
  } catch (error: any) {
    console.error("Vehicles GET Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "গাড়ির তথ্য লোড করতে ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const { vehicle_no, vehicle_name, vehicle_type, capacity_info, default_driver_id, status, note } = body;

    if (!vehicle_no?.trim() || !vehicle_name?.trim()) {
      return NextResponse.json(
        { status: "fail", message: "গাড়ির নম্বর এবং নাম আবশ্যক" },
        { status: 400 }
      );
    }

    const created = await prisma.vehicles.create({
      data: {
        vehicle_no: vehicle_no.trim(),
        vehicle_name: vehicle_name.trim(),
        vehicle_type: vehicle_type || "PICKUP",
        capacity_info: capacity_info?.trim() || null,
        default_driver_id: default_driver_id ? BigInt(default_driver_id) : null,
        status: status || "ACTIVE",
        note: note?.trim() || null,
        user_id: BigInt(authResult.user.id),
      },
    });

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "CREATE",
        module: "Vehicles",
        entityId: String(created.id),
        description: `Added vehicle ${created.vehicle_no} (${created.vehicle_name})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "নতুন গাড়ি সফলভাবে যুক্ত হয়েছে!",
      data: { id: Number(created.id), vehicle_no: created.vehicle_no },
    });
  } catch (error: any) {
    const msg =
      error?.code === "P2002"
        ? "এই নম্বরের গাড়ি ইতিমধ্যে নিবন্ধিত আছে!"
        : error?.message || "গাড়ি সংরক্ষণ ব্যর্থ হয়েছে";
    return NextResponse.json({ status: "fail", message: msg }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const { id, vehicle_no, vehicle_name, vehicle_type, capacity_info, default_driver_id, status, note } = body;
    if (!id) {
      return NextResponse.json({ status: "fail", message: "গাড়ির আইডি আবশ্যক" }, { status: 400 });
    }

    await prisma.vehicles.update({
      where: { id: BigInt(id) },
      data: {
        ...(vehicle_no ? { vehicle_no: vehicle_no.trim() } : {}),
        ...(vehicle_name ? { vehicle_name: vehicle_name.trim() } : {}),
        ...(vehicle_type ? { vehicle_type } : {}),
        capacity_info: capacity_info !== undefined ? capacity_info?.trim() || null : undefined,
        default_driver_id: default_driver_id ? BigInt(default_driver_id) : null,
        ...(status ? { status } : {}),
        note: note !== undefined ? note?.trim() || null : undefined,
      },
    });

    return NextResponse.json({
      status: "success",
      message: "গাড়ির তথ্য সফলভাবে হালনাগাদ হয়েছে!",
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "গাড়ি হালনাগাদ ব্যর্থ হয়েছে" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ status: "fail", message: "আইডি আবশ্যক" }, { status: 400 });
    }

    const vId = BigInt(id);
    const [tripCount, expCount] = await Promise.all([
      prisma.vehicle_trips.count({ where: { vehicle_id: vId } }),
      prisma.vehicle_expenses.count({ where: { vehicle_id: vId } }),
    ]);

    if (tripCount > 0 || expCount > 0) {
      return NextResponse.json(
        {
          status: "fail",
          message: `এই গাড়ির অধীনে ${tripCount}টি ট্রিপ এবং ${expCount}টি খরচের হিসাব আছে। তাই মুছে ফেলা যাবে না (প্রয়োজনে স্ট্যাটাস INACTIVE করুন)।`,
        },
        { status: 400 }
      );
    }

    await prisma.vehicles.delete({ where: { id: vId } });
    return NextResponse.json({ status: "success", message: "গাড়ি সফলভাবে মুছে ফেলা হয়েছে!" });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "গাড়ি মুছে ফেলা যায়নি" },
      { status: 400 }
    );
  }
}
