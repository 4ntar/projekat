import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap } from "leaflet";
import { LocateFixed, Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { MapContainer, TileLayer, useMapEvents } from "react-leaflet";
import { cn } from "@/lib/utils";
import { bboxBounds, MAX_ZOOM, TILE_ATTRIBUTION, TILE_URL } from "./map-config";
import "@/i18n/areas/wizard";

type LatLng = { lat: number; lng: number };
type Bbox = { minLat: number; minLng: number; maxLat: number; maxLng: number };

function CenterTracker({ onChange, onMoving }: { onChange: (p: LatLng) => void; onMoving: (moving: boolean) => void }) {
  useMapEvents({
    movestart: () => onMoving(true),
    moveend: (e) => {
      onMoving(false);
      const c = e.target.getCenter();
      onChange({ lat: c.lat, lng: c.lng });
    },
  });
  return null;
}

interface LocationPickerProps {
  value: LatLng;
  bbox: Bbox;
  onChange: (p: LatLng) => void;
  className?: string;
}

/**
 * "Move the map, not the pin": the pin stays in the centre and the map pans under it, the
 * easiest precise gesture on a phone. Keyboard users pan with arrow keys (Leaflet) and the
 * centre is announced via the address shown next to the map.
 */
export function LocationPicker({ value, bbox, onChange, className }: LocationPickerProps) {
  const { t } = useTranslation();
  const [map, setMap] = useState<LeafletMap | null>(null);
  const [moving, setMoving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  // External value changes (geolocation, search results) move the map.
  useEffect(() => {
    if (!map) return;
    const c = map.getCenter();
    if (Math.abs(c.lat - value.lat) > 1e-6 || Math.abs(c.lng - value.lng) > 1e-6) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 16));
  }, [map, value.lat, value.lng]);

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setGeoError(t("wizard.location.geoUnsupported"));
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocating(false);
        setGeoError(t("wizard.location.geoDenied"));
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  };

  return (
    <div className={cn("map-inset relative isolate overflow-hidden rounded-[28px] bg-ink-100 shadow-card ring-1 ring-ink-900/5", className)}>
      <MapContainer
        center={[value.lat, value.lng]}
        zoom={16}
        minZoom={12}
        maxZoom={MAX_ZOOM}
        maxBounds={bboxBounds(bbox, 0.05)}
        maxBoundsViscosity={0.8}
        zoomControl={false}
        className="size-full"
        ref={setMap}
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={MAX_ZOOM} />
        <CenterTracker onChange={onChange} onMoving={setMoving} />
      </MapContainer>

      {/* fixed centre pin; lifts while the map moves */}
      <div className="pointer-events-none absolute top-1/2 left-1/2 z-[500] -translate-x-1/2 -translate-y-full" aria-hidden="true">
        <svg
          viewBox="0 0 64 80"
          className={cn("h-14 w-11 drop-shadow-[0_10px_12px_rgb(61_19_107/0.4)] transition-transform duration-200", moving && "-translate-y-2.5 scale-105")}
        >
          <defs>
            <linearGradient id="lp-pin" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--color-brand-500)" />
              <stop offset="1" stopColor="var(--color-iris-500)" />
            </linearGradient>
          </defs>
          <path d="M32 78C29.6 78 10 53.4 10 33a22 22 0 0 1 44 0c0 20.4-19.6 45-22 45Z" fill="url(#lp-pin)" stroke="#fff" strokeWidth="3" />
          <circle cx="32" cy="33" r="9" fill="#fff" />
        </svg>
      </div>
      <span
        className={cn(
          "pointer-events-none absolute top-1/2 left-1/2 z-[499] h-2 w-5 -translate-x-1/2 rounded-[50%] bg-ink-900/30 blur-[1px] transition-transform duration-200",
          moving && "scale-75 opacity-60",
        )}
        aria-hidden="true"
      />

      <div className="absolute top-3 right-3 z-[500] flex flex-col gap-2">
        <button
          type="button"
          onClick={() => map?.zoomIn()}
          aria-label={t("wizard.location.zoomIn")}
          className="glass flex size-11 items-center justify-center rounded-full text-ink-900 shadow-sm outline-none hover:bg-white focus-visible:ring-[3px] focus-visible:ring-brand-300"
        >
          <Plus className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => map?.zoomOut()}
          aria-label={t("wizard.location.zoomOut")}
          className="glass flex size-11 items-center justify-center rounded-full text-ink-900 shadow-sm outline-none hover:bg-white focus-visible:ring-[3px] focus-visible:ring-brand-300"
        >
          <Minus className="size-5" aria-hidden="true" />
        </button>
      </div>
      <button
        type="button"
        onClick={locate}
        disabled={locating}
        className="glass absolute bottom-3 left-3 z-[500] inline-flex h-11 items-center gap-2 rounded-full px-4 text-body-sm font-bold text-ink-900 shadow-sm outline-none hover:bg-white focus-visible:ring-[3px] focus-visible:ring-brand-300 disabled:opacity-70"
      >
        <LocateFixed className={cn("size-[18px] text-brand-600", locating && "animate-spin")} aria-hidden="true" />
        {t("wizard.location.useMine")}
      </button>
      {geoError && (
        <p role="alert" className="absolute inset-x-3 top-3 z-[501] mr-14 rounded-2xl bg-white/95 px-3 py-2 text-caption font-semibold text-danger-fg shadow-sm">
          {geoError}
        </p>
      )}
    </div>
  );
}
