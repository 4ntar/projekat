import type { ReactNode } from "react";
import { SLOT } from "@/lib/slot";

/**
 * A translated sentence with one element in place of an interpolation, e.g. the city name in a gradient:
 * `<WithSlot text={t("home.title", { city: SLOT })} slot={<span>…</span>} />`. The whole sentence stays one
 * translation key (word order is the translator's), without react-i18next's <Trans> parser in the bundle.
 */
export function WithSlot({ text, slot }: { text: string; slot: ReactNode }) {
  const at = text.indexOf(SLOT);
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      {slot}
      {text.slice(at + SLOT.length)}
    </>
  );
}
