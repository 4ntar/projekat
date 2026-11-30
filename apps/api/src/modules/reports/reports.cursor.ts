// Keyset cursors (docs/DATABASE_DESIGN.md §6.2): base64url(JSON { s: sort, k: sort values, id }).
// Opaque to clients, validated on the way in, never used for authorization.
import { z } from "zod";
import { badRequest } from "../../core/errors/app-error.ts";

const iso = z.iso.datetime({ offset: true });

const keySchemas = {
  newest: z.tuple([iso]),
  recently_resolved: z.tuple([iso]),
  most_supported: z.tuple([z.int(), z.int().min(0), iso]),
  nearby: z.tuple([z.number().min(0)]),
  mine: z.tuple([iso]),
} as const;

export type CursorSort = keyof typeof keySchemas;
export type CursorKey<S extends CursorSort> = z.infer<(typeof keySchemas)[S]>;

export function encodeCursor<S extends CursorSort>(sort: S, key: CursorKey<S>, id: string): string {
  return Buffer.from(JSON.stringify({ s: sort, k: key, id }), "utf8").toString("base64url");
}

const invalidCursor = () =>
  badRequest("VALIDATION_FAILED", "Neispravan kursor stranice. Učitaj listu ponovo.", [
    { path: "query.cursor", code: "invalid_cursor", message: "Neispravan kursor." },
  ]);

export function decodeCursor<S extends CursorSort>(raw: string, sort: S): { key: CursorKey<S>; id: string } {
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }
  const outer = z.strictObject({ s: z.string(), k: z.unknown(), id: z.uuid() }).safeParse(payload);
  if (!outer.success || outer.data.s !== sort) throw invalidCursor();
  const key = keySchemas[sort].safeParse(outer.data.k);
  if (!key.success) throw invalidCursor();
  return { key: key.data as CursorKey<S>, id: outer.data.id };
}
