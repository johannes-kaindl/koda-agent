// vendored from obsidian-kit@0.173.1, src/apps/koda-agent/obsidian/workspace.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { FileView, MarkdownView, type App, type Editor, type WorkspaceLeaf } from "obsidian";
import { machineReadLines, machineReadRange, machineReadText } from "../../../kit/machine-read";
import { writeInView } from "../../../kit-obsidian/write-in-view";
import { obsidianWritePorts } from "../../../kit-obsidian/write-ports";
import { errorMessage } from "../../../kit/error-message";
import type { EditorPort, TextAround, WorkspaceSnapshot } from "../core/context/ports";
import { writeError } from "./note-writes";
import { NothingWritten } from "./runs";

/** Der Leaf, in dem der Nutzer arbeitet. NICHT `activeEditor` und NICHT `getActiveViewOfType`:
 *  aus der Seitenleiste heraus ist die aktive Ansicht Koda selbst, und `activeEditor` ist dann
 *  laut API null. `getMostRecentLeaf()` OHNE Argument durchsucht `rootSplit` und Pop-out-Fenster
 *  und ignoriert Seitenleisten (REGISTRY-Gotcha, yijing-oracle `reading-writer.ts`). */
function mainLeaf(app: App): WorkspaceLeaf | null {
  return app.workspace.getMostRecentLeaf();
}

/** Ohne Datei zaehlt eine Ansicht nicht als Notiz — dieselbe Regel wie in readWorkspace,
 *  sonst meldete get_workspace eine Cursor-Umgebung fuer eine Notiz, die es laut Snapshot
 *  nicht gibt. */
function markdownView(app: App): MarkdownView | null {
  const leaf = mainLeaf(app);
  const view = leaf !== null && leaf.view instanceof MarkdownView ? leaf.view : null;
  return view !== null && view.file !== null ? view : null;
}

/** Die Markierung, wie das Modell sie sehen darf: offene Änderungsvorschläge gelten als abgelehnt (Kit `machine-read`). Gelesen aus der ganzen Notiz, weil eine Markierung eine Marke
 *  durchschneiden kann. Ohne offene Änderung bleibt es bei `getSelection`. */
function selectionForModel(editor: Editor): string {
  const selection = editor.getSelection();
  if (selection === "") return "";
  const text = editor.getValue();
  if (machineReadText(text) === text) return selection;
  return machineReadRange(text, editor.posToOffset(editor.getCursor("from")), editor.posToOffset(editor.getCursor("to")));
}

export function readWorkspace(app: App, ownViewType: string): WorkspaceSnapshot {
  const leaf = mainLeaf(app);
  const view = leaf?.view;
  let active: WorkspaceSnapshot["active"] = null;
  if (view instanceof FileView && view.file !== null) {
    const md = view instanceof MarkdownView ? view : null;
    const editor = md?.editor;
    active = {
      path: view.file.path,
      frontmatter: app.metadataCache.getFileCache(view.file)?.frontmatter ?? null,
      selection: editor ? selectionForModel(editor) : "",
      cursorLine: editor ? editor.getCursor("head").line + 1 : null,
      lineCount: editor ? editor.lineCount() : null,
    };
  }
  const tabs: WorkspaceSnapshot["tabs"] = [];
  const ws = app.workspace;
  ws.iterateAllLeaves((l) => {
    // Seitenleisten sind keine Tabs des Nutzers — dort haengen backlink/outline/outgoing-link
    // mit `view.file` der aktiven Notiz (gemessen 2026-09-02: viermal derselbe Pfad).
    const root = l.getRoot();
    if (root === ws.leftSplit || root === ws.rightSplit) return;
    const st = l.getViewState();
    if (st.type === ownViewType) return;
    const v = l.view;
    if (v instanceof FileView && v.file !== null) { tabs.push({ path: v.file.path, viewType: v.getViewType() }); return; }
    // Restaurierte, noch nicht besuchte Tabs sind DeferredViews (Obsidian >= 1.7.2): kein
    // `view.file`, aber der Pfad steht im View-State. Ohne diesen Zweig fehlten nach jedem
    // Neustart alle nicht angefassten Tabs (gemessen 2026-09-02: 4 von 4).
    const f = (st.state as { file?: unknown } | undefined)?.file;
    if (typeof f === "string" && f !== "") tabs.push({ path: f, viewType: st.type });
  });
  return { active, tabs };
}

export function linesAround(app: App, radius: number): { from: number; lines: string[] } | null {
  const editor = markdownView(app)?.editor;
  if (editor === undefined) return null;
  const line = editor.getCursor("head").line;
  const from = Math.max(0, line - radius);
  const to = Math.min(editor.lineCount() - 1, line + radius);
  return { from: from + 1, lines: machineReadLines(editor.getValue(), from, to) };
}

function textAround(editor: Editor, at: "selection" | "cursor"): TextAround {
  const text = editor.getValue().replace(/\r\n/g, "\n"), to = editor.posToOffset(editor.getCursor("to"));
  return { before: text.slice(0, at === "cursor" ? to : editor.posToOffset(editor.getCursor("from"))), after: text.slice(to) };
}

/** Jede Methode liest den Editor FRISCH — `edit_active_note` prueft damit nach der
 *  Bestaetigung, ob Notiz und Markierung noch dieselben sind (Spec E5). */
export function editorPort(app: App): EditorPort {
  return {
    path: () => markdownView(app)?.file?.path ?? null,
    selection: () => markdownView(app)?.editor.getSelection() ?? "",
    write: async (path, how, textAt) => {
      const view = markdownView(app), file = view?.file ?? null;
      if (view === null || file === null || file.path !== path) return { kind: "moved" };
      const r = await writeInView<"written" | "moved" | "selection">(obsidianWritePorts(app), view, file, (editor) => {
        // Inzwischen kann ein anderer Bereich aktiv sein.
        if (markdownView(app) !== view) return { outcome: "moved", change: null };
        const to = editor.getCursor("to");
        if (how.mode === "insert_at_cursor") return { outcome: "written", change: { text: textAt(textAround(editor, "cursor")), from: to } };
        if (editor.getSelection() !== how.old) return { outcome: "selection", change: null };
        return { outcome: "written", change: { text: textAt(textAround(editor, "selection")), from: editor.getCursor("from"), to, select: "end" } };
      });
      if (r.kind === "switched") return { kind: "moved" };
      if (r.kind === "error") {
        const error = writeError(path, r.reason, r.error);
        return { kind: "failed", why: errorMessage(error), wrote: !(error instanceof NothingWritten) };
      }
      return r.outcome === "written" ? { kind: r.persisted ? "written" : "unsaved", after: r.after } : { kind: r.outcome };
    },
    reading: () => markdownView(app)?.getMode() === "preview",
    around: (at) => {
      const editor = markdownView(app)?.editor;
      return editor === undefined ? { before: "", after: "" } : textAround(editor, at);
    },
    noteScope: () => {
      const editor = markdownView(app)?.editor;
      if (editor === undefined) return null;
      const from = editor.posToOffset(editor.getCursor("from"));
      const to = editor.posToOffset(editor.getCursor("to"));
      return from === to ? null : { kind: "selection", note: editor.getValue(), from, to };
    },
  };
}
