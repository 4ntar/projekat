import { createCn } from "cn/engine";
import tables from "./cn-tables";

// Class merging with tables compiled from our own sources by `cn build` (the cn/vite plugin in
// vite.config.ts regenerates src/lib/cn-tables.ts in dev and build). The @theme scales in
// styles/index.css register our custom `text-*` type tokens, so `text-body` is a font size and
// never swallows a text colour. Same static-class rule as Tailwind: no `"p-" + size` strings.
export const cn = createCn(tables);
