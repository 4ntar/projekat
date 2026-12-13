// The command centre's map (Phase 14.5): open reports of the staff member's institutions, or of their area (Phase
// 15.2), one marker per report in its status colour. Loaded lazily with Leaflet; on phones only once the map is opened (DESIGN_SYSTEM §12.14).
// The status chips above the map name each status in words, and the map is never the only way to a report:
// the lists below it and the queue hold the same reports.
import "leaflet/dist/leaflet.css";
import "react-leaflet-cluster/dist/assets/MarkerCluster.css";
import type L from "leaflet";
import { useTranslation } from "react-i18next";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import { bboxBounds, MAX_ZOOM, TILE_ATTRIBUTION, TILE_URL } from "@/components/map/map-config";
import { clusterIcon, markerIcon } from "@/components/map/status-markers";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { useCityDetail } from "@/features/cities/cities";
import { formatNumber } from "@/lib/format";
import { useWorkspaceMap } from "./workspace-api";
import "@/i18n/areas/workspace";

export function CommandMap({ city, area = false, onOpen }: { city: string; area?: boolean; onOpen: (number: number) => void }) {
  const { t } = useTranslation();
  const detail = useCityDetail(city);
  const points = useWorkspaceMap(city, area);
  if (points.isError) return <ErrorState compact className="mt-4" error={points.error} onRetry={() => void points.refetch()} />;
  if (!points.data || !detail.data) return <Skeleton className="mt-4 h-72 rounded-[22px] lg:h-96" />;
  const c = detail.data;
  const list = points.data.points;
  // Open on the reports themselves; with none, on the city.
  const lats = list.map((p) => p.lat);
  const lngs = list.map((p) => p.lng);
  const view: { bounds: L.LatLngBoundsExpression } | { center: [number, number]; zoom: number } = list.length
    ? { bounds: bboxBounds({ minLat: Math.min(...lats), minLng: Math.min(...lngs), maxLat: Math.max(...lats), maxLng: Math.max(...lngs) }, 0.004) }
    : { center: [c.center.lat, c.center.lng], zoom: c.defaultZoom };
  return (
    <div className="mt-4">
      <div className="relative isolate h-72 overflow-hidden rounded-[22px] bg-ink-100 ring-1 ring-ink-900/5 lg:h-96">
        <MapContainer {...view} minZoom={10} maxZoom={MAX_ZOOM} maxBounds={bboxBounds(c.bbox, 0.08)} scrollWheelZoom={false} className="size-full">
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={MAX_ZOOM} />
          <MarkerClusterGroup chunkedLoading showCoverageOnHover={false} maxClusterRadius={48} iconCreateFunction={clusterIcon}>
            {list.map((p) => {
              const label = `#${p.number} · ${p.title} · ${t(`status.${p.status}`)}`;
              return (
                <Marker
                  key={p.id}
                  position={[p.lat, p.lng]}
                  icon={markerIcon(p.status, false)}
                  title={label}
                  alt={label}
                  eventHandlers={{
                    click: () => onOpen(p.number),
                    // Leaflet makes markers focusable role="button" but forwards Enter/Space only as key events (WCAG 2.1.1).
                    keydown: (e: L.LeafletKeyboardEvent) => {
                      if (e.originalEvent.key === "Enter" || e.originalEvent.key === " ") {
                        e.originalEvent.preventDefault();
                        onOpen(p.number);
                      }
                    },
                  }}
                />
              );
            })}
          </MarkerClusterGroup>
        </MapContainer>
      </div>
      <p className="mt-2 text-caption text-ink-600">
        {list.length === 0
          ? t(area ? "workspace.cc.mapEmptyArea" : "workspace.cc.mapEmpty")
          : points.data.truncated
            ? t("workspace.cc.mapTruncated", { shown: formatNumber(list.length), total: formatNumber(points.data.total) })
            : t("workspace.cc.mapHint")}
      </p>
    </div>
  );
}
