import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { getServerAuth } from "@/lib/supabase/server";
import MarketingShell from "./marketing-shell";

export const metadata: Metadata = {
  title: { default: "Marketing | Pyiurs", template: "%s | Marketing" },
  description: "Pilotage marketing : promotions, campagnes publicitaires, calendrier et fidélité.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

async function resolveCurrentPath(): Promise<string> {
  const h = await headers();
  return h.get("x-pathname") ?? "/marketing";
}

export default async function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await getServerAuth();

  if (!auth.user) {
    const next = await resolveCurrentPath();
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  if (!auth.profile) {
    redirect("/unauthorized?reason=missing_profile");
  }

  const { role } = auth.profile;
  if (role !== "admin" && role !== "manager") {
    redirect("/unauthorized?reason=insufficient_permissions");
  }

  return <MarketingShell role={role}>{children}</MarketingShell>;
}