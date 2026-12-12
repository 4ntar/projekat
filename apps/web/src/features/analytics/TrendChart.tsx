// The created-versus-resolved trend (DESIGN_SYSTEM §12.6): a filled area and a dashed line on one axis, a legend,
// a hover tooltip and a table view. Shared by the city analytics and the leadership's city overview.
import type { AnalyticsInterval } from "@mojgrad/shared";
import { useTranslation } from "react-i18next";
import { Area, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from "recharts";
import "@/i18n/areas/analytics";

// Validated with the dataviz palette checker (CVD + contrast); see docs/DESIGN_SYSTEM.md §2.4.
const SERIES = { created: "#8848da", resolved: "#187a43" } as const;
const MONTHS = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

export interface TrendPoint {
  bucket: string;
  created: number;
  resolved: number;
}

export function bucketLabel(bucket: string, interval: AnalyticsInterval) {
  const [, m, d] = bucket.split("-").map(Number) as [number, number, number];
  return interval === "month" ? MONTHS[m - 1] : `${d}. ${m}.`;
}

export function trendTotals(points: readonly TrendPoint[]) {
  return points.reduce((acc, p) => ({ created: acc.created + p.created, resolved: acc.resolved + p.resolved }), { created: 0, resolved: 0 });
}

/** The legend, then the chart (role="img", labelled by `label`) or, when `table` is on, the same numbers as a table. */
export function TrendChart({ points, interval, table, gradientId, label }: { points: readonly TrendPoint[]; interval: AnalyticsInterval; table: boolean; gradientId: string; label: string }) {
  const { t } = useTranslation();
  const rows = points.map((p) => ({ ...p, label: bucketLabel(p.bucket, interval) }));
  return (
    <>
      <div className="mb-3 flex gap-4 text-caption font-semibold text-ink-700">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[3px] w-4 rounded-full" style={{ background: SERIES.created }} aria-hidden="true" /> {t("analytics.created")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0 w-4 border-t-[3px] border-dashed" style={{ borderColor: SERIES.resolved }} aria-hidden="true" /> {t("analytics.resolvedSeries")}
        </span>
      </div>
      {table ? (
        // The table scrolls inside its card and has no controls, so the scroller itself takes focus (keyboard scrolling).
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must be focusable (WCAG 2.1.1, axe scrollable-region-focusable)
        <div tabIndex={0} role="region" aria-label={t("analytics.trendTable")} className="max-h-72 overflow-auto rounded-2xl ring-1 ring-ink-100 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
          <table className="w-full text-left text-body-sm">
            <thead className="sticky top-0 bg-ink-50 text-caption font-bold text-ink-600 uppercase">
              <tr>
                <th className="px-4 py-2">{t("analytics.tableDate")}</th>
                <th className="px-4 py-2 text-right">{t("analytics.created")}</th>
                <th className="px-4 py-2 text-right">{t("analytics.resolvedSeries")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {rows.map((p) => (
                <tr key={p.bucket}>
                  <td className="px-4 py-2">{p.label}</td>
                  <td className="px-4 py-2 text-right tabular">{p.created}</td>
                  <td className="px-4 py-2 text-right tabular">{p.resolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-64" role="img" aria-label={label}>
          {/* `responsive` (Recharts 3.3+) measures the wrapper with a ResizeObserver, like ResponsiveContainer, without its module. */}
          <ComposedChart responsive style={{ width: "100%", height: "100%" }} data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={SERIES.created} stopOpacity={0.28} />
                <stop offset="1" stopColor={SERIES.created} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--color-ink-200)" strokeDasharray="0" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--color-ink-600)", fontSize: 12 }} interval="preserveStartEnd" minTickGap={16} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--color-ink-600)", fontSize: 12 }} width={40} />
            <Tooltip
              cursor={{ stroke: "var(--color-ink-400)", strokeWidth: 1 }}
              content={({ active, payload, label: bucket }) =>
                active && payload?.length ? (
                  <div className="glass rounded-2xl px-3 py-2 text-caption shadow-md">
                    <p className="font-bold text-ink-900">{bucket}</p>
                    <p className="mt-1 text-ink-700">
                      {t("analytics.created")}: <strong className="text-ink-900 tabular">{payload.find((x) => x.dataKey === "created")?.value}</strong>
                    </p>
                    <p className="text-ink-700">
                      {t("analytics.resolvedSeries")}: <strong className="text-ink-900 tabular">{payload.find((x) => x.dataKey === "resolved")?.value}</strong>
                    </p>
                  </div>
                ) : null
              }
            />
            <Area type="monotone" dataKey="created" stroke={SERIES.created} strokeWidth={2} fill={`url(#${gradientId})`} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }} />
            <Line type="monotone" dataKey="resolved" stroke={SERIES.resolved} strokeWidth={2} strokeDasharray="6 5" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }} />
          </ComposedChart>
        </div>
      )}
    </>
  );
}
