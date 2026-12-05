// vendored from obsidian-kit@0.129.0, src/apps/koda-agent/core/context/build.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Die einzige Stelle, an der ein Volltext-Block entsteht. Pure — alles Aeussere kommt
 * ueber Ports herein.
 *
 * Reihenfolge ist Absicht: gefiltert wird VOR dem Lesen. Eine abgewaehlte Notiz kostet
 * dadurch keinen Dateizugriff, und die Invariante aus `selection.ts` gilt weiter — es
 * gibt nur EINE Filterung, und sie liegt vor dem Rendern. */
import type { ContentPort, LinkPort, WorkspaceSnapshot } from "./ports";
import type { ContextAttachment } from "./types";
import { collectCandidates } from "./candidates";
import { allocateBudget, type LoadedCandidate } from "./select";
import { renderFullContext, headerLine, cutMessage, type RenderExtras } from "./render";
import { basePaths, renderTables, type BaseSnapshot } from "./bases";
import { itemKey, type SelectionKey } from "./selection";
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

export async function buildFullContext(opts: BuildOptions): Promise<ContextAttachment> {
  const hits = opts.hits ?? NO_HITS;
  const bases = opts.bases ?? [];
  // Tabellen zuerst ans Budget: sie sind klein und die Form, die Bases besonders macht (Spec E7).
  // Was sie verbrauchen, fehlt den Notizen — ein Budget, nicht zwei.
  const tabellen = renderTables(bases, opts.budget, opts.lang);
  const kandidaten = collectCandidates({
    mode: opts.mode, snap: opts.snap, links: opts.links,
    linkDepth: opts.linkDepth, manual: opts.manual,
    semantic: hits.kind === "ok" ? hits.paths : [],
    basePaths: basePaths(bases),
  }).filter((c) => !opts.off.has(itemKey(c.source, c.path)));
  // Nur der Vault-Modus meldet einen Fehlschlag: dort IST die Suche der Modus. Im Modus Notiz
  // sind die Nachbarn eine Zugabe und fehlen still (Etappe-3-Zuschnitt Punkt 4).
  const notice = opts.mode === "vault" && hits.kind === "failed" ? semanticNotice(hits.reason, opts.lang) : undefined;

  const geladen: LoadedCandidate[] = [];
  for (const c of kandidaten) {
    const text = await opts.content.read(c.path);
    if (text === null) continue;
    geladen.push({ ...c, content: text });
  }

  const overhead = geladen.reduce((sum, c) => sum + overheadFor(c, opts.lang), 0) + (notice?.length ?? 0) + 1;
  const inhaltsBudget = Math.max(0, opts.budget - overhead - tabellen.used);
  const extras: RenderExtras = { extraBlocks: tabellen.blocks, extraItems: tabellen.items };
  if (notice !== undefined) extras.notice = notice;
  return renderFullContext(allocateBudget(geladen, inhaltsBudget), opts.mode, opts.lang, extras);
}
