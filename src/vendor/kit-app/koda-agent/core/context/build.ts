// vendored from obsidian-kit@0.176.0, src/apps/koda-agent/core/context/build.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Die einzige Stelle, an der ein Volltext-Block entsteht. Pure — alles Aeussere kommt
 * ueber Ports herein.
 *
 * Reihenfolge ist Absicht: gefiltert wird VOR dem Lesen. Eine abgewaehlte Notiz kostet
 * dadurch keinen Dateizugriff, und die Invariante aus `selection.ts` gilt weiter — es
 * gibt nur EINE Filterung, und sie liegt vor dem Rendern. */
import type { ContentPort, LinkPort, WorkspaceSnapshot } from "./ports";
import type { ContextAttachment } from "./types";
import { collectCandidates } from "./candidates";
import { allocateBudget, isLinkedSource, MAX_LINKED_NOTES, type LoadedCandidate } from "./select";
import { renderFullContext, headerLine, cutMessage, moreLinkedMessage, type RenderExtras } from "./render";
import { basePaths, renderTables, type BaseSnapshot } from "./bases";
import { basesWithout, itemKey, type SelectionKey } from "./selection";
import { NO_HITS, semanticNotice, type SemanticHits } from "./semantic";

export interface BuildOptions {
  mode: "note" | "tabs" | "vault";
  snap: WorkspaceSnapshot;
  links: LinkPort;
  content: ContentPort;
  manual: readonly string[];
  off: ReadonlySet<SelectionKey>;
  linkDepth: number;
  budget: number;
  lang: "de" | "en";
  /** vault-rag-Ergebnis (`fetchSemanticHits`). Fehlt es, verhaelt sich der Bau wie in Etappe 2. */
  hits?: SemanticHits;
  /** Gesperrte Notizen: nicht gelesen, nicht genannt. */
  withheld?: (path: string) => boolean;
  /** Uebernommene Bases (Etappe 3b). */
  bases?: readonly BaseSnapshot[];
}

/** Fixe Zeichenlast eines Eintrags, die `allocateBudget` nicht sieht, weil sie erst beim
 *  Rendern entsteht: Ueberschrift, Trenner zwischen Bloecken, und — als sichere Obergrenze,
 *  weil die tatsaechliche Kuerzung von der Budget-Verteilung selbst abhaengt — die
 *  Kuerzungs-Meldung. Ohne diesen Abzug verteilt `allocateBudget` das volle Budget auf
 *  reinen Inhalt, und der gerenderte Block ueberschreitet die Einstellung um ein Vielfaches
 *  (Befund 2: bei 300 Eintraegen à 3000 Zeichen und Budget 20000 kamen so 58604 Zeichen heraus).
 *  Der gezeigte Wert in der Kuerzungs-Meldung kann hoechstens so viele Ziffern haben wie der
 *  volle Wert (gezeigt <= voll) — eine Ziffernfolge aus Neunen derselben Laenge ist damit eine
 *  sichere Obergrenze fuer die Meldungslaenge, ganz ohne die Budget-Verteilung vorwegzunehmen. */
function overheadFor(c: LoadedCandidate, lang: BuildOptions["lang"]): number {
  const header = headerLine(c, lang);
  const obergrenze = Number("9".repeat(String(c.content.length).length || 1));
  const meldung = cutMessage(obergrenze, c.content.length, c.path, lang);
  return header.length + 1 /* Zeilenumbruch vor dem Inhalt */
    + 2 /* Bloecke werden mit "\n\n" verbunden */
    + meldung.length + 1 /* Zeilenumbruch vor der Meldung, falls gekuerzt wird */;
}

const TEXT_FILES = /\.(md|markdown|txt|canvas|base|csv|tsv|json|ya?ml|xml|tex|org|log|css|[cm]?[jt]sx?|py|sh)$/i;
/** Was `read_image` annimmt. */
const READABLE_IMAGES = /\.(png|jpe?g|gif|webp)$/i;

/** Was statt des Inhalts in den Block geht, wenn die Datei kein lesbarer Text ist (Bild, PDF, HTML …): nur der Hinweis unter ihrem Pfad. */
function instead(path: string, lang: BuildOptions["lang"]): string | null {
  if (TEXT_FILES.test(path)) return null;
  if (READABLE_IMAGES.test(path)) return lang === "de" ? "(Bild, nicht mitgeschickt. Lesen mit read_image.)" : "(Image, not included. Read it with read_image.)";
  return lang === "de" ? "(Kein Textinhalt mitgeschickt, nur der Pfad.)" : "(No text content included, only the path.)";
}

export async function buildFullContext(opts: BuildOptions): Promise<ContextAttachment> {
  const hits = opts.hits ?? NO_HITS;
  const bases = basesWithout(opts.bases ?? [], opts.off);
  // Tabellen zuerst ans Budget: sie sind klein und die Form, die Bases besonders macht (Spec E7).
  // Was sie verbrauchen, fehlt den Notizen — ein Budget, nicht zwei.
  const tabellen = renderTables(bases, opts.budget, opts.lang);
  const kandidaten = collectCandidates({
    mode: opts.mode, snap: opts.snap, links: opts.links,
    linkDepth: opts.linkDepth, manual: opts.manual,
    semantic: hits.kind === "ok" ? hits.paths : [],
    basePaths: basePaths(bases),
  }).filter((c) => !opts.off.has(itemKey(c.source, c.path)) && opts.withheld?.(c.path) !== true);
  // Nur der Vault-Modus meldet einen Fehlschlag: dort IST die Suche der Modus. Im Modus Notiz
  // sind die Nachbarn eine Zugabe und fehlen still (Etappe-3-Zuschnitt Punkt 4).
  const notice = opts.mode === "vault" && hits.kind === "failed" ? semanticNotice(hits.reason, opts.lang) : undefined;

  const geladen: LoadedCandidate[] = [];
  let verlinkt = 0;
  let weitere = 0;
  for (const c of kandidaten) {
    const linked = isLinkedSource(c.source);
    if (linked && verlinkt >= MAX_LINKED_NOTES) { weitere++; continue; }
    const hint = instead(c.path, opts.lang);
    // Ein verlinktes Bild hätte nichts zu zeigen und belegt keinen der Plätze.
    if (linked && hint !== null) { weitere++; continue; }
    const read = await opts.content.read(c.path);
    if (read === null) continue;
    const text = hint ?? read;
    if (linked) {
      // Eine leere Notiz belegt keinen der Plätze: sie hätte nichts zu zeigen.
      if (text.trim() === "") { weitere++; continue; }
      verlinkt++;
    }
    geladen.push({ ...c, content: text });
  }

  // Die Restzeile zählt mit; ihre größtmögliche Länge ist die mit allen Kandidaten.
  const restPlatz = weitere > 0 || verlinkt > 0 ? moreLinkedMessage(kandidaten.length, opts.lang).length + 2 : 0;
  const overhead = geladen.reduce((sum, c) => sum + overheadFor(c, opts.lang), 0) + (notice?.length ?? 0) + 1 + restPlatz;
  const inhaltsBudget = Math.max(0, opts.budget - overhead - tabellen.used);
  const extras: RenderExtras = { extraBlocks: tabellen.blocks, extraItems: tabellen.items };
  if (notice !== undefined) extras.notice = notice;
  // Reicht das Budget nicht einmal für ein Zeichen, zählt die verlinkte Notiz zum Rest statt als leere Zeile zu erscheinen.
  const zugeteilt = allocateBudget(geladen, inhaltsBudget);
  const sichtbar = zugeteilt.filter((e) => !(isLinkedSource(e.source) && e.shown === ""));
  weitere += zugeteilt.length - sichtbar.length;
  if (weitere > 0) extras.moreLinked = weitere;
  return renderFullContext(sichtbar, opts.mode, opts.lang, extras);
}
