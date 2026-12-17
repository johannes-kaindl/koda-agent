// vendored from code-kit@0.129.2, src/ts/pure/agent-compaction.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Two-stage compaction of an agent history (`agent-messages`). Origin: `core/agent/compaction/*` of the koda-agent app
 *  (Welle 48, stage 5, E24).
 *
 *  The history stays what it is (the user sees all of it, the log is append-only). What goes to the model is a PROJECTION: a fold
 *  from the left over the compaction marks. Without a mark the projection equals the history. Unchanged messages come back by
 *  reference: callers must not write into them.
 *
 *  Stage 1 (free, deterministic) replaces tool results and context blocks beyond the K youngest by stubs. Stage 2 (one or more
 *  model calls) summarizes completed turns. Removing the stage-2 region cannot orphan a tool result because a user message never
 *  appears in the middle of a turn — the caller must refuse input while a run is going on.
 *
 *  All wording is a parameter (`CompactionTexts`, English defaults). Pure: no I/O, the model call is injected. */
import { isCompactionRecord, toAgentWireMessages, type AgentContext, type AgentLogEntry, type AgentMessage, type AgentToolCall, type CompactionRecord, isAgentMessage } from "./agent-messages";
import { formatBytes } from "./format-bytes";
import { estimateTokens } from "./model-context";

/** Below this length a stub saves nothing; error results (`ERROR: …`) stay. */
export const STUB_MIN_CHARS = 160;
/** Default surcharge per image in the estimate and in the stub statistics (the wire form without a URL counts it as 0). */
export const AGENT_IMAGE_CHARS = 4000;
/** Default argument names that make a stub say WHICH call it was, first hit wins. */
export const STUB_ARGUMENT_KEYS: readonly string[] = ["path", "query", "folder"];
/** Share of the budget one summary call fills at most. */
export const PACK_RATIO = 0.6;

export interface CompactionTexts<C extends AgentContext = AgentContext> {
  /** Header of the joined earlier user messages (stage 2). */
  mergedHeader: string;
  /** Stub of a tool result: what is gone and how to get it back. `argument` is null when no key of the argument list fits. */
  toolStub: (name: string, argument: string | null, chars: number) => string;
  /** Stub of a context block. */
  contextStub: (context: C, chars: number) => string;
  /** A tool result and a tool call as prose for the summary call. */
  summaryToolResult: (content: string) => string;
  summaryToolCall: (name: string, args: string) => string;
  /** Stands for a turn without an answer, so that user and assistant keep alternating. */
  noAnswer: string;
  /** System prompt of the summary call; `carry` is the summary so far. */
  summaryPrompt: (maxChars: number, carry: string | null) => string;
  /** Last user message of the summary call. */
  summaryRequest: string;
}

/** The default summary prompt, with the name of the agent and the language of the summary (`"German"`) if given. */
export function buildSummaryPrompt(opts: { maxChars: number; carry: string | null; agentName?: string; language?: string }): string {
  const parts = [
    `${opts.agentName === undefined ? "" : `You are ${opts.agentName}. `}Below is your own earlier work in this conversation: the user's requests and what you did (tool calls, tool results, your answers).`,
    "Summarize YOUR work so the conversation can continue without the original messages.",
    "Keep: results you obtained, decisions you made, promises you gave the user, open points, and the paths of every note you read or wrote.",
    "Leave out: raw note contents and tool output — they can be fetched again.",
    `Write the summary ${opts.language === undefined ? "in the language of the user's requests" : `in ${opts.language}`}. At most ${opts.maxChars} characters. Plain prose or short bullets, no headings.`,
  ];
  if (opts.carry !== null) parts.push(`Summary so far (fold it in, do not repeat it verbatim):\n${opts.carry}`);
  return parts.join("\n\n");
}

export const COMPACTION_TEXTS_EN: CompactionTexts = {
  mergedHeader: "Earlier requests (verbatim):",
  toolStub: (name, argument, chars) => `[${argument === null ? name : `${name} "${argument}"`} — ${formatBytes(chars)}, compacted; call again if needed]`,
  contextStub: (_context, chars) => `[attached context — ${formatBytes(chars)}, compacted; read it again if needed]`,
  summaryToolResult: (content) => `[Result: ${content}]`,
  summaryToolCall: (name, args) => `[Tool call: ${name} ${args}]`,
  noAnswer: "(no answer)",
  summaryPrompt: (maxChars, carry) => buildSummaryPrompt({ maxChars, carry }),
  summaryRequest: "Write the summary now.",
};

/** A rule about the CURRENT state instead of a mark with a position: sees a tool result with its call and returns the
 *  replacement text, or null ("not mine"). */
export type ToolResultRule = (call: { name: string; args: string }, content: string) => string | null;

export interface ProjectionOptions<C extends AgentContext = AgentContext> {
  rules?: readonly ToolResultRule[];
  texts?: Partial<CompactionTexts<C>>;
  imageChars?: number;
  argumentKeys?: readonly string[];
}

/** Rough token count of the wire form (4 characters per token), plus tool definitions (`overheadChars`) and images. */
export function estimateMessageTokens(msgs: readonly AgentMessage[], overheadChars = 0, imageChars = AGENT_IMAGE_CHARS): number {
  const images = msgs.reduce((n, m) => n + (m.images?.length ?? 0), 0);
  return estimateTokens(JSON.stringify(toAgentWireMessages(msgs)).length + overheadChars + images * imageChars, "optimistic");
}

export function shouldStub(m: AgentMessage): boolean {
  // An image is the main part of its result, the text next to it only a marker: without this line it would stay for ever.
  if (m.role === "tool") return m.stubbed !== true && (m.content.length > STUB_MIN_CHARS || (m.images?.length ?? 0) > 0);
  if (m.role === "user" && m.context !== undefined) return m.contextStubbed !== true && m.context.text.length > STUB_MIN_CHARS;
  return false;
}

/** Characters a stub saves on this message. */
export function stubbableChars(m: AgentMessage, imageChars = AGENT_IMAGE_CHARS): number {
  if (m.role === "tool") return m.content.length + (m.images?.length ?? 0) * imageChars;
  return m.context?.text.length ?? 0;
}

/** Indexes a stage-1 mark with this K would stub — ONE rule for the mark (`planStage1`) and the projection. K counts the
 *  youngest candidates by position, tool results and context blocks in one row (short and already stubbed ones too). */
export function stage1Targets(msgs: readonly AgentMessage[], keep: number): number[] {
  const targets: number[] = [];
  let seen = 0;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m === undefined) continue;
    const candidate = m.role === "tool" || (m.role === "user" && m.context !== undefined);
    if (!candidate) continue;
    seen++;
    if (seen <= keep) continue;
    if (!shouldStub(m)) continue;
    targets.push(i);
  }
  return targets;
}

interface Slot<C extends AgentContext> {
  msg: AgentMessage<C>;
  /** The call this tool result answers, resolved where it stands: ids repeat across runs. */
  call?: AgentToolCall;
  /** Only for merged messages: the verbatim user requests. */
  parts?: string[];
  contextStubbed?: true;
}

function coreArgument(args: string, keys: readonly string[]): string | null {
  try {
    const parsed: unknown = JSON.parse(args);
    if (typeof parsed !== "object" || parsed === null) return null;
    const rec = parsed as Record<string, unknown>;
    for (const key of keys) {
      const v = rec[key];
      if (typeof v === "string" && v !== "") return v;
    }
  } catch {
    // no JSON: stub without argument
  }
  return null;
}

function applyStage1<C extends AgentContext>(slots: Slot<C>[], rec: CompactionRecord, texts: CompactionTexts<C>, keys: readonly string[]): void {
  // The count sees the slot flag, so a block that is stubbed already does not count again.
  const view = slots.map((s): AgentMessage<C> => (s.contextStubbed === true ? { ...s.msg, contextStubbed: true } : s.msg));
  for (const i of stage1Targets(view, rec.keepToolResults)) {
    const slot = slots[i];
    if (slot === undefined) continue;
    const m = slot.msg;
    if (m.role === "user") { slots[i] = { ...slot, contextStubbed: true }; continue; }
    slots[i] = {
      ...slot,
      msg: {
        role: "tool",
        toolCallId: m.toolCallId,
        content: texts.toolStub(slot.call?.name ?? "tool", coreArgument(slot.call?.arguments ?? "", keys), m.content.length),
        stubbed: true,
      },
    };
  }
}

function applyStage2<C extends AgentContext>(slots: Slot<C>[], rec: CompactionRecord, header: string): Slot<C>[] {
  if (rec.summary === undefined || rec.summary === "") return slots;
  const start = slots.findIndex((s) => s.msg.role !== "system");
  if (start === -1) return slots;
  let lastUser = -1;
  for (let i = slots.length - 1; i >= start; i--) {
    if (slots[i]?.msg.role === "user") { lastUser = i; break; }
  }
  // Region = [start, lastUser): completed turns.
  if (lastUser <= start) return slots;
  const parts: string[] = [];
  for (const s of slots.slice(start, lastUser)) {
    if (s.msg.role !== "user") continue;
    if (s.parts) for (const p of s.parts) parts.push(p); // flat, never nested
    else parts.push(s.msg.content);
  }
  // One `user` message instead of several: some chat templates reject two user roles in a row.
  const body = parts.map((p, i) => `${i + 1}. ${p}`).join("\n");
  const merged: Slot<C> = { msg: { role: "user", content: `${header}\n${body}`, merged: true }, parts };
  const summary: Slot<C> = { msg: { role: "assistant", content: rec.summary } };
  return [...slots.slice(0, start), merged, summary, ...slots.slice(lastUser)];
}

/** Rules run after the fold on every result that is neither a stub nor an error; the first hit wins. The replacement is a stub
 *  itself, so stage 1 leaves it alone. */
function applyRules<C extends AgentContext>(slots: Slot<C>[], rules: readonly ToolResultRule[]): void {
  for (const [i, slot] of slots.entries()) {
    const m = slot.msg;
    if (m.role !== "tool" || m.stubbed === true || m.content.startsWith("ERROR:") || slot.call === undefined) continue;
    for (const rule of rules) {
      const out = rule({ name: slot.call.name, args: slot.call.arguments }, m.content);
      if (out === null) continue;
      slots[i] = { ...slot, msg: { role: "tool", toolCallId: m.toolCallId, content: out, stubbed: true } };
      break;
    }
  }
}

export function projectForModel<C extends AgentContext = AgentContext>(
  entries: readonly AgentLogEntry<C>[],
  opts: ProjectionOptions<C> = {},
): AgentMessage<C>[] {
  const texts = { ...(COMPACTION_TEXTS_EN as CompactionTexts<C>), ...opts.texts };
  const keys = opts.argumentKeys ?? STUB_ARGUMENT_KEYS;
  let slots: Slot<C>[] = [];
  const calls = new Map<string, AgentToolCall>();
  for (const e of entries) {
    if (isCompactionRecord(e)) {
      if (e.stage === 1) applyStage1(slots, e, texts, keys);
      else slots = applyStage2(slots, e, texts.mergedHeader);
      continue;
    }
    if (!isAgentMessage(e)) continue;
    if (e.role === "assistant" && e.toolCalls) for (const c of e.toolCalls) calls.set(c.id, c);
    const call = e.role === "tool" ? calls.get(e.toolCallId ?? "") : undefined;
    slots.push(call === undefined ? { msg: e } : { msg: e, call });
  }
  applyRules(slots, opts.rules ?? []);
  // Context is woven in only here: stage 2 sees the plain user text, messages without context pass by reference.
  return slots.map((s) => {
    const m = s.msg;
    if (m.role !== "user" || m.context === undefined) return m;
    const head = s.contextStubbed === true ? texts.contextStub(m.context, m.context.text.length) : m.context.text;
    const out: AgentMessage<C> = { ...m, content: `${head}\n\n${m.content}` };
    if (s.contextStubbed === true) out.contextStubbed = true;
    return out;
  });
}

const EMPTY: AgentMessage = { role: "system", content: "" };

/** Stage 1: a record only when it shortens something, else null (go on with stage 2). */
export function planStage1(projected: readonly AgentMessage[], keep: number, at: string, forced = false, imageChars = AGENT_IMAGE_CHARS): CompactionRecord | null {
  const targets = stage1Targets(projected, keep);
  if (targets.length === 0) return null;
  const bytes = targets.reduce((sum, i) => sum + stubbableChars(projected[i] ?? EMPTY, imageChars), 0);
  const contexts = targets.filter((i) => projected[i]?.role === "user").length;
  const rec: CompactionRecord = { kind: "compaction", stage: 1, at, keepToolResults: keep, stats: { stubbed: targets.length - contexts, bytes } };
  if (contexts > 0) rec.stats.contexts = contexts;
  if (forced) rec.forced = true;
  return rec;
}

/** A turn runs from a user message to before the next one. The system prefix does not count, the last turn is the running one. */
export function splitTurns<C extends AgentContext>(projected: readonly AgentMessage<C>[]): { completed: AgentMessage<C>[][]; current: AgentMessage<C>[] } {
  const turns: AgentMessage<C>[][] = [];
  for (const m of projected) {
    if (m.role === "system" && turns.length === 0) continue;
    if (m.role === "user" || turns.length === 0) turns.push([m]);
    else turns[turns.length - 1]?.push(m);
  }
  const current = turns.pop() ?? [];
  return { completed: turns, current };
}

/** Flattens a turn to exactly `[user, assistant]`: tool calls and `tool` messages without tool definitions on the wire get
 *  HTTP 400 from a strict server, and a summary needs prose, not a protocol. */
export function flattenTurnForSummary<C extends AgentContext = AgentContext>(
  turn: readonly AgentMessage<C>[],
  texts: Pick<CompactionTexts, "summaryToolResult" | "summaryToolCall" | "noAnswer"> = COMPACTION_TEXTS_EN,
): [AgentMessage<C>, AgentMessage<C>] {
  const [first = EMPTY as AgentMessage<C>, ...rest] = turn;
  const text = rest.map((m) => {
    if (m.role === "tool") return texts.summaryToolResult(m.content);
    const lines: string[] = [];
    if (m.content !== "") lines.push(m.content);
    for (const c of m.toolCalls ?? []) lines.push(texts.summaryToolCall(c.name, c.arguments));
    return lines.join("\n");
  }).filter((s) => s !== "").join("\n");
  return [first, { role: "assistant", content: text !== "" ? text : texts.noAnswer }];
}

const turnChars = (t: readonly AgentMessage[]): number => t.reduce((n, m) => n + m.content.length, 0);

/** Rolling summary: the input must fit the window itself, so it goes out in packs of at most `packChars`. Null when a call
 *  gives nothing — no record is better than an empty one. */
export async function summarizeTurns<C extends AgentContext = AgentContext>(
  turns: readonly (readonly AgentMessage<C>[])[],
  opts: { maxChars: number; packChars: number; summarize: (msgs: AgentMessage<C>[]) => Promise<string | null>; texts?: Partial<CompactionTexts<C>> },
): Promise<string | null> {
  const texts = { ...(COMPACTION_TEXTS_EN as CompactionTexts<C>), ...opts.texts };
  let carry: string | null = null;
  let i = 0;
  while (i < turns.length) {
    const batch: (readonly AgentMessage<C>[])[] = [];
    let size: number = carry === null ? 0 : carry.length;
    // At least one turn per call, else an oversized turn would never get its turn.
    for (let turn = turns[i]; turn !== undefined && (batch.length === 0 || size + turnChars(turn) <= opts.packChars); turn = turns[++i]) {
      size += turnChars(turn);
      batch.push(turn);
    }
    const msgs: AgentMessage<C>[] = [
      { role: "system", content: texts.summaryPrompt(opts.maxChars, carry) },
      ...batch.flatMap((t) => flattenTurnForSummary<C>(t, texts)),
      { role: "user", content: texts.summaryRequest },
    ];
    const text = await opts.summarize(msgs);
    if (text === null || text.trim() === "") return null;
    carry = text.trim();
  }
  return carry;
}

export function makeStage2Record(turns: readonly (readonly AgentMessage[])[], summary: string, keep: number, at: string, forced = false): CompactionRecord {
  const bytes = turns.flat().filter((m) => m.role !== "user").reduce((n, m) => n + m.content.length, 0);
  const rec: CompactionRecord = { kind: "compaction", stage: 2, at, keepToolResults: keep, summary, turns: turns.length, stats: { stubbed: 0, bytes } };
  if (forced) rec.forced = true;
  return rec;
}
