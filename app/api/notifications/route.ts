import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";

export interface NotificationItem {
  id: string;
  type: "stock" | "sale" | "due" | "log";
  title: string;
  description: string;
  badge: string;
  badgeColor: "rose" | "amber" | "emerald" | "blue";
  link: string;
  timestamp: string;
}

export async function GET(req: NextRequest) {
  try {
    const today = new Date();

    const [allCustomers, allProducts, recentDueOrders, recentSales, recentLogs] = await Promise.all([
      // Check all customers for 15 Lakh (1,500,000) Due Limit Alert!
      prisma.customers.findMany({
        select: {
          id: true,
          customer_id: true,
          customer_name: true,
          mobile: true,
          previous_due_amount: true,
          credit_limit: true,
          customer_status: true,
          updated_at: true,
        },
        orderBy: { id: "desc" },
      }),

      // Products with low or zero stock
      prisma.products.findMany({
        take: 100,
        orderBy: { id: "desc" },
        select: {
          id: true,
          product_name: true,
          quantity: true,
          updated_at: true,
        },
      }),

      // Unpaid or partial orders with due amount
      prisma.orders.findMany({
        where: {
          due_amount: { gt: 0 },
        },
        take: 10,
        orderBy: { id: "desc" },
        include: {
          customers: {
            select: { customer_name: true },
          },
        },
      }),

      // Latest completed or paid orders
      prisma.orders.findMany({
        take: 5,
        orderBy: { id: "desc" },
        include: {
          customers: {
            select: { customer_name: true },
          },
        },
      }),

      // Latest user activity audit logs
      prisma.audit_logs.findMany({
        take: 8,
        orderBy: { id: "desc" },
        include: {
          users: {
            select: { name: true, role: true },
          },
        },
      }),
    ]);

    const notifications: NotificationItem[] = [];

    // 1. HIGH-PRIORITY: Customer Due Limit Crossed Alert (Default ৳ 15,00,000 / 15 Lakh!)
    let overLimitCount = 0;
    for (const c of allCustomers) {
      const dueAmt = parseFloat(c.previous_due_amount || "0") || 0;
      const limitAmt = Number(c.credit_limit || BRAND.DEFAULT_DUE_LIMIT);
      if (dueAmt >= limitAmt && dueAmt > 0) {
        overLimitCount++;
        const excess = Math.max(0, dueAmt - limitAmt);
        const closedTag = c.customer_status === "CLOSED" ? " [ক্লোজড]" : "";
        notifications.push({
          id: `due-limit-${c.id}`,
          type: "due",
          title: `বকেয়া লিমিট ক্রস: ${c.customer_name}${closedTag}`,
          description: `মোট বকেয়া ৳ ${dueAmt.toLocaleString("en-IN", { minimumFractionDigits: 2 })} — লিমিট (৳ ${limitAmt.toLocaleString("en-IN")}) অতিক্রম করেছে${excess > 0 ? ` (+৳ ${excess.toLocaleString("en-IN")})` : ""}! মোবাইল: ${c.mobile}`,
          badge: "১৫ লক্ষ+ লিমিট",
          badgeColor: "rose",
          link: `/customers/${c.id}`,
          timestamp: c.updated_at ? c.updated_at.toISOString() : new Date().toISOString(),
        });
      }
    }

    // 2. Filter low stock and out-of-stock products
    for (const p of allProducts) {
      const qty = parseFloat(p.quantity || "0");
      if (qty <= 0) {
        notifications.push({
          id: `out-stock-${p.id}`,
          type: "stock",
          title: "Out of Stock Alert",
          description: `"${p.product_name}" is currently sold out! Please restock.`,
          badge: "0 Qty",
          badgeColor: "rose",
          link: "/inventory?filter=out",
          timestamp: p.updated_at ? p.updated_at.toISOString() : new Date().toISOString(),
        });
      } else if (qty <= 5) {
        notifications.push({
          id: `low-stock-${p.id}`,
          type: "stock",
          title: "Low Stock Warning",
          description: `"${p.product_name}" has only ${qty} units remaining.`,
          badge: `${qty} left`,
          badgeColor: "amber",
          link: "/inventory?filter=low",
          timestamp: p.updated_at ? p.updated_at.toISOString() : new Date().toISOString(),
        });
      }
      if (notifications.filter((n) => n.type === "stock").length >= 10) break;
    }

    // Add recent due notifications
    for (const ord of recentDueOrders) {
      const dueVal = parseFloat(String(ord.due_amount || 0));
      if (dueVal > 0) {
        notifications.push({
          id: `due-${ord.id}`,
          type: "due",
          title: `Pending Due: ${ord.order_no}`,
          description: `${ord.customers?.customer_name || "Customer"} owes ৳ ${dueVal.toLocaleString("en-BD", { minimumFractionDigits: 2 })}`,
          badge: `৳ ${dueVal.toFixed(0)} Due`,
          badgeColor: "rose",
          link: `/invoices`,
          timestamp: ord.created_at ? ord.created_at.toISOString() : new Date().toISOString(),
        });
      }
    }

    // Add recent sales notifications
    for (const s of recentSales) {
      notifications.push({
        id: `sale-${s.id}`,
        type: "sale",
        title: `Recent Sale: ${s.order_no}`,
        description: `Order completed for ${s.customers?.customer_name || "Customer"}${Number(s.due_amount || 0) > 0 ? " (Due Pending)" : " (Paid)"}`,
        badge: `৳ ${parseFloat(String(s.sub_total || 0)).toFixed(0)}`,
        badgeColor: "emerald",
        link: `/invoices`,
        timestamp: s.created_at ? s.created_at.toISOString() : new Date().toISOString(),
      });
    }

    // Add recent audit activity logs
    for (const l of recentLogs) {
      let desc = "";
      if (l.new_values) {
        try {
          const parsed = JSON.parse(l.new_values);
          desc = parsed.description || `${l.action} on ${l.entity_type}`;
        } catch {
          desc = l.new_values;
        }
      } else {
        desc = `${l.action} on ${l.entity_type}`;
      }

      const userName = l.users?.name || "System";
      const badgeColor: "blue" | "emerald" | "amber" | "rose" =
        l.action === "DELETE"
          ? "rose"
          : l.action === "LOGIN" || l.action === "LOGOUT"
          ? "blue"
          : l.action === "UPDATE"
          ? "amber"
          : "emerald";

      notifications.push({
        id: `log-${l.id}`,
        type: "log",
        title: `${userName}: ${l.action}`,
        description: desc,
        badge: l.entity_type,
        badgeColor,
        link: `/user-logs`,
        timestamp: l.created_at ? l.created_at.toISOString() : new Date().toISOString(),
      });
    }

    const lowStockCount = notifications.filter((n) => n.type === "stock").length;
    const dueCount = notifications.filter((n) => n.type === "due").length;
    const salesCount = notifications.filter((n) => n.type === "sale").length;
    const logCount = notifications.filter((n) => n.type === "log").length;

    return NextResponse.json({
      status: "success",
      data: {
        totalCount: notifications.length,
        overLimitCount,
        lowStockCount,
        dueCount,
        salesCount,
        logCount,
        items: notifications,
      },
    });
  } catch (err: any) {
    console.error("Notifications API error:", err);
    return NextResponse.json(
      { status: "error", message: err?.message || "Failed to fetch notifications" },
      { status: 500 }
    );
  }
}
