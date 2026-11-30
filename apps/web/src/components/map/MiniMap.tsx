import "leaflet/dist/leaflet.css";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import { cn } from "@/lib/utils";
import { brandPinIcon, MAX_ZOOM, TILE_ATTRIBUTION_TEXT, TILE_ATTRIBUTION_URL, TILE_URL } from "./map-config";

/**
 * Static map with one pin (report detail). Not interactive, so it never traps scroll on phones.
 * The map is one image for assistive tech; the attribution is a real link beside it (inside an
 * element with role="img" it would be hidden from screen readers, and axe flags nested controls).
 */
export function MiniMap({ lat, lng, label, className }: { lat: number; lng: number; label: string; className?: string }) {
  return (
    <div className={cn("relative isolate overflow-hidden rounded-[22px]", className)}>
      <div role="img" aria-label={label} className="size-full">
        <MapContainer
          center={[lat, lng]}
          zoom={16}
          maxZoom={MAX_ZOOM}
          className="size-full"
          dragging={false}
          zoomControl={false}
          scrollWheelZoom={false}
          doubleClickZoom={false}
          touchZoom={false}
          boxZoom={false}
          keyboard={false}
          attributionControl={false}
        >
          <TileLayer url={TILE_URL} maxZoom={MAX_ZOOM} />
          <Marker position={[lat, lng]} icon={brandPinIcon} interactive={false} keyboard={false} />
        </MapContainer>
      </div>
      <a
        href={TILE_ATTRIBUTION_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute right-0 bottom-0 z-[1000] rounded-tl-lg bg-white/90 px-2 py-0.5 text-[11px] leading-5 font-medium text-ink-800 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300"
      >
        {TILE_ATTRIBUTION_TEXT}
      </a>
    </div>
  );
}
