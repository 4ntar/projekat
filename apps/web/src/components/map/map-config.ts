// Map tile provider and shared marker art (docs/ARCHITECTURE.md §11.1). Tiles are fetched by
// the browser directly with visible attribution; the provider is configurable per environment.
import { DEFAULT_MAP_TILE_URL } from "@mojgrad/shared";
import L from "leaflet";

// The production CSP allows map images from this provider only (packages/shared/src/web-security.ts).
// `||`, not `??`: an empty value (a blank Docker build argument) means "use the default".
export const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || DEFAULT_MAP_TILE_URL;
export const TILE_ATTRIBUTION = import.meta.env.VITE_MAP_TILE_ATTRIBUTION || "&copy; OpenStreetMap contributors";
export const MAX_ZOOM = Number(import.meta.env.VITE_MAP_MAX_ZOOM || 19);
/** Plain-text attribution for maps that draw their own credit line (no HTML rendering anywhere). */
export const TILE_ATTRIBUTION_TEXT = TILE_ATTRIBUTION.replace(/<[^>]*>/g, "").replaceAll("&copy;", "©").trim();
export const TILE_ATTRIBUTION_URL = import.meta.env.VITE_MAP_TILE_ATTRIBUTION_URL || "https://www.openstreetmap.org/copyright";

const PIN_SVG = (fill: string, ring = "#fff") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 80" width="40" height="50" aria-hidden="true">
     <path d="M32 78C29.6 78 10 53.4 10 33a22 22 0 0 1 44 0c0 20.4-19.6 45-22 45Z" fill="${fill}" stroke="${ring}" stroke-width="3"/>
     <circle cx="32" cy="33" r="9" fill="#fff"/>
   </svg>`;

/** Brand pin (purple → periwinkle) used for "this report / this spot". */
export const brandPinIcon = L.divIcon({
  className: "mg-pin",
  html: `<div style="filter: drop-shadow(0 8px 10px rgb(61 19 107 / .35))">${PIN_SVG("url(#mg-pin-grad)").replace(
    "<path",
    `<defs><linearGradient id="mg-pin-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a163f7"/><stop offset="1" stop-color="#6881f4"/></linearGradient></defs><path`,
  )}</div>`,
  iconSize: [40, 50],
  iconAnchor: [20, 49],
});

export function bboxBounds(b: { minLat: number; minLng: number; maxLat: number; maxLng: number }, pad = 0.02): L.LatLngBoundsExpression {
  return [
    [b.minLat - pad, b.minLng - pad],
    [b.maxLat + pad, b.maxLng + pad],
  ];
}

export const insideBbox = (p: { lat: number; lng: number }, b: { minLat: number; minLng: number; maxLat: number; maxLng: number }) =>
  p.lat >= b.minLat && p.lat <= b.maxLat && p.lng >= b.minLng && p.lng <= b.maxLng;
