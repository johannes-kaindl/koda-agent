// vendored from obsidian-kit@0.172.0, src/apps/koda-agent/obsidian/runs.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Der Stand vor jedem Schreiben des Agenten (Welle 42, Design Runde A, F2 und F5): jeder Schreibvorgang (anlegen, anhängen, ersetzen, verschieben, Papierkorb, Editor) ist ein eigener Lauf
 *  (Kit `run-snapshot`), den „Gesicherte Läufe“ und „Stände dieser Datei“ zurückholen. Das gilt auch für das Schreiben ohne Rückfrage im Koda-Ordner: der Stand ist nicht abschaltbar.
 *
 *  Reihenfolge: sichern, schreiben, abschließen. Ungespeichertes in offenen Editoren kommt beim Sichern zuerst auf die Platte (Kit `vaultRunIo`), Geschriebenes sichert der Schreibweg selbst
 *  (`note-writes`, `edit_active_note`). Danach wird keine Ansicht mehr gesichert: Eine zweite, die den neuen Text noch nicht geladen hat, legte ihren alten darüber (Welle 50).
 *  Scheitert das Sichern (Platte, Datei ohne UTF-8), wird nichts geschrieben. Scheitert das Abschließen nach dem Schreiben, bleibt der Lauf ungeprüft: er lässt sich nur mit Anhaken zurückholen, und das Werkzeug meldet das Geschriebene trotzdem.
 *
 *  **Was Koda hinterlassen hat, sagt der Schreibweg, nicht die Platte** (Opus-Review B1): Zwischen Sichern und Abschluss wartet das Speichern des Editors bis zu 3 s; was der Nutzer in der
 *  Zeit tippt, ist nicht Kodas Ergebnis. Beim Zurückholen gilt eine solche Datei als geändert und ist nicht angehakt. Warf das Schreiben und hat Koda nichts bewirkt, wird der Lauf verworfen
 *  (er nähme sonst nur den Text des Nutzers zurück und verdrängte beim Ausdünnen einen echten).
 *
 *  **Aufbewahrung** (Opus-Review B3): Jeder Schreibvorgang ist ein Lauf, auch jede Merk-Zeile. Neben der Staffelung (Kit `DEFAULT_GFS_POLICY`) bleiben deshalb die neuesten
 *  {@link DELETE_RUNS_KEPT} Löschungen und die neuesten {@link NOTE_RUNS_KEPT} anderen Läufe auf Notizen außerhalb des Koda-Ordners. */
import type { App } from "obsidian";
import "../strings";
import { startRunSnapshot, vaultRunIo, type RunInfo } from "../../../kit-obsidian/run-snapshot";
import { plainNoteText, sameNoteText, swappedText } from "../../../kit/note-edit";
import { t } from "../../../kit/i18n";
import { errorMessage } from "../../../kit/error-message";
import { steersKoda } from "./confirm-write";
import type { OverwriteRoute, VaultPort } from "./vault-tools";

export type KodaRunOp = "create" | "append" | "replace" | "move" | "delete" | "editor";

export interface KodaRunMeta { op: KodaRunOp; path: string; destination?: string }

/** Je Datei, was ein Schreibvorgang hinterlässt; `null`: die Datei fehlt danach. */
export type Left = ReadonlyMap<string, string | null>;

export interface KodaRun {
  /** Was vor dem Schreiben in `path` stand (`null`: dort war keine Datei). */
  readonly before: (path: string) => string | null;
  /** Das Schreiben ist gelungen. `left`: was es hinterlassen hat; ändert das gegen den Vorabstand nichts, wird der Lauf verworfen. Ohne `left` zählt, was auf der Platte steht. */
  done(left?: Left): Promise<void>;
  /** Das Schreiben warf `error`; `intended`: was hätte entstehen sollen. */
  failed(error: unknown, intended: Left): Promise<void>;
}

/** Der Schreibweg hat nachweislich nichts geschrieben (Stand veraltet, Datei weg): der Lauf dazu wird verworfen, auch wenn die Datei inzwischen etwas anderes trägt (der Text des Nutzers). */
export class NothingWritten extends Error {}

/** Der Text steht im offenen Editor, aber nicht auf der Platte (voll, keine Rechte). Obsidian kann ihn später selbst sichern: der Lauf bleibt, zurück nur mit Anhaken. */
export class NotSaved extends Error {}

/** So viele Löschungen und so viele andere Läufe auf Notizen außerhalb des Koda-Ordners bleiben, auch wenn die Staffelung sie wegräumte. */
export const DELETE_RUNS_KEPT = 20;
export const NOTE_RUNS_KEPT = 30;

/** Die Läufe, die das Ausdünnen zusätzlich behält (Kit `run-snapshot`, Option `keep`), aus Läufen neueste zuerst. Manifeste sind Eingaben: Unbekanntes bekommt keinen Platz. */
export function keepKodaRuns(kodaFolder: () => string): (runs: readonly RunInfo[]) => string[] {
  return (runs) => {
    const folder = kodaFolder();
    const meta = (r: RunInfo): Partial<KodaRunMeta> => (r.manifest.meta as Partial<KodaRunMeta> | undefined) ?? {};
    const outside = (p: unknown): boolean => typeof p === "string" && !steersKoda(p, folder);
    const deletes = runs.filter((r) => meta(r).op === "delete");
    const notes = runs.filter((r) => meta(r).op !== "delete" && (outside(meta(r).path) || outside(meta(r).destination)));
    return [...deletes.slice(0, DELETE_RUNS_KEPT), ...notes.slice(0, NOTE_RUNS_KEPT)].map((r) => r.id);
  };
}

export async function beginRun(app: App, pluginId: string, meta: KodaRunMeta, kodaFolder: () => string): Promise<KodaRun> {
  const paths = meta.destination === undefined ? [meta.path] : [meta.path, meta.destination];
  const run = await startRunSnapshot(app, { pluginId, origin: `koda:${meta.op}`, meta: { ...meta }, keep: keepKodaRuns(kodaFolder) });
  if (meta.destination === undefined) await run.capture([meta.path]);
  else await run.captureMove(meta.path, meta.destination);
  const io = vaultRunIo(app);
  const before = (path: string): string | null => run.secured().get(path) ?? null;
  const warn = (error: unknown): void => { console.warn(`koda: Lauf zu ${meta.path} nicht abgeschlossen: ${errorMessage(error)}`); };
  const finish = async (left?: Left): Promise<void> => {
    const { pruneError } = await run.finish(left);
    if (pruneError !== undefined) console.warn(`koda: alte Läufe nicht ausgedünnt: ${pruneError}`);
  };
  const done = async (left?: Left): Promise<void> => {
    try {
      if (left !== undefined && paths.every((p) => !left.has(p) || left.get(p) === before(p))) await run.discard();
      else await finish(left);
    } catch (error) { warn(error); }
  };
  return {
    before,
    done,
    async failed(error, intended) {
      try {
        if (error instanceof NothingWritten) { await run.discard(); return; }
        if (error instanceof NotSaved) { await finish(new Map()); return; }
        const disk = new Map<string, string | null>();
        for (const path of paths) disk.set(path, await io.read(path));
        const equals = (a: string | null, b: string | null): boolean => (a === null || b === null ? a === b : sameNoteText(a, b));
        // Nichts bewirkt: die Platte trägt den Vorabstand. Beim Anlegen gab es keinen: was dort jetzt anderes liegt, ist nicht von Koda.
        if (paths.every((p) => disk.get(p) === before(p))) await run.discard();
        else if (paths.every((p) => equals(disk.get(p) ?? null, intended.get(p) ?? null))) await done(disk);
        else if (meta.op === "create") await run.discard();
        // Etwas ist anders und nicht zuzuordnen (halb geschrieben oder vom Nutzer): der Vorabstand bleibt, zurück nur mit Anhaken.
        else await finish(new Map());
      } catch (e) { warn(e); }
    },
  };
}

async function secured<T>(app: App, pluginId: string, meta: KodaRunMeta, kodaFolder: () => string, intended: (before: (path: string) => string | null) => Left, write: (before: (path: string) => string | null) => Promise<T>, left?: (result: T, before: (path: string) => string | null) => Left): Promise<T> {
  const run = await beginRun(app, pluginId, meta, kodaFolder);
  let result: T;
  try {
    result = await write(run.before);
  } catch (error) {
    await run.failed(error, intended(run.before));
    throw error;
  }
  await run.done(left === undefined ? intended(run.before) : left(result, run.before));
  return result;
}

/** Was nach einem Überschreiben in der Datei steht: je nach Weg des Schreibens in anderer Form als `content`. */
function overwritten(path: string, content: string, route: OverwriteRoute | void, before: (path: string) => string | null): Left {
  if (route === "none") return new Map();
  if (route === "editor") return new Map([[path, plainNoteText(content)]]);
  const old = before(path);
  return new Map([[path, route === "vault" && old !== null ? swappedText(old, content) : content]]);
}

/** Legt um jeden schreibenden Aufruf des Ports einen Lauf; Lesen bleibt unverändert. */
export function securedVaultPort(app: App, pluginId: string, inner: VaultPort, kodaFolder: () => string): VaultPort {
  const run = <T>(meta: KodaRunMeta, intended: (before: (path: string) => string | null) => Left, write: (before: (path: string) => string | null) => Promise<T>, left?: (result: T, before: (path: string) => string | null) => Left): Promise<T> =>
    secured(app, pluginId, meta, kodaFolder, intended, write, left);
  return {
    ...inner,
    create: (path, content) => run({ op: "create", path }, () => new Map([[path, content]]), () => inner.create(path, content)),
    append: (path, content) => run({ op: "append", path }, (before) => new Map([[path, (before(path) ?? "") + content]]), () => inner.append(path, content),
      (route, before) => { const next = (before(path) ?? "") + content; return new Map([[path, route === "editor" ? plainNoteText(next) : next]]); }),
    overwrite: async (path, content, expected) => {
      const op = (await inner.exists(path)) ? "replace" : "create";
      // Ohne Prüfung (Koda-Ordner) gilt der gesicherte Stand: Was die Person danach tippt, steht in keinem Lauf und darf nicht überschrieben werden.
      return run({ op, path }, () => new Map([[path, content]]), (before) => inner.overwrite(path, content, expected ?? before(path) ?? undefined), (route, before) => overwritten(path, content, route, before));
    },
    move: (from, to) => run({ op: "move", path: from, destination: to }, (before) => new Map([[from, null], [to, before(from)]]), () => inner.move(from, to)),
    trash: (path) => run({ op: "delete", path }, () => new Map([[path, null]]), () => inner.trash(path)),
  };
}

/** Der Lauf um ein Schreiben in den offenen Editor (`edit_active_note`). */
export function secureEditorWrite(app: App, pluginId: string, path: string, kodaFolder: () => string): Promise<{ done(written?: string | null): Promise<void> }> {
  return beginRun(app, pluginId, { op: "editor", path }, kodaFolder).then((run) => ({
    // `written`: der Editorstand direkt nach dem Schreiben; `null`: nichts geschrieben; ohne Angabe zählt die Platte.
    done: (written?: string | null) => run.done(written === undefined ? undefined : written === null ? new Map() : new Map([[path, written]])),
  }));
}

const OP_KEYS: Record<KodaRunOp, "runs.op.create" | "runs.op.append" | "runs.op.replace" | "runs.op.move" | "runs.op.delete" | "runs.op.editor"> = {
  create: "runs.op.create", append: "runs.op.append", replace: "runs.op.replace", move: "runs.op.move", delete: "runs.op.delete", editor: "runs.op.editor",
};

/** Name eines Laufs in den Listen: Vorgang und Pfad. Manifeste sind Eingaben: Unbekanntes zeigt die Herkunft, wie sie dasteht. */
export function kodaRunLabel(run: RunInfo): string {
  const meta = run.manifest.meta as Partial<KodaRunMeta> | undefined;
  const op = typeof meta?.op === "string" && Object.prototype.hasOwnProperty.call(OP_KEYS, meta.op) ? meta.op : null;
  if (op === null || typeof meta?.path !== "string") return run.manifest.origin;
  return typeof meta.destination === "string" ? t(OP_KEYS[op], meta.path, meta.destination) : t(OP_KEYS[op], meta.path);
}
