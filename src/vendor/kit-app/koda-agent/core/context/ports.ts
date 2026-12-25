// vendored from obsidian-kit@0.169.0, src/apps/koda-agent/core/context/ports.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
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

/** Der Editor, in dem der Nutzer arbeitet — fuer `edit_active_note`. Jede Methode liest
 *  FRISCH: zwischen Aufruf und Bestaetigung kann der Nutzer die Notiz gewechselt haben. */
export interface EditorPort {
  path(): string | null;
  selection(): string;
  replaceSelection(text: string): void;
  insertAtCursor(text: string): void;
  /** Sichert die Notiz vor einem Schreiben in den Editor; `done` danach mit dem Stand direkt nach dem Schreiben (`null`: nichts geschrieben; ohne Angabe zählt die Platte). Wirft, wenn nicht gesichert werden kann. */
  secure?(path: string): Promise<{ done(written?: string | null): Promise<void> }>;
  /** Wartet, bis in der Ansicht nichts mehr geladen oder gesichert wird, und sagt, ob dort `path` fertig steht. Danach OHNE weiteres `await` prüfen und schreiben: Während Obsidian eine andere Notiz öffnet,
   *  nennt `path()` noch die alte, und was dann in den Editor geht, ist weg oder steht im Text der falschen Notiz. */
  settled?(path: string): Promise<boolean>;
  /** Zeigt die Ansicht die Leseansicht? Ihr Editor ist verborgen; was hineingeschrieben wird, verschwindet ohne Fehler. */
  reading?(): boolean;
  /** Der Text der ganzen Notiz im Editor, frisch. */
  noteText?(): string;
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
