// Status presentation: icon + label + colour + marker badge, never colour alone (DESIGN_SYSTEM §2.3).
// Class strings are static so Tailwind can see them.
import type { ReportStatus } from "@mojgrad/shared";
import {
  BadgeCheck,
  CalendarClock,
  CircleCheck,
  CircleX,
  Construction,
  Copy,
  Inbox,
  RotateCcw,
  ScanSearch,
  type LucideIcon,
} from "lucide-react";

export type MarkerBadge = "none" | "ring" | "check-dot" | "clock" | "half" | "check" | "slash" | "link" | "return";

export interface StatusMeta {
  icon: LucideIcon;
  /** Tinted pill: background + accessible text colour. */
  pill: string;
  /** Solid background (markers, dots, timeline nodes). */
  solid: string;
  text: string;
  border: string;
  /** Hex for SVG/HTML markers rendered outside React. */
  hex: string;
  badge: MarkerBadge;
}

export const STATUS_META: Readonly<Record<ReportStatus, StatusMeta>> = {
  SUBMITTED: {
    icon: Inbox,
    pill: "bg-status-submitted-tint text-status-submitted-fg",
    solid: "bg-status-submitted",
    text: "text-status-submitted-fg",
    border: "border-status-submitted",
    hex: "#6b7a74",
    badge: "none",
  },
  UNDER_REVIEW: {
    icon: ScanSearch,
    pill: "bg-status-review-tint text-status-review-fg",
    solid: "bg-status-review",
    text: "text-status-review-fg",
    border: "border-status-review",
    hex: "#2f6fb0",
    badge: "ring",
  },
  VERIFIED: {
    icon: BadgeCheck,
    pill: "bg-status-verified-tint text-status-verified-fg",
    solid: "bg-status-verified",
    text: "text-status-verified-fg",
    border: "border-status-verified",
    hex: "#6e4fa8",
    badge: "check-dot",
  },
  PLANNED: {
    icon: CalendarClock,
    pill: "bg-status-planned-tint text-status-planned-fg",
    solid: "bg-status-planned",
    text: "text-status-planned-fg",
    border: "border-status-planned",
    hex: "#13798a",
    badge: "clock",
  },
  IN_PROGRESS: {
    icon: Construction,
    pill: "bg-status-progress-tint text-status-progress-fg",
    solid: "bg-status-progress",
    text: "text-status-progress-fg",
    border: "border-status-progress",
    hex: "#c77a12",
    badge: "half",
  },
  RESOLVED: {
    icon: CircleCheck,
    pill: "bg-status-resolved-tint text-status-resolved-fg",
    solid: "bg-status-resolved",
    text: "text-status-resolved-fg",
    border: "border-status-resolved",
    hex: "#1e8a5a",
    badge: "check",
  },
  REJECTED: {
    icon: CircleX,
    pill: "bg-status-rejected-tint text-status-rejected-fg",
    solid: "bg-status-rejected",
    text: "text-status-rejected-fg",
    border: "border-status-rejected",
    hex: "#c23a2b",
    badge: "slash",
  },
  DUPLICATE: {
    icon: Copy,
    pill: "bg-status-duplicate-tint text-status-duplicate-fg",
    solid: "bg-status-duplicate",
    text: "text-status-duplicate-fg",
    border: "border-status-duplicate",
    hex: "#7a8480",
    badge: "link",
  },
  REOPENED: {
    icon: RotateCcw,
    pill: "bg-status-reopened-tint text-status-reopened-fg",
    solid: "bg-status-reopened",
    text: "text-status-reopened-fg",
    border: "border-status-reopened",
    hex: "#d0602a",
    badge: "return",
  },
};
