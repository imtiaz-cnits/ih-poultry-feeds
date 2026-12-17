import prisma from "@/lib/prisma";
import { BRAND } from "@/lib/brand";

export const PUBLIC_CUSTOMER_CODE = "PUBLIC-RETAIL";
export const PUBLIC_CUSTOMER_NAME = "পাবলিক কাস্টমার (খুচরা বিক্রয়)";
export const PUBLIC_CUSTOMER_MOBILE = "01700-000000";

export function isPublicCustomerRecord(c: {
  customer_id?: string | null;
  customer_status?: string | null;
  customer_name?: string | null;
  mobile?: string | null;
}): boolean {
  if (!c) return false;
  if (String(c.customer_status || "").toUpperCase() === "PUBLIC") return true;
  if (String(c.customer_id || "").toUpperCase() === PUBLIC_CUSTOMER_CODE) return true;
  const name = String(c.customer_name || "").trim();
  if (
    String(c.mobile || "").trim() === PUBLIC_CUSTOMER_MOBILE &&
    (name.includes("খুচরা") || name.includes("পাবলিক") || name.toLowerCase().includes("walk"))
  ) {
    return true;
  }
  return false;
}

/**
 * Ensures the single canonical fixed Public Customer exists in `customers`
 * with `customer_status = "PUBLIC"` so:
 *  - It appears ONLY in the Sales Portal Customer dropdown (never in /customers, /customer-dues, /exchange, etc.)
 *  - Every invoice sold under Public Customer is stored as a normal Cash Memo in `orders`!
 */
export async function getOrCreatePublicCustomer(fallbackUserId?: number) {
  let existing = await prisma.customers.findFirst({
    where: {
      OR: [
        { customer_status: "PUBLIC" },
        { customer_id: PUBLIC_CUSTOMER_CODE },
        {
          mobile: PUBLIC_CUSTOMER_MOBILE,
          OR: [
            { customer_name: { contains: "খুচরা" } },
            { customer_name: { contains: "পাবলিক" } },
            { customer_name: { contains: "Walk" } },
          ],
        },
      ],
    },
    orderBy: { id: "asc" },
  });

  if (existing) {
    if (
      existing.customer_status !== "PUBLIC" ||
      existing.customer_name !== PUBLIC_CUSTOMER_NAME
    ) {
      try {
        existing = await prisma.customers.update({
          where: { id: existing.id },
          data: {
            customer_status: "PUBLIC",
            customer_name: PUBLIC_CUSTOMER_NAME,
            address_details: existing.address_details || "মেরিল রোড, পাবনা (খুচরা কাউন্টার)",
          },
        });
      } catch {
        // Fallback via raw SQL if Prisma client DMMF is older
        try {
          await prisma.$executeRawUnsafe(
            `UPDATE customers SET customer_status = 'PUBLIC', customer_name = ? WHERE id = ?`,
            PUBLIC_CUSTOMER_NAME,
            Number(existing.id)
          );
          existing = {
            ...existing,
            customer_status: "PUBLIC",
            customer_name: PUBLIC_CUSTOMER_NAME,
          };
        } catch {}
      }
    }
    return existing;
  }

  let uid = fallbackUserId;
  if (!uid) {
    const u = await prisma.users.findFirst({ select: { id: true } });
    uid = u ? Number(u.id) : 1;
  }

  const created = await prisma.customers.create({
    data: {
      customer_id: PUBLIC_CUSTOMER_CODE,
      customer_name: PUBLIC_CUSTOMER_NAME,
      mobile: PUBLIC_CUSTOMER_MOBILE,
      address_details: "মেরিল রোড, পাবনা (খুচরা কাউন্টার)",
      previous_due_amount: "0",
      customer_status: "PUBLIC",
      note: "সেলস পোর্টাল ফিক্সড পাবলিক / খুচরা কাস্টমার",
      user_id: BigInt(uid),
    },
  });

  try {
    await prisma.$executeRawUnsafe(
      `UPDATE customers SET credit_limit = ? WHERE id = ?`,
      BRAND.DEFAULT_DUE_LIMIT.toFixed(2),
      Number(created.id)
    );
  } catch {}

  return created;
}
