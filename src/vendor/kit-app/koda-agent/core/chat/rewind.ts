// vendored from obsidian-kit@0.169.0, src/apps/koda-agent/core/chat/rewind.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { isChatMessage, isTurnEditRecord, type LogEntry } from "../agent/types";

/** Eine eigene Nachricht noch einmal bearbeiten: der Verlauf endet VOR ihr (`head`), ihr Text geht zurueck in die Eingabe.
 *  `dropped` zaehlt, was ausser ihr verloren geht (Antworten, Werkzeugschritte, Marken); `null`, wenn der Eintrag keine
 *  eigene Nachricht (mehr) ist. Der Eintrag wird als Objekt gesucht, nicht als Index: zwischen Klick und Bestaetigung
 *  kann der Verlauf gewachsen sein. */
export function rewindBefore(log: readonly LogEntry[], entry: LogEntry): { head: LogEntry[]; text: string; dropped: number } | null {
  const at = log.indexOf(entry);
  if (at === -1 || !isChatMessage(entry) || entry.role !== "user") return null;
  // Weglassen und Ersetzen früherer Runden stehen als Marken am Ende des Verlaufs: sie bleiben, sonst ginge das Weggelassene wieder ans Modell.
  const before = log.slice(0, at);
  const turns = before.filter((e) => isChatMessage(e) && e.role === "user").length;
  const after = log.slice(at + 1);
  const kept = after.filter((e) => isTurnEditRecord(e) && e.turn < turns);
  return { head: [...before, ...kept], text: entry.content, dropped: after.length - kept.length };
}
