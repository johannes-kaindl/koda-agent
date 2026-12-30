// vendored from obsidian-kit@0.175.0, src/apps/koda-agent/core/context/selection.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Welche Notizen der Nutzer abgewählt hat. Pure — der Zustand lebt im Plugin, hier steht nur, was er bedeutet.
 *
 * Der tragende Entwurfsgedanke: abgewählt wird der SNAPSHOT, nicht der gerenderte Block.
 * Würde erst der Renderer filtern, müssten Text und `items` zweimal dieselbe Regel treffen —
 * und die Invariante „was im Block steht, steht in items" wäre eine Behauptung statt einer
 * Folge. So ist sie das Ergebnis einer einzigen Filterung davor.
 *
 * Die Regel dazu: Was die Person abgewählt hat, bleibt abgewählt, bis sie es selbst wieder wählt. Im Zweifel geht nichts mit. */
import type { ListRule } from "../../../../kit/three-way-record";
import { baseName, pathAfterRename } from "../../../../kit/rel-path";
import type { SessionState } from "../abilities/types";
import type { BaseSnapshot } from "./bases";
import type { WorkspaceSnapshot } from "./ports";
import type { ContextSource } from "./types";

export type SelectionKey = string;

/** Abgewählt wird die NOTIZ, gleich in welcher Rolle sie gerade dabei ist: Die Abwahl gilt für sie vorn wie als Tab, Verweis oder Treffer.
 *  Nur die Markierung darin hat einen eigenen Schlüssel; sie ist getrennt abwählbar. */
export function itemKey(source: ContextSource, path: string): SelectionKey {
  return `${source === "selection" ? "selection" : "note"}:${path}`;
}
function parts(key: SelectionKey): { source: ContextSource; path: string } {
  const at = key.indexOf(":");
  return { source: key.slice(0, at) === "selection" ? "selection" : "active", path: key.slice(at + 1) };
}

/** Die Abwahl eines gespeicherten Zustands. Ältere gespeicherte Stände tragen die Rolle im Schlüssel (`active:`, `tab:`, `manual:` …). */
export function readOff(state: Pick<SessionState, "off"> | null | undefined): SelectionKey[] {
  return [...new Set((state?.off ?? []).map((key) => { const { source, path } = parts(key); return itemKey(source, path); }))];
}

/** Was Obsidians `rename` meldet, für eine Datei wie für einen Ordner. `guessed`: `to` kann die verschwundene Notiz `from` sein. Dann kommt `to` zur Abwahl dazu, sonst ändert sich nichts. */
export interface Rename { from: string; to: string; guessed?: true }
/** Was von einem Sitzungszustand an Notizen hängt. */
export type NoteChoices = Pick<SessionState, "manual" | "bases" | "off">;

/** Die Abwahl, nachdem eine Datei oder ein Ordner umbenannt oder verschoben ist. */
export function offAfterRename(off: Iterable<SelectionKey>, { from, to, guessed }: Rename): SelectionKey[] {
  if (guessed) return [...new Set([...off].flatMap((key) => { const { source, path } = parts(key); return path === from ? [key, itemKey(source, to)] : [key]; }))].sort();
  return [...new Set([...off].map((key) => { const { source, path } = parts(key); return itemKey(source, pathAfterRename(path, from, to) ?? path); }))].sort();
}

/** Zieht eine gemerkte Auswahl nach, an Ort und Stelle: Dieselben Schnappschüsse hängen am laufenden Zustand und an der Frage, die gerade unterwegs ist, und müssen dieselben bleiben. */
export function followRename(choices: NoteChoices, rename: Rename): void {
  const now = (path: string): string => pathAfterRename(path, rename.from, rename.to) ?? path;
  if (!rename.guessed) {
    choices.manual = choices.manual.map(now);
    for (const base of choices.bases ?? []) for (const row of base.rows) row.path = now(row.path);
  }
  if (choices.off !== undefined) choices.off = offAfterRename(choices.off, rename);
}

/** Die Notizen dieser Auswahl, die an `from` liegen oder in diesem Ordner: Das trifft eine Umbenennung. */
export function mentions(choices: NoteChoices, { from, guessed }: Pick<Rename, "from" | "guessed">): string[] {
  const off = (choices.off ?? []).map((key) => parts(key).path);
  if (guessed) return off.filter((path) => path === from);
  return [...choices.manual, ...off, ...(choices.bases ?? []).flatMap((b) => b.rows.map((row) => row.path))].filter((path) => pathAfterRename(path, from, from) !== null);
}

/** Die Auswahl einer früheren Frage unter den Namen, die ihre Notizen heute tragen; `renames` sind die Umbenennungen seither, die älteste zuerst. */
export function choicesToday(state: SessionState | null, renames: readonly Rename[]): Required<NoteChoices> {
  const choices = structuredClone({ manual: state?.manual ?? [], bases: state?.bases ?? [], off: readOff(state) });
  for (const rename of renames) followRename(choices, rename);
  return choices;
}

const entry = (x: unknown): string => String(x);
/** Wie `mergeRecords` zwei Auswahlen zusammenführt: je Notiz und je Base, nicht je Liste. */
export const CHOICE_LISTS: Readonly<Record<keyof NoteChoices, ListRule>> = { manual: { key: entry }, bases: { key: (x) => (x as BaseSnapshot).id }, off: { key: entry } };

/** Was der Vault gerade enthält. */
export interface VaultFiles { exists(path: string): boolean; paths(): readonly string[] }

const nameKey = (path: string): string => baseName(path).normalize("NFC").toLowerCase();

/** Die Abwahl samt den Notizen, die eine abgewählte sein können: Liegt sie nicht mehr an ihrem Platz und kein `rename` kam (Finder, Abgleich, Git), bleibt jede gleichnamige draußen.
 *  Nicht so, was angeheftet ist: Da zählt nur, was von der Notiz selbst abgewählt ist. Umgekehrt trägt eine übernommene Base-Zeile den Pfad von damals: Gibt es ihn nicht mehr, kann sie die abgewählte sein, außer die Person hat genau sie gewählt (`picked`). */
export function offInVault(off: ReadonlySet<SelectionKey>, vault: VaultFiles, { manual, bases, picked }: Pick<NoteChoices, "manual" | "bases"> & { picked?: ReadonlySet<string> } = { manual: [] }): ReadonlySet<SelectionKey> {
  if (off.size === 0) return off;
  const names = new Set([...off].map(parts).filter((k) => k.source !== "selection").map((k) => nameKey(k.path)));
  const rows = (bases ?? []).flatMap((b) => b.rows.map((r) => r.path)).filter((p) => names.has(nameKey(p)) && !vault.exists(p) && picked?.has(p) !== true).map((p) => itemKey("base", p));
  const gone = [...off].map(parts).filter((k) => !vault.exists(k.path));
  if (gone.length === 0) return rows.length === 0 ? off : new Set([...off, ...rows]);
  const sources = new Map<string, Set<ContextSource>>();
  for (const { source, path } of gone) sources.set(nameKey(path), (sources.get(nameKey(path)) ?? new Set()).add(source));
  return new Set([...off, ...rows, ...vault.paths().flatMap((path) => [...(sources.get(nameKey(path)) ?? [])].filter((source) => source === "selection" || !manual.includes(path)).map((source) => itemKey(source, path)))]);
}

/** Abgewählte Notizen, die so heißen wie `path` und nicht mehr an ihrem Platz liegen: `path` kann jede davon sein. */
export function goneLike(off: Iterable<SelectionKey>, path: string, vault: VaultFiles): string[] {
  return [...new Set([...off].map((key) => parts(key).path))].filter((p) => p !== path && nameKey(p) === nameKey(path) && !vault.exists(p));
}
/** Die übrigen Notizen im Vault, die so heißen wie eine abgewählte an `path`; `null`, wenn keine dieses Namens abgewählt ist. */
export function alikeOff(off: Iterable<SelectionKey>, path: string, vault: VaultFiles): string[] | null {
  return [...off].some((key) => nameKey(parts(key).path) === nameKey(path)) ? vault.paths().filter((p) => p !== path && nameKey(p) === nameKey(path)) : null;
}

/** Die Person wählt eine Notiz wieder an. Galt die Abwahl einer verschwundenen Notiz gleichen Namens, ist sie damit eingelöst; die übrigen Gleichnamigen bleiben abgewählt. Wählt sie die Zeile einer Base, deren Notiz nicht mehr dort liegt, gilt das auch den verschwundenen dieses Namens, nie einer, die noch da ist. */
export function offWithout(off: ReadonlySet<SelectionKey>, key: SelectionKey, vault: VaultFiles, chosen?: Pick<NoteChoices, "manual" | "bases">): Set<SelectionKey> {
  const { source, path } = parts(key), next = new Set(off), now = offInVault(off, vault, chosen);
  if (!vault.exists(path)) return new Set([...off].filter((k) => { const old = parts(k); return k !== key && (old.source !== source || nameKey(old.path) !== nameKey(path) || vault.exists(old.path)); }));
  for (const k of off) {
    const old = parts(k);
    if (k === key || old.source !== source || nameKey(old.path) !== nameKey(path) || vault.exists(old.path)) continue;
    next.delete(k);
    for (const p of vault.paths()) if (nameKey(p) === nameKey(path) && now.has(itemKey(source, p))) next.add(itemKey(source, p));
  }
  next.delete(key);
  return next;
}

export function applySelection(snap: WorkspaceSnapshot, off: ReadonlySet<SelectionKey>): WorkspaceSnapshot {
  if (off.size === 0) return snap;
  let active = snap.active;
  if (active !== null) {
    if (off.has(itemKey("active", active.path))) active = null;
    else if (off.has(itemKey("selection", active.path))) active = { ...active, selection: "" };
  }
  const tabs = snap.tabs.filter((x) => !off.has(itemKey("tab", x.path)));
  return { active, tabs };
}

/** Übernommene Bases ohne die Zeilen abgewählter Notizen: Eine Zeile trägt Namen und Eigenschaften der Notiz. */
export function basesWithout(bases: readonly BaseSnapshot[], off: ReadonlySet<SelectionKey>): readonly BaseSnapshot[] {
  if (off.size === 0) return bases;
  return bases.map((b) => ({ ...b, rows: b.rows.filter((r) => !off.has(itemKey("base", r.path))) }));
}
