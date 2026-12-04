import type { NavGroup } from "@/components/new-ui/layout/app-sidebar";
import type { UserRole } from "@/lib/constants";
import {
  LayoutDashboard,
  Percent,
  CalendarDays,
  TrendingUp,
  Coins,
} from "lucide-react";

const MARKETING_ROLES: UserRole[] = ["admin", "manager"];

export const MARKETING_NAV_GROUPS: NavGroup[] = [
  {
    id: "overview-group",
    title: "Pilotage",
    items: [
      {
        id: "marketing-overview",
        label: "Vue d'ensemble",
        icon: LayoutDashboard,
        path: "/marketing",
        roles: MARKETING_ROLES,
      },
    ],
  },
  {
    id: "promos-group",
    title: "Offres & Promotions",
    items: [
      {
        id: "active-promos",
        label: "Gestion des Promos",
        icon: Percent,
        path: "/marketing/promos",
        roles: MARKETING_ROLES,
      },
    ],
  },
  {
    id: "campaigns-group",
    title: "Acquisition & Fidélité",
    items: [
      {
        id: "marketing-calendar",
        label: "Calendrier Marketing",
        icon: CalendarDays,
        path: "/marketing/calendar",
        roles: MARKETING_ROLES,
      },
      {
        id: "marketing-roi",
        label: "Analytique & ROI",
        icon: TrendingUp,
        path: "/marketing/roi",
        roles: MARKETING_ROLES,
      },
      {
        id: "loyalty-program",
        label: "Programme Fidélité",
        icon: Coins,
        path: "/marketing/loyalty",
        roles: MARKETING_ROLES,
      },
    ],
  },
];