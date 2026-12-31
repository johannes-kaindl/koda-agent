// vendored from obsidian-kit@0.176.0, src/apps/koda-agent/core/context/local-only.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Gesperrte Ordner: Notizen daraus gehen nur an Endpunkte auf diesem Gerät oder im eigenen Netz. Pure: was vom Verlauf und vom Arbeitsplatz hinausdarf. */
import { isTurnEditRecord, turnKey } from "../../../../kit/agent-compaction";
import { isChatMessage, type LogEntry } from "../agent/types";
import type { BaseSnapshot } from "./bases";
import type { WorkspaceSnapshot } from "./ports";

/** Der Arbeitsplatz ohne gesperrte Notizen. */
export function withoutWithheld(snap: WorkspaceSnapshot, withheld: (path: string) => boolean): WorkspaceSnapshot {
  return { active: snap.active !== null && withheld(snap.active.path) ? null : snap.active, tabs: snap.tabs.filter((tab) => !withheld(tab.path)) };
}

/** Die übernommenen Bases ohne gesperrte Dateien und Zeilen. */
export function withoutWithheldBases(bases: readonly BaseSnapshot[], withheld: (path: string) => boolean): BaseSnapshot[] {
  return bases.filter((base) => !withheld(base.basePath)).map((base) => ({ ...base, rows: base.rows.filter((row) => !withheld(row.path)) }));
}

/** Die Fragen samt Antworten, in der Reihenfolge des Verlaufs; was davor steht, ist ein eigenes Stück. */
function turnsOf(log: readonly LogEntry[]): LogEntry[][] {
  const turns: LogEntry[][] = [[]];
  for (const entry of log) {
    if (isChatMessage(entry) && entry.role === "user") turns.push([]);
    turns[turns.length - 1]!.push(entry);
  }
  return turns;
}

/** Die gesperrten Ordner, ohne die der Lauf dieser Antwort schon hinausging. */
const withoutOf = (entry: LogEntry): string[] => {
  const value = (entry as { without?: unknown }).without;
  return Array.isArray(value) ? value.filter((f): f is string => typeof f === "string") : [];
};

/** Was vom Verlauf an eine Adresse außerhalb des eigenen Netzes darf. Ab der ersten Frage, die aus einer gesperrten Notiz schöpft, bleiben nur die Fragen, deren Lauf
 *  schon ohne diese Ordner ging: Jede andere Antwort danach kann den Inhalt wiedergeben. Eine Zusammenfassung ab dieser Stelle entfällt ebenfalls, sie kann ihn mitgefasst
 *  haben. Marken an Fragen zählen die Fragen: Die an weggelassenen entfallen, die übrigen rücken nach. */
export function sendableLog(log: readonly LogEntry[], folders: readonly string[], drawsOn: (turn: readonly LogEntry[]) => boolean): { log: LogEntry[]; dropped: number } {
  const kept: LogEntry[] = [];
  let dropped = 0;
  let tainted = false;
  /** Die Fragen bis hierher und je Frage ihre neue Nummer, `null`: weggelassen. */
  const questions: string[] = [];
  const renumbered: (number | null)[] = [];
  let next = 0;
  const keep = (entry: LogEntry): void => {
    if (tainted && (entry as { kind?: unknown }).kind === "compaction") return;
    if (!("kind" in entry) || !isTurnEditRecord(entry)) { kept.push(entry); return; }
    const found = questions.flatMap((q, turn) => (turnKey(q) === entry.key ? [turn] : []));
    const turn = found.includes(entry.turn) ? entry.turn : found.length === 1 ? found[0] : undefined;
    const now = turn === undefined ? null : renumbered[turn]!;
    if (now !== null) kept.push({ ...entry, turn: now });
  };
  for (const turn of turnsOf(log)) {
    const own = drawsOn(turn);
    const cleanRun = turn.some((e) => { const without = withoutOf(e); return folders.every((f) => without.includes(f)); });
    const send = !own && (!tainted || cleanRun);
    if (!send) tainted = true;
    for (const entry of turn) {
      if (isChatMessage(entry) && entry.role === "user") {
        questions.push(entry.content);
        renumbered.push(send ? next++ : null);
        if (!send) dropped++;
      }
      // Sitzungsstand und Marken gehen nie selbst an ein Modell.
      if (send || !isChatMessage(entry)) keep(entry);
    }
  }
  return { log: kept, dropped };
}
