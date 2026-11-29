// Category presentation: family colour + glyph (DESIGN_SYSTEM §4). The API sends `group` and `iconKey`.
import type { CategoryGroup } from "@mojgrad/shared";
import { Accessibility, CircleEllipsis, Droplets, Landmark, TrafficCone, Trees } from "lucide-react";
import type * as React from "react";
import {
  Bench,
  BinFull,
  BusStop,
  DumpPile,
  Manhole,
  NoiseWave,
  Pothole,
  RoadCrack,
  Sidewalk,
  Streetlight,
  Swing,
} from "@/components/brand/glyphs";

type IconLike = (props: { className?: string; size?: number | string; strokeWidth?: number }) => React.ReactNode;

export const CATEGORY_ICONS: Readonly<Record<string, IconLike>> = {
  "road-crack": RoadCrack,
  pothole: Pothole,
  sidewalk: Sidewalk,
  "bus-stop": BusStop,
  "traffic-cone": TrafficCone as IconLike,
  streetlight: Streetlight,
  "dump-pile": DumpPile,
  "bin-full": BinFull,
  droplets: Droplets as IconLike,
  manhole: Manhole,
  swing: Swing,
  trees: Trees as IconLike,
  bench: Bench,
  landmark: Landmark as IconLike,
  accessibility: Accessibility as IconLike,
  "noise-wave": NoiseWave,
  "circle-ellipsis": CircleEllipsis as IconLike,
};

/** Renders the glyph for a category icon key (static lookup, falls back to "ostalo"). */
export function CategoryIcon({ iconKey, ...props }: { iconKey: string; className?: string; size?: number | string; strokeWidth?: number }) {
  const Icon = CATEGORY_ICONS[iconKey] ?? FALLBACK_ICON;
  return <Icon {...props} />;
}

const FALLBACK_ICON = CircleEllipsis as IconLike;

export const GROUP_STYLES: Readonly<Record<CategoryGroup, { tile: string; ink: string; tint: string; hex: string }>> = {
  ROADS_TRAFFIC: { tile: "bg-cat-roads-tint text-cat-roads", ink: "text-cat-roads", tint: "bg-cat-roads-tint", hex: "#3f5f7a" },
  LIGHTING: { tile: "bg-cat-lighting-tint text-cat-lighting", ink: "text-cat-lighting", tint: "bg-cat-lighting-tint", hex: "#8a6a12" },
  WASTE: { tile: "bg-cat-waste-tint text-cat-waste", ink: "text-cat-waste", tint: "bg-cat-waste-tint", hex: "#5e7a2e" },
  WATER: { tile: "bg-cat-water-tint text-cat-water", ink: "text-cat-water", tint: "bg-cat-water-tint", hex: "#2c6e9e" },
  PUBLIC_SPACES: { tile: "bg-cat-spaces-tint text-cat-spaces", ink: "text-cat-spaces", tint: "bg-cat-spaces-tint", hex: "#3e7d4f" },
  ACCESSIBILITY: { tile: "bg-cat-access-tint text-cat-access", ink: "text-cat-access", tint: "bg-cat-access-tint", hex: "#6a4fa0" },
  ENVIRONMENT: { tile: "bg-cat-env-tint text-cat-env", ink: "text-cat-env", tint: "bg-cat-env-tint", hex: "#9c5a2e" },
  OTHER: { tile: "bg-cat-other-tint text-cat-other", ink: "text-cat-other", tint: "bg-cat-other-tint", hex: "#5b6b65" },
};
