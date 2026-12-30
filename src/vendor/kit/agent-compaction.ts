// vendored from code-kit@0.152.0, src/ts/pure/agent-compaction.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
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
 *  A second kind of mark is set by hand (`TurnEditRecord`): leave a whole turn out, stand own text in for its answer, or take
 *  that back. Like every mark it works on what stands before it; the history keeps the turn. A turn that a stage-2 mark has
 *  summarized is gone from the projection and can no longer be edited. A turn that is left out when a summary is made is NOT
 *  taken up: it stays editable, and restored it is sent after the summary, that is after turns that were younger than it.
 *  `listTurns` is what a UI shows.
 *
 *  All wording is a parameter (`CompactionTexts`, English defaults). Pure: no I/O, the model call is injected. */
import { isCompactionRecord, toAgentWireMessages, type AgentContext, type AgentLogEntry, type AgentMessage, type AgentToolCall, type CompactionRecord, isAgentMessage } from "./agent-messages";
import { fnv1a32Hex } from "./fnv1a";
import { formatBytes } from "./format-bytes";
import { estimateTokens } from "./model-context";
import { nonEmptyUntrimmed, tryParseJson } from "./read-value";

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
 *  replacement text, or null ("not mine"). A rule that throws counts as null. */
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

/** A hand-set mark about one turn (a user message and everything up to the next one). Stored in the history like a compaction
 *  mark; older readers skip it, as every record with a `kind`. The latest mark for a turn counts. */
export interface TurnEditRecord {
  kind: "turn-edit";
  /** ISO time stamp, for display and logs only. */
  at: string;
  /** Position of the turn's user message among all user messages of the history, from 0. */
  turn: number;
  /** `turnKey` of that message. It finds the turn again when lines before it were lost; without a unique match the mark is ignored. */
  key: string;
  action: "drop" | "replace" | "restore";
  /** `replace`: stands for everything that answered the question, tool calls and results included. Empty: the mark is ignored. */
  text?: string;
  /** `replace`: stands for the question. Missing: the question as typed. The attached context is left out either way. */
  question?: string;
}

export function turnKey(content: string): string {
  return `${content.length}-${fnv1a32Hex(content)}`;
}

export function isTurnEditRecord(e: object): e is TurnEditRecord {
  const r = e as Partial<Record<keyof TurnEditRecord, unknown>>;
  if (r.kind !== "turn-edit" || typeof r.turn !== "number" || typeof r.key !== "string") return false;
  if (r.question !== undefined && typeof r.question !== "string") return false;
  if (r.action === "replace") return typeof r.text === "string" && r.text.trim() !== "";
  return r.action === "drop" || r.action === "restore";
}

interface Slot<C extends AgentContext> {
  /** Number of the turn this message belongs to; missing before the first user message and in a summary. */
  turn?: number;
  msg: AgentMessage<C>;
  /** The call this tool result answers, resolved where it stands: ids repeat across runs. */
  call?: AgentToolCall;
  /** Only for merged messages: the verbatim user requests. */
  parts?: string[];
  contextStubbed?: true;
}

function coreArgument(args: string, keys: readonly string[]): string | null {
  const parsed = tryParseJson(args); // no JSON: stub without argument
  if (typeof parsed !== "object" || parsed === null) return null;
  const rec = parsed as Record<string, unknown>;
  for (const key of keys) {
    const v = nonEmptyUntrimmed(rec[key]);
    if (v !== undefined) return v;
  }
  return null;
}

type TurnEdits = Map<number, TurnEditRecord>;

const editOf = (slot: Slot<AgentContext>, edits: TurnEdits): TurnEditRecord | undefined =>
  slot.turn === undefined ? undefined : edits.get(slot.turn);

/** The turn is settled against ALL questions so far, summarized ones too: a mark for a summarized turn must not move on to a
 *  later question with the same words. A turn that is no longer in the slots is left alone. */
function applyTurnEdit<C extends AgentContext>(slots: readonly Slot<C>[], questions: readonly string[], rec: TurnEditRecord, edits: TurnEdits): void {
  const found = questions.flatMap((q, turn) => (turnKey(q) === rec.key ? [turn] : []));
  const turn = found.includes(rec.turn) ? rec.turn : found.length === 1 ? found[0] : undefined;
  if (turn === undefined || !slots.some((s) => s.turn === turn && s.msg.role === "user")) return;
  if (rec.action === "restore") edits.delete(turn);
  else edits.set(turn, rec);
}

function applyStage1<C extends AgentContext>(slots: Slot<C>[], rec: CompactionRecord, texts: CompactionTexts<C>, keys: readonly string[], edits: TurnEdits): void {
  // The count sees the slot flag, so a block that is stubbed already does not count again.
  // An edited turn holds no candidate: the mark was planned on a projection without its results and context.
  const view = slots.map((s): AgentMessage<C> => {
    if (editOf(s, edits) !== undefined) return EMPTY as AgentMessage<C>;
    return s.contextStubbed === true ? { ...s.msg, contextStubbed: true } : s.msg;
  });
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

function applyStage2<C extends AgentContext>(slots: Slot<C>[], rec: CompactionRecord, header: string, edits: TurnEdits): Slot<C>[] {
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
    const edit = editOf(s, edits);
    if (s.parts) for (const p of s.parts) parts.push(p); // flat, never nested
    else if (edit?.action !== "drop") parts.push(edit?.question || s.msg.content);
  }
  // One `user` message instead of several: some chat templates reject two user roles in a row.
  const body = parts.map((p, i) => `${i + 1}. ${p}`).join("\n");
  const merged: Slot<C> = { msg: { role: "user", content: `${header}\n${body}`, merged: true }, parts };
  const summary: Slot<C> = { msg: { role: "assistant", content: rec.summary } };
  // A dropped turn is not part of the summary, so it is not taken up: its slots stay (they send nothing) and `restore` finds them.
  const dropped = slots.slice(start, lastUser).filter((s) => editOf(s, edits)?.action === "drop");
  return [...slots.slice(0, start), merged, summary, ...dropped, ...slots.slice(lastUser)];
}

/** Rules run after the fold on every result that is neither a stub nor an error; the first hit wins. The replacement is a stub
 *  itself, so stage 1 leaves it alone. */
function applyRules<C extends AgentContext>(slots: Slot<C>[], rules: readonly ToolResultRule[]): void {
  for (const [i, slot] of slots.entries()) {
    const m = slot.msg;
    if (m.role !== "tool" || m.stubbed === true || m.content.startsWith("ERROR:") || slot.call === undefined) continue;
    for (const rule of rules) {
      let out: string | null;
      try {
        out = rule({ name: slot.call.name, args: slot.call.arguments }, m.content);
      } catch {
        continue; // a throwing rule is "not mine": it must not break the run
      }
      if (out === null) continue;
      slots[i] = { ...slot, msg: { role: "tool", toolCallId: m.toolCallId, content: out, stubbed: true } };
      break;
    }
  }
}

interface Folded<C extends AgentContext> {
  slots: Slot<C>[];
  edits: TurnEdits;
  /** Per turn, the user message as stored. */
  questions: string[];
  texts: CompactionTexts<C>;
}

function fold<C extends AgentContext>(entries: readonly AgentLogEntry<C>[], opts: ProjectionOptions<C>): Folded<C> {
  const texts = { ...(COMPACTION_TEXTS_EN as CompactionTexts<C>), ...opts.texts };
  const keys = opts.argumentKeys ?? STUB_ARGUMENT_KEYS;
  let slots: Slot<C>[] = [];
  const edits: TurnEdits = new Map();
  const questions: string[] = [];
  const calls = new Map<string, AgentToolCall>();
  for (const e of entries) {
    if (isCompactionRecord(e)) {
      if (e.stage === 1) applyStage1(slots, e, texts, keys, edits);
      else slots = applyStage2(slots, e, texts.mergedHeader, edits);
      continue;
    }
    if (isTurnEditRecord(e)) {
      applyTurnEdit(slots, questions, e, edits);
      continue;
    }
    if (!isAgentMessage(e)) continue;
    if (e.role === "assistant" && e.toolCalls) for (const c of e.toolCalls) calls.set(c.id, c);
    if (e.role === "user") questions.push(e.content);
    const slot: Slot<C> = { msg: e };
    const call = e.role === "tool" ? calls.get(e.toolCallId ?? "") : undefined;
    if (call !== undefined) slot.call = call;
    if (questions.length > 0 && e.role !== "system") slot.turn = questions.length - 1;
    slots.push(slot);
  }
  applyRules(slots, opts.rules ?? []);
  return { slots, edits, questions, texts };
}

/** What one slot sends: nothing, itself, or the two messages of a replaced turn. */
function render<C extends AgentContext>(s: Slot<C>, edits: TurnEdits, texts: CompactionTexts<C>): AgentMessage<C>[] {
  const m = s.msg;
  const edit = editOf(s, edits);
  if (edit !== undefined) {
    if (edit.action !== "replace" || m.role !== "user") return [];
    return [{ role: "user", content: edit.question || m.content }, { role: "assistant", content: edit.text ?? "" }];
  }
  // Context is woven in only here: stage 2 sees the plain user text, messages without context pass by reference.
  if (m.role !== "user" || m.context === undefined) return [m];
  const head = s.contextStubbed === true ? texts.contextStub(m.context, m.context.text.length) : m.context.text;
  const out: AgentMessage<C> = { ...m, content: `${head}\n\n${m.content}` };
  if (s.contextStubbed === true) out.contextStubbed = true;
  return [out];
}

export function projectForModel<C extends AgentContext = AgentContext>(
  entries: readonly AgentLogEntry<C>[],
  opts: ProjectionOptions<C> = {},
): AgentMessage<C>[] {
  const { slots, edits, texts } = fold(entries, opts);
  return slots.flatMap((s) => render(s, edits, texts));
}

/** One turn as a UI lists it. `turn` and `key` go into a `TurnEditRecord` for it. */
export interface TurnView {
  turn: number;
  key: string;
  question: string;
  /** Characters the turn sends now (context, answer, tool calls and results, images); 0 when dropped or summarized. */
  chars: number;
  /** The same without hand-set marks, to show what an edit saves; 0 when summarized. */
  originalChars: number;
  /** `summarized`: a stage-2 mark has taken it up, it cannot be edited. */
  state: "full" | "dropped" | "replaced" | "summarized";
}

export function listTurns<C extends AgentContext = AgentContext>(
  entries: readonly AgentLogEntry<C>[],
  opts: ProjectionOptions<C> = {},
): TurnView[] {
  const imageChars = opts.imageChars ?? AGENT_IMAGE_CHARS;
  const sizes = (f: Folded<C>): Map<number, number> => {
    const out = new Map<number, number>();
    for (const s of f.slots) {
      if (s.turn === undefined) continue;
      const chars = render(s, f.edits, f.texts).reduce(
        (n, m) => n + m.content.length + (m.images?.length ?? 0) * imageChars + (m.toolCalls ?? []).reduce((a, c) => a + c.arguments.length, 0),
        0,
      );
      out.set(s.turn, (out.get(s.turn) ?? 0) + chars);
    }
    return out;
  };
  const now = fold(entries, opts);
  const nowSizes = sizes(now);
  const originalSizes = sizes(fold(entries.filter((e) => !isTurnEditRecord(e)), opts));
  // Without the marks a summary would have taken up a turn that stayed only because it was left out: size it as it stands.
  const keptSizes = sizes({ ...now, edits: new Map() });
  return now.questions.map((question, turn): TurnView => {
    const action = now.edits.get(turn)?.action;
    const state = !nowSizes.has(turn) ? "summarized" : action === "drop" ? "dropped" : action === "replace" ? "replaced" : "full";
    return { turn, key: turnKey(question), question, chars: nowSizes.get(turn) ?? 0, originalChars: originalSizes.get(turn) ?? keptSizes.get(turn) ?? 0, state };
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
