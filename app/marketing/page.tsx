import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import OverviewClient, { OverviewCalendarItem, type MarketingOverviewData } from "./overview-client";

export const metadata: Metadata = {
  title: "Vue d'ensemble",
};

export const dynamic = "force-dynamic";

export default async function MarketingOverviewPage() {
  const supabase = await createClient();

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  const startOfMonthIso = new Date(currentYear, now.getMonth(), 1).toISOString();
  const endOfMonthIso = new Date(currentYear, now.getMonth() + 1, 0, 23, 59, 59).toISOString();
  const thirtyDaysAgoIso = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [
    promosRes,
    upcomingCalendarRes,
    monthCalendarRes,
    campaignsRes,
    loyaltyCustomersCountRes,
    loyaltyTxRecentRes,
    loyaltyTx30dRes,
    budgetsRes,
  ] = await Promise.all([
    supabase
      .from("active_promos")
      .select("id, promo_name, discount_percent, initial_stock, product_ids, hs_codes, status, start_date, end_date")
      .in("status", ["active", "paused"])
      .order("created_at", { ascending: false })
      .limit(6),

    supabase
      .from("marketing_calendar")
      .select("id, title, platform, task_type, status, scheduled_at, budget")
      .in("status", ["scheduled", "draft"])
      .gte("scheduled_at", now.toISOString())
      .order("scheduled_at", { ascending: true })
      .limit(5),

    supabase
      .from("marketing_calendar")
      .select("id, budget, status")
      .gte("scheduled_at", startOfMonthIso)
      .lte("scheduled_at", endOfMonthIso),

    supabase
      .from("campaigns")
      .select("id, budget, status")
      .eq("status", "active"),

    supabase
      .from("loyalty_customers")
      .select("id", { count: "exact", head: true }),

    supabase
      .from("loyalty_transactions")
      .select("id, order_name, partner_name, pos_name, amount, points_earned, sent_at")
      .order("sent_at", { ascending: false })
      .limit(5),

    supabase
      .from("loyalty_transactions")
      .select("amount, points_earned")
      .gte("sent_at", thirtyDaysAgoIso),

    supabase
      .from("revenue_budgets")
      .select("segment, target_amount")
      .eq("month", currentMonth)
      .eq("year", currentYear),
  ]);

  const rawPromos = promosRes.data ?? [];
  const promos: MarketingOverviewData["promos"] = rawPromos.map((p) => ({
    id: p.id,
    promo_name: p.promo_name,
    discount_percent: p.discount_percent,
    initial_stock: p.initial_stock,
    refs_count: Math.max(p.hs_codes?.length ?? 0, p.product_ids?.length ?? 0),
    status: (p.status ?? "active") as "active" | "paused" | "expired",
    start_date: p.start_date,
    end_date: p.end_date,
  }));

  const activePromos = promos.filter((p) => p.status === "active");
  const totalPromoRefs = activePromos.reduce((sum, p) => sum + p.refs_count, 0);

  const monthCalendar = monthCalendarRes.data ?? [];
  const monthCalendarBudget = monthCalendar
    .filter((item) => item.status !== "cancelled")
    .reduce((sum, item) => sum + Number(item.budget ?? 0), 0);

  const activeCampaigns = campaignsRes.data ?? [];
  const activeCampaignsBudget = activeCampaigns.reduce(
    (sum, c) => sum + Number(c.budget ?? 0),
    0
  );

  const loyaltyTx30d = loyaltyTx30dRes.data ?? [];
  const loyaltyRevenue30d = loyaltyTx30d.reduce((sum, t) => sum + Number(t.amount ?? 0), 0);
  const loyaltyPoints30d = loyaltyTx30d.reduce((sum, t) => sum + Number(t.points_earned ?? 0), 0);

  const budgets = budgetsRes.data ?? [];
  const segments: Array<"Femme" | "Enfant" | "Beauty" | "Autres"> = [
    "Femme",
    "Enfant",
    "Beauty",
    "Autres",
  ];
  const segmentBudgets = segments.map((segment) => ({
    segment,
    target_amount: budgets
      .filter((b) => b.segment === segment)
      .reduce((sum, b) => sum + Number(b.target_amount ?? 0), 0),
  }));

  const monthLabel = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
  }).format(now);

  const data: MarketingOverviewData = {
    monthLabel,
    kpis: {
      activePromosCount: activePromos.length,
      pausedPromosCount: promos.length - activePromos.length,
      totalPromoRefs,
      totalBudget: activeCampaignsBudget + monthCalendarBudget,
      activeCampaignsCount: activeCampaigns.length,
      scheduledCount: monthCalendar.filter((i) => i.status === "scheduled").length,
      publishedCount: monthCalendar.filter((i) => i.status === "published").length,
      loyaltyCustomersCount: loyaltyCustomersCountRes.count ?? 0,
      loyaltyRevenue30d,
      loyaltyPoints30d,
    },
    upcomingCalendar: (upcomingCalendarRes.data ?? []).map((item) => ({
      id: item.id,
      title: item.title,
      platform: item.platform as OverviewCalendarItem["platform"],
      task_type: item.task_type as OverviewCalendarItem["task_type"],
      status: (item.status ?? "scheduled") as OverviewCalendarItem["status"],
      scheduled_at: item.scheduled_at,
      budget: Number(item.budget ?? 0),
    })),
    promos,
    segmentBudgets,
    recentLoyaltyTx: (loyaltyTxRecentRes.data ?? []).map((tx) => ({
      id: tx.id,
      order_name: tx.order_name,
      partner_name: tx.partner_name,
      pos_name: tx.pos_name,
      amount: Number(tx.amount ?? 0),
      points_earned: tx.points_earned,
      sent_at: tx.sent_at,
    })),
  };

  return <OverviewClient data={data} />;
}