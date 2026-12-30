// vendored from obsidian-kit@0.172.0, src/apps/koda-agent/obsidian/note-writes.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Wie Koda in eine vorhandene Notiz schreibt: im offenen Editor, sonst an der Datei, und erst wenn die Änderung auf der Platte steht, gilt sie als geschrieben (Kit `edit-confirmed`). Ein `vault.append` oder
 *  `vault.modify` neben dem offenen Editor verlor die Änderung, sobald dort Ungesichertes stand (Welle 50). Die Texte liest das Modell; bei einer beschäftigten Notiz ist es der Satz des Kits. */
import type { App } from "obsidian";
import { NoteNotSavedError } from "../../../kit-obsidian/edit-note";
import { obsidianWritePorts } from "../../../kit-obsidian/write-ports";
import { editConfirmed, swapConfirmed } from "../../../kit/edit-confirmed";
import { NoteAlteredError, NoteBusyError, NoteNotUtf8Error, sameNoteText, swappedText, type EditFailure } from "../../../kit/note-edit";
import { errorMessage } from "../../../kit/error-message";
import { NothingWritten, NotSaved } from "./runs";
import type { OverwriteRoute } from "./vault-tools";

/** Für das Modell: Der Text steht im Editor, nicht auf der Platte. Ein zweiter Versuch schriebe Angehängtes doppelt. */
export const notSavedText = (path: string): string =>
  `Der Text steht jetzt in ${path}, Obsidian konnte die Notiz aber nicht sichern (Speicher voll oder keine Schreibrechte?). Nicht noch einmal schreiben, sonst steht er doppelt da. Sag dem Nutzer, dass die Notiz nicht gesichert ist.`;

/** Der Fehler eines Schreibens als Satz, der die Notiz nennt. {@link NothingWritten}: In der Notiz steht nichts Neues. */
export function writeError(path: string, reason: EditFailure, error: unknown): Error {
  if (reason === "not-found") return new NothingWritten(`nicht gefunden: ${path}`);
  if (reason === "busy" || error instanceof NoteNotUtf8Error || (error instanceof NoteAlteredError && !error.changed)) return new NothingWritten(errorMessage(error), { cause: error });
  return new NoteNotSavedError(path, error);
}

async function write(app: App, path: string, next: (current: string) => string): Promise<OverwriteRoute> {
  const r = await editConfirmed(obsidianWritePorts(app), path, (current) => ({ outcome: null, next: next(current) }));
  if (r.kind === "error") throw writeError(path, r.reason, r.error);
  if (!r.persisted) throw new NotSaved(notSavedText(path));
  return r.changed ? r.via : "none";
}

/** Hängt `text` an die Notiz an. */
export function appendToNote(app: App, path: string, text: string): Promise<OverwriteRoute> {
  return write(app, path, (current) => current + text);
}

/** Ersetzt den Text der Notiz. Mit `expected` (nach einer Prüfung) nur über genau den gezeigten Stand; im offenen Editor ist es ein Strg+Z. */
export async function overwriteNote(app: App, path: string, content: string, expected?: string): Promise<OverwriteRoute> {
  if (expected === undefined) return write(app, path, (current) => (sameNoteText(current, content) ? current : swappedText(current, content)));
  const r = await swapConfirmed(obsidianWritePorts(app), path, expected, content);
  if (r.kind === "stale") throw new NothingWritten("Die Notiz hat sich seit der Prüfung geändert — nichts geschrieben. Lies sie neu.");
  if (r.kind === "error") throw writeError(path, r.reason, r.error);
  if (!r.persisted) throw new NotSaved(notSavedText(path));
  return r.kind === "same" ? "none" : r.via;
}

/** Ob erneutes Lesen und Schreiben sich lohnt: ja, wenn sich die Notiz nur geändert hat; nein, wenn ihre Ansicht nicht zur Ruhe kam (darauf wurde schon gewartet). */
export const worthRetry = (error: unknown): boolean => error instanceof NothingWritten && !(error.cause instanceof NoteBusyError);
