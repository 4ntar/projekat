import "leaflet/dist/leaflet.css";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import { cn } from "@/lib/utils";
import { brandPinIcon, MAX_ZOOM, TILE_ATTRIBUTION, TILE_URL } from "./map-config";

/** Static map with one pin (report detail). Not interactive, so it never traps scroll on phones. */
export function MiniMap({ lat, lng, label, className }: { lat: number; lng: number; label: string; className?: string }) {
  return (
    <div className={cn("relative isolate overflow-hidden rounded-[22px]", className)} role="img" aria-label={label}>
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
        attributionControl
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={MAX_ZOOM} />
        <Marker position={[lat, lng]} icon={brandPinIcon} interactive={false} keyboard={false} />
      </MapContainer>
    </div>
  );
}
