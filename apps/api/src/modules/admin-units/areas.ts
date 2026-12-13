// Areas made of administrative units (Phase 15.2): a unit and every unit below it. The leadership overview's
// municipality scope (Phase 14.5) and an institution's area in the workspace both use it.

export interface UnitNode {
  id: string;
  parentId: string | null;
}

/** The given units and every unit below them, each once. Ids that are not in `units` stay, without children. */
export function unitSubtree(units: readonly UnitNode[], rootIds: Iterable<string>): string[] {
  const children = new Map<string, string[]>();
  for (const u of units) if (u.parentId) children.set(u.parentId, [...(children.get(u.parentId) ?? []), u.id]);
  const seen = new Set<string>();
  const stack = [...rootIds];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(children.get(id) ?? []));
  }
  return [...seen];
}

/** Of the given units, those that are not below another one of them: the names an area is known by. */
export function topUnits<T extends UnitNode>(units: readonly T[], ids: Iterable<string>): T[] {
  const chosen = new Set(ids);
  const byId = new Map(units.map((u) => [u.id, u]));
  const below = (u: T): boolean => {
    for (let p = u.parentId; p; p = byId.get(p)?.parentId ?? null) if (chosen.has(p)) return true;
    return false;
  };
  return units.filter((u) => chosen.has(u.id) && !below(u));
}
