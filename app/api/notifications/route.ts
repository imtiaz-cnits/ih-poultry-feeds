import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { BRAND } from "@/lib/brand";
import { buildPartyDueSummary, fetchPartyDueMetaMap } from "@/lib/due-schedule-service";
import { isPublicCustomerRecord } from "@/lib/public-customer-service";

export const dynamic = "force-dynamic";

export interface NotificationItem {
  id: string;
  type: "stock" | "sale" | "due" | "overdue" | "log";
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

    const [allCustomers, allSuppliers, allProducts, recentDueOrders, recentSales, recentLogs] = await Promise.all([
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

      prisma.suppliers.findMany({
        select: {
          id: true,
          supplier_id: true,
          name: true,
          company: true,
          mobile: true,
          purchase_payable_amount: true,
          supplier_status: true,
          updated_at: true,
        },
        orderBy: { id: "desc" },
      }),

      // Products with low or zero stock (exclude system/deleted)
      prisma.products.findMany({
        where: { status: "active" },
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

    const [custMetaMap, suppMetaMap] = await Promise.all([
      fetchPartyDueMetaMap("CUSTOMER"),
      fetchPartyDueMetaMap("SUPPLIER"),
    ]);

    const notifications: NotificationItem[] = [];

    // 1. HIGH-PRIORITY: Customer Variable Due Limit & Due Date Range / Step-by-Step Overdue Alerts
    let overLimitCount = 0;
    let overdueScheduleCount = 0;
    for (const c of allCustomers) {
      if (isPublicCustomerRecord(c)) continue;
      const dueAmt = parseFloat(c.previous_due_amount || "0") || 0;
      const meta = custMetaMap.get(Number(c.id));
      const limitAmt = meta?.creditLimit ?? Number(c.credit_limit || BRAND.DEFAULT_DUE_LIMIT);
      const closedTag = c.customer_status === "CLOSED" ? " [ক্লোজড]" : "";
      if (dueAmt >= limitAmt && dueAmt > 0) {
        overLimitCount++;
        const excess = Math.max(0, dueAmt - limitAmt);
        notifications.push({
          id: `due-limit-${c.id}`,
          type: "due",
          title: `বকেয়া লিমিট ক্রস: ${c.customer_name}${closedTag}`,
          description: `মোট বকেয়া ৳ ${dueAmt.toLocaleString("en-IN", { minimumFractionDigits: 2 })} — নির্ধারিত লিমিট (৳ ${limitAmt.toLocaleString("en-IN")}) অতিক্রম করেছে${excess > 0 ? ` (+৳ ${excess.toLocaleString("en-IN")})` : ""}! মোবাইল: ${c.mobile}`,
          badge: "লিমিট ক্রস",
          badgeColor: "rose",
          link: `/customers/${c.id}`,
          timestamp: c.updated_at ? c.updated_at.toISOString() : new Date().toISOString(),
        });
      }

      const schedule = buildPartyDueSummary(dueAmt, meta, today);
      if (schedule.isOverdue) {
        overdueScheduleCount++;
        const overdueDesc =
          schedule.overdueAmount > 0 && schedule.installments.length > 0
            ? `মেয়াদ উত্তীর্ণ ধাপ: ৳ ${schedule.overdueAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })} (${schedule.label}) • ${schedule.overdueDays} দিন পার হয়েছে • মোট বকেয়া: ৳ ${dueAmt.toLocaleString("en-IN", { minimumFractionDigits: 2 })} • মোবাইল: ${c.mobile}`
            : `মোট বকেয়া ৳ ${dueAmt.toLocaleString("en-IN", { minimumFractionDigits: 2 })} — নির্ধারিত তারিখ (${schedule.label}) ${schedule.overdueDays} দিন আগে পার হয়েছে! মোবাইল: ${c.mobile}`;
        notifications.push({
          id: `due-overdue-cust-${c.id}`,
          type: "overdue",
          title: `বিলের মেয়াদ উত্তীর্ণ: ${c.customer_name}${closedTag}`,
          description: overdueDesc,
          badge: `${schedule.overdueDays} দিন উত্তীর্ণ`,
          badgeColor: "rose",
          link: `/customers/${c.id}`,
          timestamp: today.toISOString(),
        });
      }
    }

    // 1B. HIGH-PRIORITY: Supplier Variable Payable Limit & Due Date Range / Step-by-Step Overdue Alerts
    for (const s of allSuppliers) {
      const payableAmt = parseFloat(s.purchase_payable_amount || "0") || 0;
      const meta = suppMetaMap.get(Number(s.id));
      const limitAmt = meta?.creditLimit ?? BRAND.DEFAULT_DUE_LIMIT;
      if (payableAmt >= limitAmt && payableAmt > 0) {
        overLimitCount++;
        notifications.push({
          id: `supp-limit-${s.id}`,
          type: "due",
          title: `মহাজন দেনা লিমিট ক্রস: ${s.name}`,
          description: `মোট দেনা ৳ ${payableAmt.toLocaleString("en-IN", { minimumFractionDigits: 2 })} — লিমিট (৳ ${limitAmt.toLocaleString("en-IN")}) অতিক্রম করেছে! মোবাইল: ${s.mobile}`,
          badge: "মহাজন লিমিট",
          badgeColor: "rose",
          link: `/suppliers/${s.id}`,
          timestamp: s.updated_at ? s.updated_at.toISOString() : today.toISOString(),
        });
      }

      const schedule = buildPartyDueSummary(payableAmt, meta, today);
      if (schedule.isOverdue) {
        overdueScheduleCount++;
        notifications.push({
          id: `due-overdue-supp-${s.id}`,
          type: "overdue",
          title: `মহাজন বিলের মেয়াদ উত্তীর্ণ: ${s.name}`,
          description: `দেনা ৳ ${payableAmt.toLocaleString("en-IN", { minimumFractionDigits: 2 })} — নির্ধারিত তারিখ (${schedule.label}) ${schedule.overdueDays} দিন আগে পার হয়েছে! মোবাইল: ${s.mobile}`,
          badge: `মহাজন ${schedule.overdueDays} দিন`,
          badgeColor: "amber",
          link: `/suppliers/${s.id}`,
          timestamp: today.toISOString(),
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
        badgeColor: "blue",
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
          : l.action === "UPDATE"
          ? "amber"
          : "blue";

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
        overdueScheduleCount,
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
