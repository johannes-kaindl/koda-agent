// vendored from obsidian-kit@0.161.0, src/apps/koda-agent/core/agent/texts.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Die Sätze, die Koda dem Modell in Werkzeug-Ergebnisse, Stubs und den Zusammenfassungs-Auftrag schreibt: deutsch, wie im Bestand (das Kit liefert englische
 *  Vorgaben, code-kit `agent-loop` und `agent-compaction`; ein gespeicherter Verlauf trägt diese Wortlaute und bleibt gültig). */
import { modeLabel } from "../context/labels";
import type { ContextAttachment } from "../context/types";
import type { AgentTexts } from "../../../../kit/agent-loop";
import { buildSummaryPrompt, type CompactionTexts } from "../../../../kit/agent-compaction";
import { formatBytes } from "../../../../kit/format-bytes";

/** Größe als kurze Angabe (code-kit `formatBytes`, Basis 1000, Komma wie der deutsche Satz drumherum). */
const formatKb = (chars: number): string => formatBytes(chars, { decimalSeparator: "," });

export const KODA_AGENT_TEXTS: AgentTexts = {
  noArguments: (name) => `${name} wurde ohne Argumente aufgerufen — den Aufruf mit allen Pflichtfeldern wiederholen`,
  invalidArguments: (preview) => `ungültige Tool-Argumente (kein JSON): ${preview}`,
  toolFailed: "Tool-Ausführung fehlgeschlagen",
  ocrFailed: "Texterkennung fehlgeschlagen",
  imageUnreadable: (path, error) => `Bild ${path} konnte nicht gesehen und nicht per Texterkennung gelesen werden: ${error}`,
  notRun: "vor diesem Aufruf abgebrochen",
};

export const MERGED_HEADER = "Frühere Anfragen (wörtlich):";

/** Stub-Text eines Kontextblocks: WAS weg ist und WIE es zurückkommt. Der Arbeitsplatz-Block hat kein Gegenstück bei `read_note`, sein Weg zurück ist `get_workspace`. */
export function formatContextStub(ctx: ContextAttachment): string {
  const recover = ctx.mode === "workspace" ? "get_workspace" : "read_note";
  return `[Arbeitskontext · ${modeLabel(ctx.mode, "de")} — ${ctx.items.length} Einträge, ${formatKb(ctx.text.length)}, verdichtet; bei Bedarf über ${recover} erneut lesen]`;
}

/** Die Verdichtungstexte; `lang` ist nur die Sprache, in der die Zusammenfassung geschrieben wird (der Auftrag selbst ist englisch). */
export function kodaCompactionTexts(lang: "de" | "en" = "de"): CompactionTexts<ContextAttachment> {
  return {
    mergedHeader: MERGED_HEADER,
    toolStub: (name, argument, chars) => `[${argument === null ? name : `${name} "${argument}"`} — ${formatKb(chars)}, verdichtet; bei Bedarf erneut aufrufen]`,
    contextStub: (ctx) => formatContextStub(ctx),
    summaryToolResult: (content) => `[Ergebnis: ${content}]`,
    summaryToolCall: (name, args) => `[Werkzeugaufruf: ${name} ${args}]`,
    noAnswer: "(keine Antwort)",
    summaryPrompt: (maxChars, carry) => buildSummaryPrompt({ maxChars, carry, agentName: "Koda", language: lang === "de" ? "German" : "English" }),
    summaryRequest: "Write the summary now.",
  };
}
