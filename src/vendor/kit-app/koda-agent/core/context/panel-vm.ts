// vendored from obsidian-kit@0.173.0, src/apps/koda-agent/core/context/panel-vm.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Was der Kontext-Tab zeigt — als reine Funktion des Zustands (UI-STANDARD §4).
 * Der Renderer im Panel baut daraus DOM und trifft keine eigene Entscheidung.
 *
 * Die Größenmessung ruft denselben `renderWorkspaceContext`/`buildFullContext` wie
 * `currentContext()`: die Summenzeile misst damit den Block, der wirklich gesendet wird,
 * statt ihn nachzurechnen. Zwei Wege zu einer Zahl wären zwei Wahrheiten. */
import { CHARS_PER_TOKEN } from "../../../../kit/model-context";
import { baseName } from "../../../../kit/rel-path";
import type { ContentPort, LinkPort, WorkspaceSnapshot } from "./ports";
import { isLinkedSource, type Candidate } from "./select";
import type { ContextMode, ContextSource } from "./types";
import { applySelection, basesWithout, itemKey, type SelectionKey } from "./selection";
import { dedupeTabs, renderWorkspaceContext } from "./workspace-line";
import { collectCandidates } from "./candidates";
import { buildFullContext } from "./build";
import { basePaths, renderTables, withBaseTables, type BaseSnapshot } from "./bases";
import { MIN_QUERY_CHARS, NO_HITS, semanticNotice, type SemanticHits } from "./semantic";
import { formatBytes } from "../../../../kit/format-bytes";

export interface PanelChip {
  source: ContextSource;
  path: string;
  label: string;
  hint: string;
  off: boolean;
  /** Das Kreuz ENTFERNT statt abzuwaehlen — nur bei manuellen Eintraegen. Ein abgewaehlter
   *  manueller Eintrag bliebe sonst fuer immer als Chip ohne Zweck stehen. */
  removable: boolean;
  /** Nur bei manuellen Eintraegen: Die Notiz waere auch ohne ihn dabei (vorn, Tab, Verweis, Treffer, Base). */
  elsewhere?: boolean;
  /** Was ein Klick auf den Namen oeffnet; fehlt es, gilt `path`. Base-Chips tragen als `path` die Schnappschuss-ID — die ist keine Datei. */
  openPath?: string;
}
export interface PanelSection {
  id: string;
  title: string;
  chips: PanelChip[];
  empty: string;
  /** Eine Zeile ueber den Chips — z. B. warum der Vault-Abschnitt leer ist. "" = keine. */
  note: string;
}
export interface PanelViewModel {
  sections: PanelSection[];
  chars: number;
  summary: string;
  state: "is-ok" | "is-warning";
  hasOff: boolean;
  /** Link-Tiefe fuer den Stepper; `null` ausserhalb des Modus Notiz. */
  depth: number | null;
  /** Ob manuelle Eintraege im aktuellen Modus ueberhaupt mitgehen (Spec E1: der
   *  Arbeitsplatz-Block schickt Zeiger, keine Inhalte). */
  manualEnabled: boolean;
  /** Trefferzahl fuer den K-Stepper; `null` ausserhalb von Notiz und Vault. */
  autoK: number | null;
}

export interface PanelOptions {
  lang: "de" | "en";
  selectionMax: number;
  tabsMax: number;
  frontmatterMax: number;
  windowTokens: number;
  budget: number;
  linkDepth: number;
  autoK: number;
  /** vault-rag-Ergebnis fuer Vault-Treffer bzw. Nachbarn. */
  hits?: SemanticHits;
  /** Der Entwurf im Eingabefeld — nur fuer den Hinweis „Tippe eine Frage". */
  query?: string;
  manual: readonly string[];
  links: LinkPort;
  content: ContentPort;
  /** Uebernommene Bases (Etappe 3b). */
  bases?: readonly BaseSnapshot[];
}

const T = {
  de: {
    workspace: "Arbeitsplatz",
    empty: "Keine aktive Notiz — öffne eine Notiz im Hauptbereich.",
    chars: (n: number) => `${n} Z.`,
    summary: (chars: number, pct: number) => `${formatBytes(chars, { decimalSeparator: "," })} · Fenster ${pct} %`,
    alsoTab: "auch als Tab",
    note: "Notiz",
    tabs: "Tabs",
    manual: "Manuell",
    vault: "Vault",
    related: "ähnlich",
    vaultQuery: "Tippe eine Frage (ab 3 Zeichen) — passende Notizen erscheinen hier.",
    vaultNone: "Keine passenden Notizen im Index.",
    emptyNote: "Keine aktive Notiz — öffne eine Notiz im Hauptbereich.",
    emptyTabs: "Keine offenen Notizen.",
    emptyManual: "Nichts von Hand hinzugefügt.",
    level: (n: number) => `Ebene ${n}`,
    manualOff: "wirkt in den Modi Notiz, Alle Tabs und Vault",
    moreLinked: (n: number) => (n === 1 ? "1 weitere verlinkte Notiz nicht im Kontext" : `${n} weitere verlinkte Notizen nicht im Kontext`),
    unreadable: "nicht lesbar",
    bases: "Bases",
    fromBase: "aus Base",
    rows: (n: number) => (n === 1 ? "1 Zeile" : `${n} Zeilen`),
    emptyBases: "Keine Base übernommen — öffne eine Base, wähle die Ansicht „Koda-Kontext“ und drücke „Als Kontext übernehmen“.",
    baseNotesOff: "Notizen wirken in den Modi Notiz, Alle Tabs und Vault",
  },
  en: {
    workspace: "Workspace",
    empty: "No active note — open one in the main area.",
    chars: (n: number) => `${n} chars`,
    summary: (chars: number, pct: number) => `${formatBytes(chars)} · window ${pct} %`,
    alsoTab: "also a tab",
    note: "Note",
    tabs: "Tabs",
    manual: "Manual",
    vault: "Vault",
    related: "similar",
    vaultQuery: "Type a question (3 characters or more) — matching notes appear here.",
    vaultNone: "No matching notes in the index.",
    emptyNote: "No active note — open one in the main area.",
    emptyTabs: "No open notes.",
    emptyManual: "Nothing added by hand.",
    level: (n: number) => `level ${n}`,
    manualOff: "takes effect in the Note, All tabs and Vault modes",
    moreLinked: (n: number) => (n === 1 ? "1 more linked note not in the context" : `${n} more linked notes not in the context`),
    unreadable: "not readable",
    bases: "Bases",
    fromBase: "from a base",
    rows: (n: number) => (n === 1 ? "1 row" : `${n} rows`),
    emptyBases: "No base adopted — open a base, pick the view “Koda context” and press “Use as context”.",
    baseNotesOff: "notes take effect in the Note, All tabs and Vault modes",
  },
} as const;

/** Dateiname ohne Ordner und ohne `.md`. Der volle Pfad steht im Tooltip des Chips —
 *  in einer schmalen Sidebar ist er als Beschriftung unbrauchbar. */
function chipLabel(path: string): string {
  const base = baseName(path);
  return base.endsWith(".md") ? base.slice(0, -3) : base;
}

/** Ab diesem Anteil des Kontextfensters wird die Anzeige gelb. Die Schätzung (4 Zeichen ≈ 1 Token, `CHARS_PER_TOKEN.optimistic`) ist dieselbe wie bei der Verdichtung. */
const WARN_AT = 0.8;

function workspaceSection(
  snap: WorkspaceSnapshot,
  off: ReadonlySet<SelectionKey>,
  opts: { lang: "de" | "en"; selectionMax: number; tabsMax: number; frontmatterMax: number; windowTokens: number },
  t: (typeof T)[keyof typeof T],
): PanelSection {
  const chips: PanelChip[] = [];
  const a = snap.active;
  if (a !== null) {
    const activeOff = off.has(itemKey("active", a.path));
    chips.push({ source: "active", path: a.path, label: chipLabel(a.path), hint: "", off: activeOff, removable: false });
    if (a.selection !== "") {
      // Befund 4 (Review 2026-09-05): faellt die aktive Notiz aus dem Block, nimmt sie die
      // Markierung mit (`selection.ts`: `active = null` loescht auch `selection`). Der Chip
      // muss das ANZEIGEN, auch wenn sein eigener `contextOff`-Zustand das nicht sagt — sonst
      // wirkt er "an", obwohl nichts mehr gesendet wird. Der gespeicherte Zustand bleibt
      // unangetastet: wer die Notiz wieder anwaehlt, bekommt seine eigene Markierungs-Abwahl
      // zurueck, nicht die der Notiz.
      const selectionOff = off.has(itemKey("selection", a.path));
      chips.push({
        source: "selection", path: a.path, label: chipLabel(a.path),
        hint: t.chars(a.selection.length), off: activeOff || selectionOff, removable: false,
      });
    }
  }
  // Entdoppelt wie der Block selbst: zwei Chips fuer dieselbe Notiz UNTER DERSELBEN Quelle
  // waeren zwei Schalter fuer einen Zustand — der zweite Klick saehe wirkungslos aus.
  // Die aktive Notiz bleibt trotzdem in der Tab-Liste (wie `renderWorkspaceContext` sie behaelt): ohne eigenen Chip waere
  // der Tab-Eintrag im gesendeten Block, aber im Kontext-Tab unsichtbar. Beide Chips schalten dieselbe Notiz (`itemKey`).
  for (const x of dedupeTabs(snap.tabs)) {
    const isActive = a !== null && x.path === a.path;
    chips.push({
      source: "tab", path: x.path, label: chipLabel(x.path),
      hint: isActive ? t.alsoTab : "", off: off.has(itemKey("tab", x.path)), removable: false,
    });
  }
  return { id: "workspace", title: t.workspace, chips, empty: chips.length === 0 ? t.empty : "", note: "" };
}

function sourceSection(
  mode: "note" | "tabs" | "vault",
  kandidaten: readonly Candidate[],
  manual: ReadonlySet<string>,
  off: ReadonlySet<SelectionKey>,
  groessen: ReadonlyMap<string, { chars: number }>,
  t: (typeof T)[keyof typeof T],
  note: string,
): PanelSection {
  // Ausgeblendet wird nach PFAD, nicht nach `c.source` (Ruling 2026-09-05, Korrektur zu
  // `0ab7e52`): `collectCandidates` nimmt die aktive Notiz VOR dem manuellen Eintrag und
  // dedupliziert nach Pfad (`candidates.ts`) — eine Notiz, die zugleich aktiv UND von Hand
  // hinzugefuegt ist, traegt hier also `source: "active"`, obwohl ihr Zuhause im Panel der
  // Abschnitt Manuell ist. Ein Filter auf `c.source !== "manual"` (der Fehlversuch aus
  // `0ab7e52`) uebersieht genau diesen Fall, weil der interne Quellname nur ein
  // Implementierungsdetail der Entdopplung ist, kein Merkmal fuer die Anzeige. Das bleibt
  // trotzdem KEINE zweite Filterung im verbotenen Sinn (die waere eine zweite Anwendung
  // der Abwahl-Regel `off`, und die gibt es genau einmal, in `buildFullContext`) — es ist
  // eine Aufteilung der ANZEIGE nach Quelle, und genau dafuer sind Abschnitte da. Die
  // Kandidatenliste, die in `buildFullContext` geht, bleibt unangetastet; es aendert sich
  // nur, in welchem Abschnitt ein Chip erscheint.
  const eigene = kandidaten.filter((c) => !manual.has(c.path));
  // Verlinkte Notizen über der Grenze stehen nicht im Block und bekommen keinen Chip; abgewählte bleiben, sonst gäbe es keinen Weg zurück.
  const gezeigt = eigene.filter((c) => !isLinkedSource(c.source) || off.has(itemKey(c.source, c.path)) || groessen.has(`${c.source}:${c.path}`));
  const weitere = eigene.length - gezeigt.length;
  const chips: PanelChip[] = gezeigt
    .map((c) => {
      const chipOff = off.has(itemKey(c.source, c.path));
      const groesse = groessen.get(`${c.source}:${c.path}`);
      const teile: string[] = [];
      if (groesse !== undefined) teile.push(t.chars(groesse.chars));
      if (c.depth !== undefined) teile.push(t.level(c.depth));
      if (c.source === "related") teile.push(t.related);
      // Die Quelle steht am Chip: wer im Vault-Modus einen Treffer sieht, soll lesen koennen,
      // dass er aus vault-rag kommt (Nachtrag Johannes, 2026-09-25).
      if (c.source === "vault") teile.push("vault-rag");
      if (c.source === "base") teile.push(t.fromBase);
      return {
        source: c.source, path: c.path, label: chipLabel(c.path),
        hint: teile.join(", "), off: chipOff, removable: false,
      };
    });
  const id = mode;
  const title = mode === "note" ? t.note : mode === "tabs" ? t.tabs : t.vault;
  const empty = mode === "note" ? t.emptyNote : mode === "tabs" ? t.emptyTabs : "";
  const hinweise = [note, weitere > 0 ? t.moreLinked(weitere) : ""].filter((x) => x !== "");
  return { id, title, chips, empty: chips.length === 0 && weitere === 0 ? empty : "", note: hinweise.join(" · ") };
}

function manualSection(
  manual: readonly string[],
  kandidatenByPath: ReadonlyMap<string, Candidate>,
  off: ReadonlySet<SelectionKey>,
  groessen: ReadonlyMap<string, { chars: number }>,
  elsewhere: ReadonlySet<string>,
  enabled: boolean,
  t: (typeof T)[keyof typeof T],
): PanelSection {
  const chips: PanelChip[] = manual.map((path) => {
    const kandidat = kandidatenByPath.get(path);
    // Ist der Pfad ein Kandidat geworden (jeder Fall ausser Arbeitsplatz, wo `collectCandidates` gar nicht laeuft),
    // uebernimmt der Chip dessen Quelle UND Groesse: `build.ts` fuehrt die Groesse unter der Quelle des Kandidaten
    // (Ruling 2026-09-05). Ohne Kandidat bleibt der Hinweis, dass er hier nicht wirkt.
    if (kandidat !== undefined) {
      const chipOff = off.has(itemKey(kandidat.source, path));
      const groesse = groessen.get(`${kandidat.source}:${path}`);
      const teile: string[] = [];
      if (groesse !== undefined) teile.push(t.chars(groesse.chars));
      // Befund 6 (Abschluss-Review): eine fehlende Groesse OHNE Abwahl heisst nicht
      // "nichts zu zeigen", sondern `build.ts` hat `content.read()` mit `null` verworfen —
      // die Datei ist weg oder unlesbar. Bei Abwahl fehlt die Groesse ebenfalls (gefiltert
      // wird VOR dem Lesen), das ist aber der Normalfall und braucht keinen Hinweis.
      else if (!chipOff) teile.push(t.unreadable);
      if (kandidat.depth !== undefined) teile.push(t.level(kandidat.depth));
      return {
        source: kandidat.source, path, label: chipLabel(path),
        hint: teile.join(", "), off: chipOff, removable: true, elsewhere: elsewhere.has(path),
      };
    }
    return {
      source: "manual" as const, path, label: chipLabel(path),
      hint: enabled ? "" : t.manualOff,
      off: off.has(itemKey("manual", path)),
      removable: true,
    };
  });
  return { id: "manual", title: t.manual, chips, empty: chips.length === 0 ? t.emptyManual : "", note: "" };
}

/** Die uebernommenen Bases — immer da: der Empty-State erklaert, wie man eine Base uebernimmt. Der Chip oeffnet die Base-Datei und
 *  entfernt den Schnappschuss (kein Abwaehlen, wie beim manuellen Eintrag: ein abgewaehlter bliebe als Chip ohne Zweck stehen). */
function basesSection(bases: readonly BaseSnapshot[], leftOut: readonly string[], fullMode: boolean, t: (typeof T)[keyof typeof T]): PanelSection {
  const chips: PanelChip[] = bases.map((b) => {
    const teile = [t.rows(b.rows.length), b.takenAt.slice(11)];
    if (b.form === "notes" && !fullMode) teile.push(t.baseNotesOff);
    return {
      source: "base" as const, path: b.id, openPath: b.basePath,
      label: `${chipLabel(b.basePath).replace(/\.base$/, "")} · ${b.viewName}`,
      hint: teile.join(", "), off: false, removable: true,
    };
  });
  // Abgewählte Zeilen fehlen in der Tabelle. Hier stehen sie, sonst gäbe es keinen Weg zurück.
  chips.push(...leftOut.map((path) => ({ source: "base" as const, path, label: chipLabel(path), hint: "", off: true, removable: false })));
  return { id: "bases", title: t.bases, chips, empty: chips.length === 0 ? t.emptyBases : "", note: "" };
}

/** Was der Vault-Abschnitt ueber seine Treffer sagt. Nur Vault meldet sich — die Nachbarn im
 *  Modus Notiz sind eine Zugabe und schweigen (Etappe-3-Zuschnitt Punkt 4). */
function vaultNote(hits: SemanticHits, query: string, lang: "de" | "en", t: (typeof T)[keyof typeof T]): string {
  if (hits.kind === "failed") return semanticNotice(hits.reason, lang);
  if (query.trim().length < MIN_QUERY_CHARS) return t.vaultQuery;
  if (hits.kind === "ok" && hits.paths.length === 0) return t.vaultNone;
  return "";
}

export async function buildPanelViewModel(
  mode: Exclude<ContextMode, "off">,
  snap: WorkspaceSnapshot,
  off: ReadonlySet<SelectionKey>,
  opts: PanelOptions,
): Promise<PanelViewModel> {
  const t = T[opts.lang];
  const sections: PanelSection[] = [];
  const manualEnabled = mode !== "workspace";
  const manualSet = new Set(opts.manual);
  const hits = opts.hits ?? NO_HITS;
  const bases = opts.bases ?? [];
  let kandidatenByPath: ReadonlyMap<string, Candidate> = new Map();
  let groessen: ReadonlyMap<string, { chars: number }> = new Map();
  let elsewhere: ReadonlySet<string> = new Set();

  let text: string;
  if (mode === "workspace") {
    sections.push(workspaceSection(snap, off, opts, t));
    text = withBaseTables(renderWorkspaceContext(applySelection(snap, off), opts), renderTables(basesWithout(bases, off), opts.budget, opts.lang)).text;
  } else {
    // Chips kommen aus der UNGEFILTERTEN Kandidatenliste: ein abgewaehlter Eintrag muss
    // sichtbar bleiben, sonst gaebe es keinen Weg zurueck. Die GROESSEN kommen dagegen aus
    // dem gefilterten Block — es gibt also genau EINE Filterung (in `buildFullContext`),
    // und die Chip-Liste leitet keine zweite ab. Genau hier riss in Etappe 2a der einzige
    // Riss auf, der kein Task-Review sah.
    const ctx = await buildFullContext({
      mode, snap, links: opts.links, content: opts.content,
      manual: opts.manual, off, linkDepth: opts.linkDepth, budget: opts.budget, lang: opts.lang, hits, bases,
    });
    groessen = new Map(ctx.items.map((i) => [`${i.source}:${i.path}`, i]));
    const sources = { mode, snap, links: opts.links, linkDepth: opts.linkDepth, semantic: hits.kind === "ok" ? hits.paths : [], basePaths: basePaths(bases) };
    const kandidaten = collectCandidates({ ...sources, manual: opts.manual });
    if (opts.manual.length > 0) elsewhere = new Set(collectCandidates({ ...sources, manual: [] }).map((c) => c.path));
    kandidatenByPath = new Map(kandidaten.map((c) => [c.path, c]));
    sections.push(sourceSection(mode, kandidaten, manualSet, off, groessen, t, mode === "vault" ? vaultNote(hits, opts.query ?? "", opts.lang, t) : ""));
    text = ctx.text;
  }
  sections.push(manualSection(opts.manual, kandidatenByPath, off, groessen, elsewhere, manualEnabled, t));
  const shown = new Set(sections.flatMap((s) => s.chips.map((c) => c.path)));
  const leftOut = [...new Set(bases.flatMap((b) => b.rows.map((r) => r.path)))].filter((p) => off.has(itemKey("base", p)) && !shown.has(p));
  sections.push(basesSection(basesWithout(bases, off), leftOut, mode !== "workspace", t));

  const pct = Math.min(100, Math.round((text.length / CHARS_PER_TOKEN.optimistic / Math.max(1, opts.windowTokens)) * 100));
  return {
    sections,
    chars: text.length,
    summary: t.summary(text.length, pct),
    state: pct >= WARN_AT * 100 ? "is-warning" : "is-ok",
    hasOff: off.size > 0 || opts.manual.length > 0 || bases.length > 0,
    depth: mode === "note" ? opts.linkDepth : null,
    manualEnabled,
    autoK: mode === "note" || mode === "vault" ? opts.autoK : null,
  };
}
