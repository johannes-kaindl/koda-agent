// vendored from obsidian-kit@0.131.0, src/apps/koda-agent/core/agent/compaction/project.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Projektion des Verlaufs fuer das Modell.
 *
 * Der Verlauf (`LogEntry[]`) bleibt, was er ist — der Nutzer sieht ihn vollstaendig, das
 * JSONL ist append-only. Was auf den Draht geht, ist eine PROJEKTION: ein Fold von links
 * ueber die Verdichtungs-Marken. Eine Marke referenziert nichts; ihre Position ist die
 * Referenz („alles vor mir nach dieser Regel“). Ohne Marke ist die Projektion identisch
 * zum Verlauf. Die Entfernung der Stufe-2-Region ist nur deshalb verwaisungssicher, weil eine
 * Nutzer-Nachricht nie mitten in einer Runde auftauchen kann — `view.ts` verweigert Eingaben,
 * solange `plugin.busy` steht. Unveraenderte Nachrichten liefert die Projektion per Referenz
 * zurueck — Aufrufer duerfen sie nie beschreiben. Spec:
 * Vault-Cockpit `_SDD/2026-08-18-koda-compaction-design.md` */
import { isCompactionRecord, isErrorRecord, isSessionStateRecord, type ChatMessage, type CompactionRecord, type LogEntry } from "../types";
import { modeLabel } from "../../context/labels";
import { IMAGE_EST_CHARS } from "../../tools/images";
import type { ContextAttachment } from "../../context/types";
import { formatBytes } from "../../../../../kit/format-bytes";

/** Unter dieser Laenge spart ein Stub nichts — Fehler-Ergebnisse (`ERROR: …`) bleiben. */
export const STUB_MIN_CHARS = 160;

export const MERGED_HEADER = "Frühere Anfragen (wörtlich):";

/** Ein Kontextblock ist Material wie ein Tool-Ergebnis, kein Nutzertext (Spec E4). */
export function shouldStub(m: ChatMessage): boolean {
  // Ein Bild ist der Hauptteil seines Ergebnisses, der Text daneben nur ein kurzer Marker:
  // ohne diese Zeile bliebe es unter der Laengenschwelle und damit fuer immer im Kontext.
  if (m.role === "tool") return m.stubbed !== true && (m.content.length > STUB_MIN_CHARS || (m.images?.length ?? 0) > 0);
  if (m.role === "user" && m.context !== undefined) return m.contextStubbed !== true && m.context.text.length > STUB_MIN_CHARS;
  return false;
}

/** Zeichen, die ein Stub an dieser Nachricht spart. */
export function stubbableChars(m: ChatMessage): number {
  if (m.role === "tool") return m.content.length + (m.images?.length ?? 0) * IMAGE_EST_CHARS;
  return m.context?.text.length ?? 0;
}

/** Stub-Text fuer einen Kontextblock: WAS weg ist und WIE es zurueckkommt. Deutsch wie
 *  `formatStub` — der Prompt-Regelblock ist englisch, die Stubs sind es im Bestand nicht.
 *  Der Rueckweg haengt vom Modus ab: der Arbeitsplatz-Block hat kein Gegenstueck bei
 *  `read_note` (er ist keine einzelne Notiz) — sein Weg zurueck ist `get_workspace`. */
export function formatContextStub(ctx: ContextAttachment): string {
  const recover = ctx.mode === "workspace" ? "get_workspace" : "read_note";
  return `[Arbeitskontext · ${modeLabel(ctx.mode, "de")} — ${ctx.items.length} Einträge, ${formatKb(ctx.text.length)}, verdichtet; bei Bedarf über ${recover} erneut lesen]`;
}

function coreArgument(args: string): string | null {
  try {
    const parsed: unknown = JSON.parse(args);
    if (typeof parsed !== "object" || parsed === null) return null;
    const rec = parsed as Record<string, unknown>;
    for (const key of ["path", "query", "folder"]) {
      const v = rec[key];
      if (typeof v === "string" && v !== "") return v;
    }
  } catch {
    // kein JSON — dann ohne Kernargument
  }
  return null;
}

/** Größe als kurze Angabe (code-kit `formatBytes`, Basis 1000, Komma wie der deutsche Satz drumherum). */
function formatKb(chars: number): string {
  return formatBytes(chars, { decimalSeparator: "," });
}

/** Stub-Text: sagt dem Modell WAS weg ist und WIE es zurueckkommt. */
export function formatStub(name: string, args: string, chars: number): string {
  const arg = coreArgument(args);
  const head = arg === null ? name : `${name} "${arg}"`;
  return `[${head} — ${formatKb(chars)}, verdichtet; bei Bedarf erneut aufrufen]`;
}

/** Ein projizierter Eintrag traegt seine Quelle mit — die braucht Stufe 1 fuer den Stub-Text
 *  (Originalgroesse) und Stufe 2 fuer die flache Fortschreibung des merged-Blocks. */
interface Slot {
  msg: ChatMessage;
  /** Nur bei merged-Nachrichten: die woertlichen Nutzer-Anfragen. */
  parts?: string[];
  /** Stufe 1 hat den Kontextblock dieser Nutzer-Nachricht gestubbt. */
  contextStubbed?: true;
}

/** Fasst mehrere `user`-Nachrichten zu einer zusammen — vorsorglich gegen Chat-Templates
 *  (Gemma), die zwei `user`-Rollen hintereinander ablehnen sollen ("roles must alternate").
 *  Gegen LM Studio (2026-08-18, Vault-Cockpit `_Intern/LAB.md`) hat keines von 8 Modellen (4x Gemma, 4x Qwen)
 *  das quittiert — die Begründung bleibt also vorsorglich, nicht gemessen bestätigt; das
 *  Zusammenfassen schadet aber nicht und bleibt deshalb bestehen. */
function renderMerged(parts: string[]): ChatMessage {
  const body = parts.map((p, i) => `${i + 1}. ${p}`).join("\n");
  return { role: "user", content: `${MERGED_HEADER}\n${body}`, merged: true };
}

/** Indizes der Nachrichten, die eine Stufe-1-Marke mit diesem K stubben wuerde — EINE Regel
 *  fuer Marke (planStage1) und Projektion (applyStage1), damit beide nie auseinanderlaufen.
 *  K zaehlt positionell die K juengsten Kandidaten — Tool-Ergebnisse UND Kontextbloecke in
 *  einer Reihe (auch kurze oder schon gestubbte); gestubbt wird davon jenseits, was
 *  `shouldStub` erlaubt. */
export function stage1Targets(msgs: ChatMessage[], keep: number): number[] {
  const targets: number[] = [];
  let seen = 0;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]!;
    const candidate = m.role === "tool" || (m.role === "user" && m.context !== undefined);
    if (!candidate) continue;
    seen++;
    if (seen <= keep) continue;
    if (!shouldStub(m)) continue;
    targets.push(i);
  }
  return targets;
}

function applyStage1(slots: Slot[], rec: CompactionRecord, calls: Map<string, { name: string; args: string }>): void {
  // Die Zaehlung sieht das Slot-Flag, damit ein schon gestubbter Block nicht erneut zaehlt.
  const view = slots.map((s): ChatMessage => (s.contextStubbed === true ? { ...s.msg, contextStubbed: true } : s.msg));
  for (const i of stage1Targets(view, rec.keepToolResults)) {
    const m = slots[i]!.msg;
    if (m.role === "user") { slots[i] = { ...slots[i]!, contextStubbed: true }; continue; }
    const c = calls.get(m.toolCallId ?? "");
    slots[i] = {
      msg: {
        role: "tool",
        toolCallId: m.toolCallId,
        content: formatStub(c?.name ?? "tool", c?.args ?? "", m.content.length),
        stubbed: true,
      },
    };
  }
}

function applyStage2(slots: Slot[], rec: CompactionRecord): Slot[] {
  if (rec.summary === undefined || rec.summary === "") return slots;
  const start = slots.findIndex((s) => s.msg.role !== "system");
  if (start === -1) return slots;
  let lastUser = -1;
  for (let i = slots.length - 1; i >= start; i--) {
    if (slots[i]!.msg.role === "user") { lastUser = i; break; }
  }
  // Region = [start, lastUser): abgeschlossene Runden. Leer -> nichts zu tun.
  if (lastUser <= start) return slots;
  const parts: string[] = [];
  for (let i = start; i < lastUser; i++) {
    const s = slots[i]!;
    if (s.msg.role !== "user") continue;
    if (s.parts) parts.push(...s.parts); // flach fortschreiben statt verschachteln
    else parts.push(s.msg.content);
  }
  const merged: Slot = { msg: renderMerged(parts), parts };
  const summary: Slot = { msg: { role: "assistant", content: rec.summary } };
  return [...slots.slice(0, start), merged, summary, ...slots.slice(lastUser)];
}

/** Eine Art Projektion neben Stufe 1 und 2: eine Regel ueber den AKTUELLEN Zustand statt einer Marke mit
 *  Position. Sie sieht ein Werkzeug-Ergebnis samt Aufruf (Name, Argumente) und liefert den Ersatztext oder
 *  `null` („nicht meine“). Die Skill-Regel (`abilities/projection.ts`) ist die erste, die Kontext-Werkstatt
 *  (Welle 25) haengt ihre Arten daneben, ohne diese umzubauen. */
export type ToolResultRule = (call: { name: string; args: string }, content: string) => string | null;

/** Regeln nach dem Fold, auf jedes Ergebnis, das nicht schon ein Stub und kein Fehler ist; die erste Regel
 *  mit Ergebnis gewinnt. Der Ersatz ist selbst ein Stub (`stubbed`), damit Stufe 1 ihn nicht noch einmal anfasst. */
function applyRules(slots: Slot[], rules: readonly ToolResultRule[], calls: Map<string, { name: string; args: string }>): void {
  for (let i = 0; i < slots.length; i++) {
    const m = slots[i]!.msg;
    if (m.role !== "tool" || m.stubbed === true || m.content.startsWith("ERROR:")) continue;
    const c = calls.get(m.toolCallId ?? "");
    if (c === undefined) continue;
    for (const rule of rules) {
      const out = rule(c, m.content);
      if (out === null) continue;
      slots[i] = { msg: { role: "tool", toolCallId: m.toolCallId, content: out, stubbed: true } };
      break;
    }
  }
}

export function projectForModel(entries: LogEntry[], rules: readonly ToolResultRule[] = []): ChatMessage[] {
  let slots: Slot[] = [];
  const calls = new Map<string, { name: string; args: string }>();
  for (const e of entries) {
    if (isCompactionRecord(e)) {
      if (e.stage === 1) applyStage1(slots, e, calls);
      else slots = applyStage2(slots, e);
      continue;
    }
    if (isErrorRecord(e) || isSessionStateRecord(e)) continue;
    if (e.role === "assistant" && e.toolCalls) {
      for (const c of e.toolCalls) calls.set(c.id, { name: c.name, args: c.arguments });
    }
    slots.push({ msg: e });
  }
  applyRules(slots, rules, calls);
  return slots.map(renderSlot);
}

/** Einweben erst hier: Stufe 2 (`applyStage2`) sieht darueber nur den reinen Nutzertext, und
 *  Nachrichten ohne Kontext gehen als Referenz durch (Aufrufer duerfen sie nie beschreiben). */
function renderSlot(s: Slot): ChatMessage {
  const m = s.msg;
  if (m.role !== "user" || m.context === undefined) return m;
  const head = s.contextStubbed === true ? formatContextStub(m.context) : m.context.text;
  const out: ChatMessage = { ...m, content: `${head}\n\n${m.content}` };
  if (s.contextStubbed === true) out.contextStubbed = true;
  return out;
}
