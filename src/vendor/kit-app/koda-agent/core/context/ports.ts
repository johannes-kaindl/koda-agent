// vendored from obsidian-kit@0.174.0, src/apps/koda-agent/core/context/ports.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Vertraege zwischen Kern und Obsidian-Adapter (Spec E3). Pure: nur Typen. */

export interface ActiveNote {
  path: string;
  /** Aus dem Metadaten-Cache, ohne Dateizugriff — null ohne Frontmatter. */
  frontmatter: Record<string, unknown> | null;
  /** "" ohne Markierung. */
  selection: string;
  /** 1-basiert; null ohne Editor (Canvas, Base, PDF, Bild). */
  cursorLine: number | null;
  lineCount: number | null;
}

export interface WorkspaceSnapshot {
  active: ActiveNote | null;
  /** Alle Fenster, Reihenfolge des Workspace; ohne Kodas eigenen Leaf. */
  tabs: { path: string; viewType: string }[];
}

export interface WorkspacePort {
  snapshot(): WorkspaceSnapshot;
  /** Zeilen um den Cursor der aktiven Notiz; `from` 1-basiert. null ohne Editor. */
  linesAround(radius: number): { from: number; lines: string[] } | null;
}

/** Was in der Notiz vor und hinter einer Stelle steht (`\n`). */
export interface TextAround { before: string; after: string }

/** `old`: die Markierung, die ersetzt werden soll; steht dort inzwischen etwas anderes, wird nichts geschrieben. */
export type EditorWriteMode = { mode: "insert_at_cursor" } | { mode: "replace_selection"; old: string };

/** `after`: der Text der ganzen Notiz direkt nach dem Schreiben. */
export type EditorWrite =
  | { kind: "written"; after: string }
  /** Steht im Editor, aber nicht auf der Platte. */
  | { kind: "unsaved"; after: string }
  /** Nichts geschrieben: In dem Bereich, in dem der Nutzer arbeitet, steht diese Notiz nicht (mehr) zum Bearbeiten. */
  | { kind: "moved" }
  /** Nichts geschrieben: Markiert ist inzwischen etwas anderes. */
  | { kind: "selection" }
  /** `wrote`: Im Editor hat sich etwas geändert, aber nicht wie geplant. */
  | { kind: "failed"; why: string; wrote: boolean };

/** Der Editor, in dem der Nutzer arbeitet — fuer `edit_active_note`. Jede Methode liest
 *  FRISCH: zwischen Aufruf und Bestaetigung kann der Nutzer die Notiz gewechselt haben. */
export interface EditorPort {
  path(): string | null;
  selection(): string;
  /** Schreibt in genau die Ansicht, in der `path` gerade offen ist, und sichert sie. Wartet vorher, bis dort nichts mehr geladen oder gesichert wird: Während Obsidian eine andere Notiz öffnet, nennt
   *  `path()` noch die alte, und was dann in den Editor geht, ist weg oder steht im Text der falschen Notiz. Eingefügt wird an der Schreibmarke, bei einer Markierung an ihrem Ende.
   *  `textAt` nennt den Text im selben Zug, mit dem, was dann daneben steht, und darf mehrmals laufen; geschrieben wird, was der letzte Aufruf ergab. */
  write(path: string, how: EditorWriteMode, textAt: (around: TextAround) => string): Promise<EditorWrite>;
  /** Sichert die Notiz vor einem Schreiben in den Editor; `done` danach mit dem Stand direkt nach dem Schreiben (`null`: nichts geschrieben; ohne Angabe zählt die Platte). Wirft, wenn nicht gesichert werden kann. */
  secure?(path: string): Promise<{ done(written?: string | null): Promise<void> }>;
  /** Zeigt die Ansicht die Leseansicht? Ihr Editor ist verborgen; was hineingeschrieben wird, verschwindet ohne Fehler. */
  reading?(): boolean;
  /** Was vor und hinter der Markierung steht, bei `cursor` vor und hinter der Schreibmarke. */
  around?(at: "selection" | "cursor"): TextAround;
  /** Die Markierung als Stelle in der Notiz (Editorform, `\n`), für die Prüfung in der Notiz; `null` ohne Markierung. */
  noteScope?(): { kind: "selection"; note: string; from: number; to: number } | null;
}

/** Die Link-Nachbarschaft einer Notiz. Beide Richtungen kommen aus Obsidians
 *  `metadataCache.resolvedLinks` — UNAUFGELOESTE Links stehen dort nicht drin und
 *  erreichen den Kern deshalb gar nicht erst (Spec E3: „werden ignoriert"). */
export interface LinkPort {
  outgoing(path: string): string[];
  backlinks(path: string): string[];
}

/** Notiz-Inhalt fuer die Volltext-Modi. `null` heisst „nicht lesbar" (geloescht, kein
 *  Textformat, Rechte) — der Eintrag faellt dann still aus dem Block, wie in vault-rags
 *  `buildContext`. Still ist hier richtig: eine Notiz, die es nicht mehr gibt, ist keine
 *  Kappung, die sich melden muesste, sondern ein Kandidat, der sich erledigt hat. */
export interface ContentPort {
  read(path: string): Promise<string | null>;
}
