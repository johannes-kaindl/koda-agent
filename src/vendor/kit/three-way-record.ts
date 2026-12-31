// vendored from obsidian-kit@0.176.0, src/pure/three-way-record.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Drei-Wege-Zusammenführen zweier Stände eines JSON-Objekts (etwa `data.json`), die beide aus `base` hervorgingen, je oberstem Feld: Ein hier geändertes Feld bleibt, alles andere kommt aus `external`; ein hier entferntes Feld fällt weg.
 *  Listen, die in `keyedLists` stehen, werden je Eintrag zusammengeführt: eigene Änderungen (neu, ersetzt, gelöscht) werden auf die fremde Liste übertragen, eigene stehen vorn. Haben beide Seiten unter demselben Schlüssel verschieden
 *  Neues oder Geändertes, bleiben beide; den fremden Eintrag benennt `rename` um (`n` zählt ab 2, bis der Schlüssel frei ist, also muss `rename` ihn mit `n` ändern). Ohne `rename` bleibt nur der eigene. Gleiche Schlüssel innerhalb eines Stands fallen nicht zusammen.
 *  Herkunft: App `hackmanite` (Welle 50); ohne `rename` für die Auswahl von `koda-agent`. */
export type EntryKey = (entry: unknown) => string;
export interface ListRule { key: EntryKey; rename?: (entry: unknown, n: number) => unknown }

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Zählt Einträge nach Inhalt, damit doppelte einzeln verbraucht werden. */
function pool(entries: readonly unknown[]): (x: unknown) => boolean {
  const left = new Map<string, number>();
  for (const x of entries) left.set(JSON.stringify(x), (left.get(JSON.stringify(x)) ?? 0) + 1);
  return (x) => {
    const text = JSON.stringify(x), n = left.get(text) ?? 0;
    left.set(text, n - 1);
    return n > 0;
  };
}

function mergeList({ key, rename }: ListRule, base: readonly unknown[], local: readonly unknown[], external: readonly unknown[]): unknown[] {
  const inBase = pool(base), own: unknown[] = [], held: unknown[] = [];
  for (const x of local) (inBase(x) ? held : own).push(x);
  const unchanged = pool(base), stillHeld = pool(held), sameAsOwn = pool(own);
  const ownKeys = new Set(own.map(key)), baseKeys = new Set(base.map(key)), hereKeys = new Set(local.map(key));
  const taken = new Set([...local, ...external].map(key));
  const theirs = external.flatMap((x): unknown[] => {
    if (unchanged(x)) return stillHeld(x) ? [x] : [];
    if (sameAsOwn(x)) return [];
    const k = key(x);
    if (!ownKeys.has(k)) return hereKeys.has(k) || !baseKeys.has(k) ? [x] : [];
    if (rename === undefined) return [];
    let renamed: unknown, n = 2;
    do renamed = rename(x, n++); while (taken.has(key(renamed)));
    taken.add(key(renamed));
    return [renamed];
  });
  return [...own, ...theirs];
}

export function mergeRecords(base: Record<string, unknown>, local: Record<string, unknown>, external: Record<string, unknown>, keyedLists: Readonly<Record<string, ListRule>> = {}): Record<string, unknown> {
  const merged = { ...external };
  for (const name of new Set([...Object.keys(base), ...Object.keys(local)])) {
    const b = base[name], l = local[name], e = external[name];
    if (same(b, l)) continue;
    const rule = keyedLists[name];
    if (rule !== undefined && Array.isArray(b) && Array.isArray(l) && Array.isArray(e)) merged[name] = mergeList(rule, b, l, e);
    else if (l === undefined) Reflect.deleteProperty(merged, name);
    else merged[name] = l;
  }
  return merged;
}
