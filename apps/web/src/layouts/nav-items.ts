import {
  BarChart3,
  Bell,
  Building2,
  CircleCheckBig,
  FileText,
  HandHeart,
  HardHat,
  Home,
  ListChecks,
  Map,
  Megaphone,
  Settings,
  Settings2,
  ShieldCheck,
  User,
  type LucideIcon,
} from "lucide-react";
import type { Messages } from "@/i18n/bs";

export interface NavItem {
  key: keyof Messages["nav"];
  icon: LucideIcon;
  to: (citySlug: string | null) => string;
  /** Exact match for the active state (home links). */
  end?: boolean;
}

/** Where city pages point before a city is chosen. Such a link is never the "current" page (all of them would be). */
export const CITY_PICKER_PATH = "/gradovi";

const cityPath = (citySlug: string | null, sub = "") => (citySlug ? `/${citySlug}${sub}` : CITY_PICKER_PATH);

export const PRIMARY_NAV: NavItem[] = [
  { key: "home", icon: Home, to: (c) => cityPath(c), end: true },
  { key: "map", icon: Map, to: (c) => cityPath(c, "/mapa") },
  { key: "feed", icon: ListChecks, to: (c) => cityPath(c, "/prijave") },
  { key: "resolved", icon: CircleCheckBig, to: (c) => cityPath(c, "/rijeseno") },
  { key: "initiatives", icon: HandHeart, to: (c) => cityPath(c, "/inicijative") },
  { key: "analytics", icon: BarChart3, to: (c) => cityPath(c, "/analitika") },
  { key: "board", icon: Megaphone, to: (c) => cityPath(c, "/oglasna-ploca") },
  { key: "institutions", icon: Building2, to: (c) => cityPath(c, "/institucije") },
];

export const ACCOUNT_NAV: NavItem[] = [
  { key: "myReports", icon: FileText, to: () => "/moje-prijave" },
  { key: "activity", icon: Bell, to: () => "/aktivnosti" },
  { key: "profile", icon: User, to: () => "/profil" },
  { key: "settings", icon: Settings, to: () => "/postavke" },
];

/** Field workers only (Phase 14.4). */
export const TASKS_NAV: NavItem = { key: "myTasks", icon: HardHat, to: () => "/zadaci" };
export const MODERATION_NAV: NavItem = { key: "moderation", icon: ShieldCheck, to: () => "/moderacija" };
export const ADMIN_NAV: NavItem = { key: "admin", icon: Settings2, to: () => "/admin" };
