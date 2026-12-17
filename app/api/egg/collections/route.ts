import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  getEggPerformanceAndProfitability,
  addUnifiedEggCollection,
  adjustUnifiedEggStock,
  reverseEggCollection,
} from "@/lib/egg-service";
import { recordActivity } from "@/lib/audit-service";
import { calcCompoundEggPieces, formatEggsTrayPcs } from "@/lib/unit-calculator";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const report = await getEggPerformanceAndProfitability();
    return NextResponse.json({
      status: "success",
      data: report,
    });
  } catch (error: any) {
    console.error("Egg Collections GET Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to load egg records" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const body = await req.json();
    const {
      product_id,
      total_collected,
      quantity_pieces,
      extra_pieces = 0,
      unit = "piece",
      items,
      date,
      note,
      flock_id,
    } = body;

    let totalPieces = 0;
    if (Array.isArray(items) && items.length > 0) {
      for (const line of items) {
        totalPieces += calcCompoundEggPieces(
          Number(line.qty || 0),
          String(line.unit || "piece"),
          Number(line.extra_pieces || 0)
        );
      }
    } else {
      const rawQty = Number(quantity_pieces ?? total_collected ?? 0);
      totalPieces = calcCompoundEggPieces(rawQty, String(unit || "piece"), Number(extra_pieces || 0));
    }

    if (!totalPieces || totalPieces <= 0) {
      return NextResponse.json(
        { status: "fail", message: "সংগৃহীত ডিমের সঠিক পরিমাণ দিন" },
        { status: 400 }
      );
    }

    const result = await addUnifiedEggCollection({
      productId: product_id || null,
      quantityPieces: totalPieces,
      flockId: flock_id || null,
      date: date ? new Date(date) : new Date(),
      note: note || null,
      userId: authResult.user.id,
    });

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "CREATE",
        module: "Poultry & Egg",
        description: `Collected ${totalPieces} eggs (${formatEggsTrayPcs(totalPieces)}) into unified egg stock (New Total: ${result.totalPieces} pcs)`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: `${formatEggsTrayPcs(totalPieces)} (${totalPieces.toLocaleString("en-US")} পিস) ডিম স্টকে সফলভাবে যোগ হয়েছে! (মোট মজুত: ${formatEggsTrayPcs(result.totalPieces)})`,
      data: result,
    });
  } catch (error: any) {
    console.error("Egg Collection POST Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "ডিম সংগ্রহ সংরক্ষণ করা যায়নি" },
      { status: 400 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const body = await req.json();
    const { product_id, total_pieces, sell_price, note } = body;

    const piecesNum = Math.max(0, Math.floor(Number(total_pieces ?? 0)));
    const priceNum =
      sell_price !== undefined && sell_price !== "" ? Number(sell_price) : undefined;

    const result = await adjustUnifiedEggStock({
      productId: product_id || null,
      totalPieces: piecesNum,
      sellPrice: priceNum,
      note: note || null,
      userId: authResult.user.id,
    });

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "UPDATE",
        module: "Poultry & Egg",
        description: `Adjusted unified egg stock to ${piecesNum} pcs${priceNum !== undefined ? ` (Sell price: ৳${priceNum})` : ""}`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "ডিমের স্টক সফলভাবে সমন্বয় করা হয়েছে!",
      data: result,
    });
  } catch (error: any) {
    console.error("Egg Collection PUT Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "ডিমের স্টক সমন্বয় করা যায়নি" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { status: "fail", message: "Collection ID is required" },
        { status: 400 }
      );
    }

    const result = await reverseEggCollection(
      BigInt(id),
      authResult.user.id,
      "User requested collection voucher cancellation"
    );

    return NextResponse.json({
      status: "success",
      message: result.message || "ডিম সংগ্রহ রেকর্ড বাতিল করা হয়েছে",
      data: result,
    });
  } catch (error: any) {
    console.error("Egg Collection DELETE Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to reverse egg collection" },
      { status: 500 }
    );
  }
}
