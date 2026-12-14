import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { recordActivity } from "@/lib/audit-service";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const product = await prisma.products.findUnique({
      where: { id: BigInt(id) },
      include: {
        categories: true,
        brands: true,
        units: true,
        sub_categories: true,
      },
    });

    if (!product) {
      return NextResponse.json({ status: "fail", message: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({
      status: "success",
      data: {
        ...product,
        id: Number(product.id),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    const updated = await prisma.products.update({
      where: { id: BigInt(id) },
      data: {
        product_name: body.product_name ? body.product_name.trim() : undefined,
        product_code: body.product_code !== undefined ? body.product_code : undefined,
        cost_price: body.cost_price !== undefined ? String(body.cost_price) : undefined,
        sell_price: body.sell_price !== undefined ? String(body.sell_price) : undefined,
        quantity: body.quantity !== undefined ? String(body.quantity) : undefined,
        tile_size: body.tile_size !== undefined ? (body.tile_size ? String(body.tile_size).trim() : null) : undefined,
        sqft_per_box: body.sqft_per_box !== undefined ? (body.sqft_per_box ? String(body.sqft_per_box).trim() : null) : undefined,
        pcs_per_box: body.pcs_per_box !== undefined ? (body.pcs_per_box ? String(body.pcs_per_box).trim() : null) : undefined,
        grade: body.grade !== undefined ? (body.grade ? String(body.grade).trim() : null) : undefined,
        surface_finish: body.surface_finish !== undefined ? (body.surface_finish ? String(body.surface_finish).trim() : null) : undefined,
        door_side: body.door_side !== undefined ? (body.door_side ? String(body.door_side).trim() : null) : undefined,
        brand_id: body.brand_id ? BigInt(body.brand_id) : undefined,
        category_id: body.category_id ? BigInt(body.category_id) : undefined,
        sub_category_id: body.sub_category_id ? BigInt(body.sub_category_id) : undefined,
        unit_id: body.unit_id ? BigInt(body.unit_id) : undefined,
        img_url: body.img_url !== undefined ? body.img_url : undefined,
        status: body.status !== undefined ? body.status : undefined,
      },
      include: { categories: { select: { category_name: true } } },
    });

    // Bidirectional Sync with Sector Stock Modules (Feed & Chicks/Flocks)
    try {
      const catLower = (updated.categories?.category_name || "").toLowerCase();
      const nameLower = (updated.product_name || "").toLowerCase();
      const isFeedCat = catLower.includes("ফিড") || catLower.includes("feed") || nameLower.includes("ফিড") || nameLower.includes("feed");
      const sf = String(updated.surface_finish || "");

      if (sf.startsWith("FLOCK:")) {
        const fidStr = sf.replace("FLOCK:", "").trim();
        if (/^\d+$/.test(fidStr)) {
          await prisma.poultry_flocks.update({
            where: { id: BigInt(fidStr) },
            data: {
              ...(body.quantity !== undefined ? { current_birds_count: Math.max(0, Math.round(Number(body.quantity) || 0)) } : {}),
              ...(body.cost_price !== undefined ? { cost_price_per_bird: Number(body.cost_price) || 0 } : {}),
              ...(body.sell_price !== undefined ? { sell_price_per_bird: Number(body.sell_price) || 0 } : {}),
              ...(body.product_name ? { breed: updated.product_name.trim() } : {}),
            },
          });
        }
      } else if (
        !isFeedCat &&
        !sf.startsWith("EGG") &&
        (catLower.includes("বাচ্চা") || catLower.includes("chick") || catLower.includes("মুরগি") || catLower.includes("poultry"))
      ) {
        const qtyInt = Math.max(0, Math.round(parseFloat(updated.quantity || "0") || 0));
        const codes = Array.isArray(updated.product_code) ? (updated.product_code as string[]) : [];
        const flockCode = codes[0] || `CHK-${updated.id}`;
        const existingFlock = await prisma.poultry_flocks.findFirst({
          where: { flock_code: flockCode },
        });
        const flockRow = existingFlock
          ? await prisma.poultry_flocks.update({
              where: { id: existingFlock.id },
              data: {
                breed: updated.product_name,
                current_birds_count: qtyInt,
                cost_price_per_bird: Number(updated.cost_price || 0) || 0,
                sell_price_per_bird: Number(updated.sell_price || 0) || 0,
              },
            })
          : await prisma.poultry_flocks.create({
              data: {
                flock_code: flockCode,
                shed_name: updated.categories?.category_name || "বাচ্চা ও মুরগি স্টক",
                breed: updated.product_name,
                flock_purpose: "CHICK_TRADING",
                cost_price_per_bird: Number(updated.cost_price || 0) || 0,
                sell_price_per_bird: Number(updated.sell_price || 0) || 0,
                initial_chicks_count: qtyInt,
                current_birds_count: qtyInt,
                housing_date: new Date(),
                status: "ACTIVE",
                feed_consumed_kg: 0,
                total_expenses: 0,
                user_id: updated.user_id,
              },
            });
        await prisma.products.update({
          where: { id: updated.id },
          data: { surface_finish: `FLOCK:${flockRow.id}`, grade: "CHICK" },
        });
      }

      if (isFeedCat) {
        const isFish = catLower.includes("fish") || catLower.includes("মাছ") || nameLower.includes("মাছ") || nameLower.includes("fish");
        const weightMatch = updated.product_name.match(/(\d+(?:\.\d+)?)\s*(?:কেজি|kg)/i);
        const bagWeightKg = weightMatch ? Number(weightMatch[1]) : isFish ? 25 : 50;
        await prisma.feed_products.upsert({
          where: { product_id: updated.id },
          update: {
            feed_type: isFish ? "Fish Feed" : "Poultry Feed",
            target_type: isFish ? "FISH" : "POULTRY",
            bag_weight_kg: bagWeightKg,
          },
          create: {
            product_id: updated.id,
            feed_type: isFish ? "Fish Feed" : "Poultry Feed",
            target_type: isFish ? "FISH" : "POULTRY",
            bag_weight_kg: bagWeightKg,
            user_id: updated.user_id,
          },
        });
      } else {
        await prisma.feed_products.deleteMany({ where: { product_id: updated.id } });
      }
    } catch {}

    try {
      const authUser = await getAuthUser(req);
      if (authUser) {
        await recordActivity({
          req,
          userId: authUser.id,
          action: "UPDATE",
          module: "Products",
          entityId: String(updated.id),
          description: `Updated product "${updated.product_name}" (Code: ${updated.product_code || "-"}, Sell Price: ৳ ${updated.sell_price})`,
        });
      }
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Product updated successfully",
      data: {
        ...updated,
        id: Number(updated.id),
        brand_id: Number(updated.brand_id),
        category_id: Number(updated.category_id),
        sub_category_id: updated.sub_category_id ? Number(updated.sub_category_id) : null,
        unit_id: updated.unit_id ? Number(updated.unit_id) : null,
        user_id: Number(updated.user_id),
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
    const { id } = await params;
    const prodId = BigInt(id);
    const { searchParams } = new URL(req.url);
    const unlinkOnly = searchParams.get("unlink_only") === "1";

    const [orderCount, purchaseCount, returnCount, challanCount] = await Promise.all([
      prisma.order_details.count({ where: { product_id: prodId } }),
      prisma.purchase_order_details.count({ where: { product_id: prodId } }),
      prisma.product_returns.count({ where: { product_id: prodId } }),
      prisma.challan_items.count({ where: { product_id: prodId } }),
    ]);

    const existingProduct = await prisma.products.findUnique({
      where: { id: prodId },
      select: { id: true, product_name: true, product_code: true },
    });

    if (orderCount > 0 || purchaseCount > 0 || returnCount > 0 || challanCount > 0) {
      if (unlinkOnly) {
        // Soft-remove from active products & unlink from shed stock while preserving past invoice references
        await prisma.products.update({
          where: { id: prodId },
          data: {
            status: "deleted",
            surface_finish: null,
            quantity: "0",
          },
        });
        return NextResponse.json({
          status: "success",
          message: "প্রোডাক্ট তালিকা থেকে সফলভাবে মুছে ফেলা হয়েছে",
        });
      }

      return NextResponse.json(
        {
          status: "fail",
          message: `এই পণ্যের সাথে পূর্বের লেনদেন যুক্ত থাকায় মুছে ফেলা সম্ভব নয় (${orderCount} বিক্রয়, ${purchaseCount} ক্রয়)।`,
        },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.stock_movements.deleteMany({ where: { product_id: prodId } });
      await tx.products.delete({ where: { id: prodId } });
    });

    try {
      const authUser = await getAuthUser(req);
      if (authUser) {
        await recordActivity({
          req,
          userId: authUser.id,
          action: "DELETE",
          module: "Products",
          entityId: String(prodId),
          description: `Deleted product "${existingProduct?.product_name || prodId}" (${existingProduct?.product_code || "-"})`,
        });
      }
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Product deleted successfully",
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message || "Failed to delete product" }, { status: 500 });
  }
}
