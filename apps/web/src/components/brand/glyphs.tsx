// Custom category glyphs drawn on Lucide's 24×24 grid (1.75 stroke, round caps/joins, 2px padding),
// for civic objects Lucide does not cover (docs/DESIGN_SYSTEM.md §9).
import type * as React from "react";

export type GlyphProps = React.SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number };
export type GlyphComponent = (props: GlyphProps) => React.JSX.Element;

function createGlyph(name: string, paths: React.ReactNode): GlyphComponent {
  const Glyph = ({ size = 24, strokeWidth = 1.75, className, ...rest }: GlyphProps) => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-glyph={name}
      className={className}
      {...rest}
    >
      {paths}
    </svg>
  );
  Glyph.displayName = `Glyph(${name})`;
  return Glyph;
}

export const RoadCrack = createGlyph(
  "road-crack",
  <>
    <path d="M4 21 8.5 3" />
    <path d="M20 21 15.5 3" />
    <path d="M12 3v2.5" />
    <path d="M12 8.5v2" />
    <path d="m8.6 16.4 2.3-1.7.7 2.3 2.1-1.5 1.5 1.8" />
  </>,
);

export const Pothole = createGlyph(
  "pothole",
  <>
    <ellipse cx="12" cy="14.5" rx="7" ry="3.8" />
    <path d="M7.6 14c1.3.9 2.8 1.4 4.4 1.4s3.1-.5 4.4-1.4" />
    <path d="M3 9.5 5.6 11" />
    <path d="M21 9.5 18.4 11" />
    <path d="M12 5.5v3" />
  </>,
);

export const Sidewalk = createGlyph(
  "sidewalk",
  <>
    <rect x="3" y="5" width="18" height="14" rx="1.5" />
    <path d="M3 12h18" />
    <path d="M9.5 5v7" />
    <path d="M14.5 12v7" />
    <path d="m17 14.6-1 1.6 1.6.6-.6 1.3" />
  </>,
);

export const BusStop = createGlyph(
  "bus-stop",
  <>
    <path d="M3 6h11" />
    <path d="M4.5 6v14" />
    <path d="M12.5 6v14" />
    <path d="M6.5 15h4" />
    <path d="M19 21V10.5" />
    <circle cx="19" cy="7" r="3" />
  </>,
);

export const Streetlight = createGlyph(
  "streetlight",
  <>
    <path d="M7.5 21V7.5A4.5 4.5 0 0 1 12 3h2.5" />
    <path d="M14 3h4.5l1 2.5H14z" />
    <path d="M5 21h5" />
    <path d="M16.75 8.5v1.75" />
    <path d="m14 8.2-.9 1.3" />
    <path d="m19.5 8.2.9 1.3" />
  </>,
);

export const DumpPile = createGlyph(
  "dump-pile",
  <>
    <path d="M2.5 20h19" />
    <path d="M4.5 20c0-3.6 2.7-6.5 6-6.5 1.4 0 2.6.4 3.6 1.2.8-.5 1.7-.7 2.6-.7 2.4 0 4.3 2.7 4.3 6" />
    <path d="M9.5 9.6c0-1.7 1.1-3.1 2.5-3.1s2.5 1.4 2.5 3.1c0 1.3-1.1 2.4-2.5 2.4s-2.5-1.1-2.5-2.4Z" />
    <path d="m11 6.1 1-1.6 1 1.6" />
  </>,
);

export const BinFull = createGlyph(
  "bin-full",
  <>
    <path d="M4.5 9h15" />
    <path d="M6.5 9 7.6 20h8.8L17.5 9" />
    <path d="M10 12.5v4.5" />
    <path d="M14 12.5v4.5" />
    <path d="M7.5 9c.4-2 1.7-3.2 3.2-3.2" />
    <path d="M14.5 6.2c1.5.3 2.5 1.3 2.8 2.8" />
    <circle cx="12.5" cy="4.6" r="1.6" />
  </>,
);

export const Manhole = createGlyph(
  "manhole",
  <>
    <ellipse cx="12" cy="11" rx="9" ry="4.5" />
    <path d="M3 11v2.5c0 2.5 4 4.5 9 4.5s9-2 9-4.5V11" />
    <path d="M7.5 10h9" />
    <path d="M8.5 12.2h7" />
    <path d="M12 6.5v9" />
  </>,
);

export const Swing = createGlyph(
  "swing",
  <>
    <path d="M5 4h14" />
    <path d="M7 4 2.5 21" />
    <path d="M17 4l4.5 17" />
    <path d="M10.5 4v10.5" />
    <path d="M13.5 4v10.5" />
    <rect x="9" y="14.5" width="6" height="2.5" rx="1" />
  </>,
);

export const Bench = createGlyph(
  "bench",
  <>
    <path d="M4.5 7.5h15" />
    <path d="M4.5 11h15" />
    <path d="M3 15h18" />
    <path d="M6 7.5V20" />
    <path d="M18 7.5V20" />
  </>,
);

export const NoiseWave = createGlyph(
  "noise-wave",
  <>
    <path d="M3.5 10v4" />
    <path d="M7.5 7v10" />
    <path d="M11.5 4v16" />
    <path d="M15.5 9.2c1.1 1.5 1.1 4.1 0 5.6" />
    <path d="M18.5 6.5c2.1 3 2.1 8 0 11" />
  </>,
);
