import "leaflet/dist/leaflet.css";
import "react-leaflet-cluster/dist/assets/MarkerCluster.css";
import { densityBreaks, type DensityCell, type MapPoint, type ReportStatus } from "@mojgrad/shared";
import L from "leaflet";
import { Grid2x2, Layers, Loader2, MapPin, Plus, X } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import { bboxBounds, MAX_ZOOM, TILE_ATTRIBUTION, TILE_URL } from "@/components/map/map-config";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Segmented } from "@/components/patterns/Segmented";
import { ReportRowCard } from "@/components/patterns/ReportCard";
import { StatusPill } from "@/components/patterns/StatusPill";
import { Button } from "@/components/ui/button";
import { fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useDensity } from "@/features/analytics/analytics-api";
import { useCategories, useCityDetail } from "@/features/cities/cities";
import { useReport } from "@/features/reports/reports-api";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { HeatCells, HeatPanel } from "./heat";
import { useMapPoints, type MapBounds } from "./map-api";

type MapMode = "markers" | "heat";
/**
 * `?prikaz=podrucja` opens „Prijave po području" (the density grid, ARCHITECTURE §10.3); one marker per report is the
 * default and needs no parameter. Links from before the rename (`?prikaz=toplotna`) still open the grid.
 */
const AREA_PARAM = "podrucja";
const LEGACY_AREA_PARAM = "toplotna";

const STATUS_GROUPS: Record<string, ReportStatus[]> = {
  open: ["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "REOPENED"],
  progress: ["PLANNED", "IN_PROGRESS"],
  resolved: ["RESOLVED"],
};

// Solid status colours from the design tokens (read once; markers are plain DOM, not React).
const STATUS_COLORS: Record<ReportStatus, string> = {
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

const iconCache = new Map<string, L.DivIcon>();
function markerIcon(status: ReportStatus, selected: boolean): L.DivIcon {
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
function clusterIcon(cluster: { getChildCount(): number }): L.DivIcon {
  const count = cluster.getChildCount();
  const size = count < 10 ? 38 : count < 100 ? 46 : 54;
  return L.divIcon({
    className: "mg-cluster",
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:linear-gradient(135deg,#8848da,#5166d7);color:#fff;font:800 ${count < 100 ? 14 : 13}px/1 Inter Variable,system-ui,sans-serif;border:3px solid rgb(255 255 255 / .9);box-shadow:0 8px 18px -6px rgb(61 19 107 / .6)">${formatNumber(count)}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function BoundsTracker({ onChange }: { onChange: (b: MapBounds) => void }) {
  const map = useMapEvents({
    moveend: () => {
      const b = map.getBounds();
      onChange({ minLng: b.getWest(), minLat: b.getSouth(), maxLng: b.getEast(), maxLat: b.getNorth() });
    },
  });
  return null;
}

function Preview({ point, onClose }: { point: MapPoint; onClose: () => void }) {
  const { t } = useTranslation();
  const report = useReport(point.number);
  return (
    <div className="glass pointer-events-auto relative rounded-[28px] p-2 shadow-lg animate-pop">
      <button
        type="button"
        onClick={onClose}
        aria-label={t("actions.close")}
        className="absolute -top-3 -right-2 z-10 flex size-9 items-center justify-center rounded-full bg-white text-ink-800 shadow-md outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      {report.data ? (
        <ReportRowCard report={report.data} />
      ) : (
        <div className="flex items-center gap-3 p-3">
          <Skeleton className="size-[72px] rounded-2xl" />
          <div className="flex-1 space-y-2">
            <p className="line-clamp-2 text-body-sm font-semibold">{point.title}</p>
            <StatusPill status={point.status} size="sm" />
          </div>
        </div>
      )}
    </div>
  );
}

export function Component() {
  const { t } = useTranslation();
  const { citySlug = "" } = useParams();
  const city = useCityDetail(citySlug);
  const categories = useCategories();
  const [params, setParams] = useSearchParams();
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [selected, setSelected] = useState<MapPoint | null>(null);
  const [cellId, setCellId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ cell: DensityCell } | null>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const mode: MapMode = [AREA_PARAM, LEGACY_AREA_PARAM].includes(params.get("prikaz") ?? "") ? "heat" : "markers";
  const statusKey = params.get("status") ?? "";
  const categorySlug = params.get("kategorija") ?? "";
  const filters = useMemo(
    () => ({ status: statusKey ? STATUS_GROUPS[statusKey] : undefined, category: categorySlug ? [categorySlug] : undefined }),
    [statusKey, categorySlug],
  );
  // Only the visible mode loads: no bounds means no marker request.
  const points = useMapPoints(citySlug, mode === "markers" ? (bounds ?? (city.data ? city.data.bbox : null)) : null, filters);
  // The heat map counts every report so far (range "all"), with the same filters as the markers.
  const density = useDensity(citySlug, { range: "all", ...filters }, mode === "heat");
  const cells = useMemo(() => density.data?.cells ?? [], [density.data]);
  const classes = useMemo(() => densityBreaks(cells.map((x) => x.count)), [cells]);
  const selectedCell = cells.find((x) => x.id === cellId) ?? null;

  // Brings a cell picked in the table into the part of the map that the controls and the panel leave free.
  useLayoutEffect(() => {
    if (!focusRequest || !map) return;
    const { cell } = focusRequest;
    const box = map.getContainer().getBoundingClientRect();
    const top = topRef.current ? topRef.current.getBoundingClientRect().bottom - box.top : 0;
    const bottom = panelRef.current ? box.bottom - panelRef.current.getBoundingClientRect().top : 0;
    map.fitBounds(
      [
        [cell.south, cell.west],
        [cell.north, cell.east],
      ],
      {
        // Close enough to read the streets, far enough to keep the neighbouring cells in view.
        maxZoom: 15,
        paddingTopLeft: [24, Math.max(24, top + 16)],
        paddingBottomRight: [24, Math.max(24, bottom + 16)],
        animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      },
    );
  }, [focusRequest, map]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setSelected(null);
    setCellId(null);
  };

  if (city.isError) return <ErrorState className="mt-16" error={city.error} onRetry={() => void city.refetch()} />;
  const c = city.data;
  const list = points.data?.points ?? [];
  const active = mode === "heat" ? density : points;

  return (
    <div className="relative h-full w-full overflow-hidden lg:pr-4 lg:pb-4">
      <title>{`${t("map.title", { city: c?.localizedNames.bs.loc ?? "" })} · MojGrad.ba`}</title>
      <h1 className="sr-only">{t("map.title", { city: c?.localizedNames.bs.loc ?? "" })}</h1>
      <div className="map-inset-lg relative isolate size-full overflow-hidden bg-ink-100 lg:rounded-[32px] lg:shadow-card lg:ring-1 lg:ring-ink-900/5">
        {c ? (
          <MapContainer
            center={[c.center.lat, c.center.lng]}
            zoom={c.defaultZoom}
            minZoom={11}
            maxZoom={MAX_ZOOM}
            maxBounds={bboxBounds(c.bbox, 0.08)}
            zoomControl={false}
            className="size-full"
            ref={setMap}
          >
            <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={MAX_ZOOM} />
            <BoundsTracker onChange={setBounds} />
            {mode === "heat" ? (
              <HeatCells cells={cells} classes={classes} selected={selectedCell} onSelect={(cell) => setCellId(cell.id)} />
            ) : (
              <MarkerClusterGroup chunkedLoading showCoverageOnHover={false} maxClusterRadius={48} iconCreateFunction={clusterIcon}>
                {list.map((p) => (
                  <Marker
                    key={p.id}
                    position={[p.lat, p.lng]}
                    icon={markerIcon(p.status, selected?.id === p.id)}
                    title={p.title}
                    alt={p.title}
                    eventHandlers={{
                      click: () => setSelected(p),
                      // Leaflet makes markers focusable role="button" but forwards Enter/Space only as key
                      // events, never as a click: activate them here (WCAG 2.1.1).
                      keydown: (e: L.LeafletKeyboardEvent) => {
                        if (e.originalEvent.key === "Enter" || e.originalEvent.key === " ") {
                          e.originalEvent.preventDefault();
                          setSelected(p);
                        }
                      },
                    }}
                  />
                ))}
              </MarkerClusterGroup>
            )}
          </MapContainer>
        ) : (
          <Skeleton className="size-full rounded-none" />
        )}

        {/* floating view switch and filters */}
        <div ref={topRef} className="pointer-events-none absolute inset-x-3 top-3 z-[500] flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            className="pointer-events-auto shadow-md"
            label={t("map.mode.label")}
            value={mode}
            options={[
              {
                value: "markers" as const,
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-4" aria-hidden="true" />
                    {t("map.mode.markers")}
                  </span>
                ),
              },
              {
                value: "heat" as const,
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Grid2x2 className="size-4" aria-hidden="true" />
                    {t("map.mode.heat")}
                  </span>
                ),
              },
            ]}
            onChange={(m) => setParam("prikaz", m === "heat" ? AREA_PARAM : null)}
          />
          <Segmented
            size="sm"
            className="pointer-events-auto shadow-md"
            label={t("feed.allStatuses")}
            value={statusKey}
            options={(["", "open", "progress", "resolved"] as const).map((k) => ({ value: k, label: k ? t(`feed.statusGroups.${k}`) : t("map.all") }))}
            onChange={(k) => setParam("status", k || null)}
          />
          <label htmlFor="map-category" className="sr-only">
            {t("feed.allCategories")}
          </label>
          <span className="glass pointer-events-auto flex items-center rounded-full pl-3 shadow-md">
            <Layers className="size-4 text-ink-600" aria-hidden="true" />
            <select
              id="map-category"
              value={categorySlug}
              onChange={(e) => setParam("kategorija", e.target.value || null)}
              className={cn(fieldControlClasses, "h-11 w-auto max-w-[11rem] border-0 bg-transparent pr-8 pl-2 text-body-sm font-semibold focus-visible:ring-0")}
            >
              <option value="">{t("feed.allCategories")}</option>
              {(categories.data ?? []).map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </span>
          <span className="glass pointer-events-auto ml-auto inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-caption font-bold text-ink-800 shadow-md" aria-live="polite">
            {active.isFetching && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            {t("map.count", { count: (mode === "heat" ? density.data?.total : points.data?.total) ?? 0 })}
          </span>
          {/* In the flow under the controls, so it never covers them when they wrap on phones. */}
          {(mode === "heat" ? density.data?.truncated : points.data?.truncated) && (
            <p className="flex basis-full justify-center">
              <span className="glass pointer-events-auto rounded-full px-4 py-2 text-center text-caption font-bold text-ink-800 shadow-md">
                {mode === "heat"
                  ? t("map.heat.truncated", { shown: formatNumber(cells.length), total: formatNumber(density.data?.cellCount ?? 0) })
                  : t("map.truncated")}
              </span>
            </p>
          )}
        </div>

        {/* bottom slot, above the pill nav on phones: the marker preview and the report action, or the heat map panel */}
        <div className="pointer-events-none absolute inset-x-3 bottom-[calc(var(--app-bottomnav-h)+0.5rem)] z-[500] mx-auto flex max-w-md flex-col gap-3 lg:bottom-4">
          {mode === "heat" ? (
            <div ref={panelRef} className="pointer-events-auto">
              <HeatPanel
                data={density.data}
                error={density.error}
                isError={density.isError && !density.data}
                onRetry={() => void density.refetch()}
                classes={classes}
                selected={selectedCell}
                onFocus={(cell) => {
                  setCellId(cell.id);
                  setFocusRequest({ cell });
                }}
                onClearSelection={() => setCellId(null)}
              />
            </div>
          ) : (
            <>
              {selected && <Preview point={selected} onClose={() => setSelected(null)} />}
              {!selected && (
                <Button asChild size="lg" className="pointer-events-auto self-center shadow-glow">
                  <Link to="/prijavi" data-key-action>
                    <Plus aria-hidden="true" strokeWidth={2.75} />
                    {t("actions.reportProblem")}
                  </Link>
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
