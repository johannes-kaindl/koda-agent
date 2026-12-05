// vendored from obsidian-kit@0.130.0, src/apps/koda-agent/obsidian/runs.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Der Stand vor jedem Schreiben des Agenten (Welle 42, Design Runde A, F2 und F5): jeder Schreibvorgang (anlegen, anhängen, ersetzen, verschieben, Papierkorb, Editor) ist ein eigener Lauf
 *  (Kit `run-snapshot`), den „Gesicherte Läufe“ und „Stände dieser Datei“ zurückholen. Das gilt auch für das Schreiben ohne Rückfrage im Koda-Ordner: der Stand ist nicht abschaltbar.
 *
 *  Reihenfolge: offene Editoren speichern, sichern, schreiben, abschließen. Scheitert das Sichern (Platte, Datei ohne UTF-8), wird nichts geschrieben. Scheitert das Abschließen nach dem
 *  Schreiben, bleibt der Lauf ungeprüft: er lässt sich nur mit Anhaken zurückholen, und das Werkzeug meldet das Geschriebene trotzdem. */
import { MarkdownView, type App } from "obsidian";
import "../strings";
import { startRunSnapshot, type RunInfo } from "../../../kit-obsidian/run-snapshot";
import { t } from "../../../kit/i18n";
import { errorMessage } from "../../../kit/error-message";
import type { VaultPort } from "./vault-tools";

export type KodaRunOp = "create" | "append" | "replace" | "move" | "delete" | "editor";

export interface KodaRunMeta { op: KodaRunOp; path: string; destination?: string }

/** Speichert die offenen Quell-Editoren einer Datei: ein ungespeicherter Stand gehört in die Sicherung, ein geschriebener auf die Platte, bevor der Lauf ihn nachträgt. */
export type SaveOpen = (path: string) => Promise<void>;

export function saveOpenNotes(app: App): SaveOpen {
  return async (path) => {
    for (const leaf of app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (view instanceof MarkdownView && view.file?.path === path && view.getMode() === "source") await view.save();
    }
  };
}

export interface KodaRun { done(): Promise<void> }

export async function beginRun(app: App, pluginId: string, meta: KodaRunMeta, save: SaveOpen = saveOpenNotes(app)): Promise<KodaRun> {
  const paths = meta.destination === undefined ? [meta.path] : [meta.path, meta.destination];
  for (const path of paths) await save(path);
  const run = await startRunSnapshot(app, { pluginId, origin: `koda:${meta.op}`, meta: { ...meta } });
  if (meta.destination === undefined) await run.capture([meta.path]);
  else await run.captureMove(meta.path, meta.destination);
  return {
    async done() {
      try {
        for (const path of paths) await save(path);
        const { pruneError } = await run.finish();
        if (pruneError !== undefined) console.warn(`koda: alte Läufe nicht ausgedünnt: ${pruneError}`);
      } catch (error) {
        console.warn(`koda: Lauf zu ${meta.path} nicht abgeschlossen: ${errorMessage(error)}`);
      }
    },
  };
}

async function secured<T>(app: App, pluginId: string, meta: KodaRunMeta, write: () => Promise<T>): Promise<T> {
  const run = await beginRun(app, pluginId, meta);
  try {
    return await write();
  } finally {
    await run.done();
  }
}

/** Legt um jeden schreibenden Aufruf des Ports einen Lauf; Lesen bleibt unverändert. */
export function securedVaultPort(app: App, pluginId: string, inner: VaultPort): VaultPort {
  return {
    ...inner,
    create: (path, content) => secured(app, pluginId, { op: "create", path }, () => inner.create(path, content)),
    append: (path, content) => secured(app, pluginId, { op: "append", path }, () => inner.append(path, content)),
    overwrite: async (path, content, expected) => {
      const op = (await inner.exists(path)) ? "replace" : "create";
      await secured(app, pluginId, { op, path }, () => inner.overwrite(path, content, expected));
    },
    move: (from, to) => secured(app, pluginId, { op: "move", path: from, destination: to }, () => inner.move(from, to)),
    trash: (path) => secured(app, pluginId, { op: "delete", path }, () => inner.trash(path)),
  };
}

/** Der Lauf um ein Schreiben in den offenen Editor (`edit_active_note`). */
export function secureEditorWrite(app: App, pluginId: string, path: string, save: SaveOpen = saveOpenNotes(app)): Promise<KodaRun> {
  return beginRun(app, pluginId, { op: "editor", path }, save);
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
