import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const staff = await prisma.vehicle_staff.findMany({ orderBy: { id: "desc" } });
    return NextResponse.json({
      status: "success",
      data: staff.map((s) => ({
        id: Number(s.id),
        name: s.name,
        mobile: s.mobile,
        staff_role: s.staff_role,
        license_no: s.license_no || "",
        address: s.address || "",
        monthly_salary: Number(s.monthly_salary || 0),
        per_trip_rate: Number(s.per_trip_rate || 0),
        status: s.status,
        note: s.note || "",
      })),
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const { name, mobile, staff_role, license_no, address, monthly_salary, per_trip_rate, note } = body;

    if (!name?.trim() || !mobile?.trim()) {
      return NextResponse.json(
        { status: "fail", message: "নাম এবং মোবাইল নম্বর আবশ্যক" },
        { status: 400 }
      );
    }

    const created = await prisma.vehicle_staff.create({
      data: {
        name: name.trim(),
        mobile: mobile.trim(),
        staff_role: staff_role || "DRIVER",
        license_no: license_no?.trim() || null,
        address: address?.trim() || null,
        monthly_salary: new Prisma.Decimal(Number(monthly_salary || 0).toFixed(2)),
        per_trip_rate: new Prisma.Decimal(Number(per_trip_rate || 0).toFixed(2)),
        status: "ACTIVE",
        note: note?.trim() || null,
        user_id: BigInt(authResult.user.id),
      },
    });

    return NextResponse.json({
      status: "success",
      message: `${staff_role === "LOADER" ? "লোডার / লেবার" : "ড্রাইভার"} সফলভাবে যুক্ত হয়েছে!`,
      data: { id: Number(created.id), name: created.name },
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message || "সংরক্ষণ ব্যর্থ" }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const { id, name, mobile, staff_role, license_no, address, monthly_salary, per_trip_rate, status, note } = body;
    if (!id) return NextResponse.json({ status: "fail", message: "আইডি আবশ্যক" }, { status: 400 });

    await prisma.vehicle_staff.update({
      where: { id: BigInt(id) },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(mobile ? { mobile: mobile.trim() } : {}),
        ...(staff_role ? { staff_role } : {}),
        license_no: license_no !== undefined ? license_no?.trim() || null : undefined,
        address: address !== undefined ? address?.trim() || null : undefined,
        ...(monthly_salary !== undefined
          ? { monthly_salary: new Prisma.Decimal(Number(monthly_salary || 0).toFixed(2)) }
          : {}),
        ...(per_trip_rate !== undefined
          ? { per_trip_rate: new Prisma.Decimal(Number(per_trip_rate || 0).toFixed(2)) }
          : {}),
        ...(status ? { status } : {}),
        note: note !== undefined ? note?.trim() || null : undefined,
      },
    });

    return NextResponse.json({ status: "success", message: "তথ্য সফলভাবে হালনাগাদ হয়েছে!" });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message || "হালনাগাদ ব্যর্থ" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ status: "fail", message: "আইডি আবশ্যক" }, { status: 400 });

    await prisma.vehicle_staff.delete({ where: { id: BigInt(id) } });
    return NextResponse.json({ status: "success", message: "সফলভাবে মুছে ফেলা হয়েছে!" });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message || "মুছে ফেলা যায়নি" }, { status: 400 });
  }
}
