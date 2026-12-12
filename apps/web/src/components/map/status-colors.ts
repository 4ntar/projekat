// Solid status colours from the design tokens, written out once for what CSS classes cannot reach: Leaflet's
// marker DOM and the map legend swatches beside it. No Leaflet import here, so a legend costs no map code.
import type { ReportStatus } from "@mojgrad/shared";

export const STATUS_COLORS: Record<ReportStatus, string> = {
  SUBMITTED: "#778190",
  UNDER_REVIEW: "#6881f4",
  VERIFIED: "#a163f7",
  PLANNED: "#0b9db3",
  IN_PROGRESS: "#e39b00",
  RESOLVED: "#1f9d55",
  REJECTED: "#df5868",
  DUPLICATE: "#a3abb8",
  REOPENED: "#f26b2a",
};
