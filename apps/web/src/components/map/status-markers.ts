// Report markers by status, shared by the public map and the workspace command centre. Markers are plain DOM
// that Leaflet draws, not React. A marker's colour is never the only cue: its title names the report, and the
// pages beside it say the status in words.
import type { ReportStatus } from "@mojgrad/shared";
import L from "leaflet";
import { formatNumber } from "@/lib/format";
import { STATUS_COLORS } from "./status-colors";

const iconCache = new Map<string, L.DivIcon>();
export function markerIcon(status: ReportStatus, selected: boolean): L.DivIcon {
  const key = `${status}-${selected}`;
  let icon = iconCache.get(key);
  if (!icon) {
    const size = selected ? 34 : 24;
    icon = L.divIcon({
      className: "mg-marker",
      html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:9999px;background:${STATUS_COLORS[status]};border:3px solid #fff;box-shadow:0 4px 10px rgb(24 34 50 / .35)${selected ? ",0 0 0 6px rgb(161 99 247 / .35)" : ""}"></span>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
    iconCache.set(key, icon);
  }
  return icon;
}

// Typed structurally: @types/leaflet.markercluster is not installed, only the runtime plugin.
export function clusterIcon(cluster: { getChildCount(): number }): L.DivIcon {
  const count = cluster.getChildCount();
  const size = count < 10 ? 38 : count < 100 ? 46 : 54;
  return L.divIcon({
    className: "mg-cluster",
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:linear-gradient(135deg,#8848da,#5166d7);color:#fff;font:800 ${count < 100 ? 14 : 13}px/1 Inter Variable,system-ui,sans-serif;border:3px solid rgb(255 255 255 / .9);box-shadow:0 8px 18px -6px rgb(61 19 107 / .6)">${formatNumber(count)}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}
