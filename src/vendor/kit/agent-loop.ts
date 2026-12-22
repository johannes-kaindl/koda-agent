// vendored from code-kit@0.131.0, src/ts/pure/agent-loop.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** The tool loop of a chat agent: model → tools → model … until a final answer, an error or the round limit, with compaction
 *  (`agent-compaction`) before every model call, a forced compaction after an overflow, an image-to-text fallback after an HTTP
 *  error and a text fallback for models without native tool calling. Origin: `core/agent/{loop,text-fallback}.ts` of the
 *  koda-agent app (Welle 48, stage 5, E24).
 *
 *  The caller keeps the history: `runAgent` returns the NEW entries (messages and compaction marks) and never writes into the
 *  given ones.
 *
 *  Limits, kept as in the app (Welle 49): with `textFallback` a tool call that the model only QUOTES in its text is run like a
 *  meant one, and the error text of a tool goes to the model unfiltered. The tools are the boundary: what must not happen
 *  without the user, a tool confirms itself. Model and tools are ports. All wording is a parameter (English defaults). Pure: no I/O of its own. */
import { isAgentMessage, type AgentContext, type AgentLogEntry, type AgentMessage, type AgentToolCall, type CompactionRecord } from "./agent-messages";
import { AGENT_IMAGE_CHARS, PACK_RATIO, estimateMessageTokens, makeStage2Record, planStage1, projectForModel, splitTurns, summarizeTurns, type CompactionTexts, type ProjectionOptions, type ToolResultRule } from "./agent-compaction";
import { firstJsonObject } from "./llm-json";
import { isTruncated } from "./sampling-profiles";
import { visibleLine } from "./visible-line";

export type ToolOutcome = { ok: true; content: string; images?: { path: string }[] } | { ok: false; error: string };

export interface ToolRunner {
  run(name: string, args: unknown): Promise<ToolOutcome>;
}

export type AgentLlmResult =
  | { ok: true; content: string; toolCalls: AgentToolCall[]; finishReason?: string; reasoning?: string }
  | { ok: false; kind: "aborted" | "http" | "network" | "timeout" | "overflow" | "truncated"; detail: string; partial: string };

export interface AgentLlm<C extends AgentContext = AgentContext> {
  complete(
    messages: AgentMessage<C>[],
    onToken: (t: string) => void,
    onReasoning: (t: string) => void,
    signal: AbortSignal,
    /** Fires as soon as the head of a tool call is there (name known, arguments still buffered). */
    onToolCallHead?: (name: string) => void,
    /** Discard the answer text shown so far (it was thinking); it follows through `onReasoning`. */
    onContentReset?: () => void,
  ): Promise<AgentLlmResult>;
}

export type AgentEvent =
  | { kind: "tool-start"; call: AgentToolCall }
  | { kind: "tool-end"; call: AgentToolCall; outcome: ToolOutcome }
  | { kind: "tool-call-head"; name: string }
  /** `truncated`: `finish_reason: "length"` with usable text; a hint, not an error. */
  | { kind: "final"; text: string; truncated: boolean }
  | { kind: "error"; message: string; partial: string; errorKind: "aborted" | "http" | "network" | "timeout" | "overflow" | "truncated" }
  | { kind: "round-limit" }
  | { kind: "compaction"; record: CompactionRecord }
  /** Before the stage-2 model call, which can take minutes on a local model. */
  | { kind: "summarizing" }
  /** A vision call failed with an HTTP error; the images were replaced by their text and the round is repeated. */
  | { kind: "vision-fallback"; paths: string[] };

export interface AgentCompaction<C extends AgentContext = AgentContext> {
  /** Threshold in tokens; above it the history is compacted. */
  budgetTokens: number;
  /** K: tool results that stay verbatim. */
  keepToolResults: number;
  /** Characters that go with the messages (tool definitions). */
  overheadChars: number;
  /** Stage 2: a model call without tools, null on error or empty answer. Null switches stage 2 off. */
  summarize: ((msgs: AgentMessage<C>[]) => Promise<string | null>) | null;
  summaryMaxChars: number;
  /** ISO time stamp for the records. */
  now: () => string;
}

/** Texts the loop writes into tool results and messages (the model reads them). */
export interface AgentTexts {
  noArguments: (name: string) => string;
  /** `preview` is one visible line of the argument string. */
  invalidArguments: (preview: string) => string;
  toolFailed: string;
  ocrFailed: string;
  imageUnreadable: (path: string, error: string) => string;
  /** Result of a tool call that was not run because the run was aborted. */
  notRun: string;
}

export const AGENT_TEXTS_EN: AgentTexts = {
  noArguments: (name) => `${name} was called without arguments — repeat the call with all required fields`,
  invalidArguments: (preview) => `invalid tool arguments (no JSON): ${preview}`,
  toolFailed: "tool execution failed",
  ocrFailed: "text recognition failed",
  imageUnreadable: (path, error) => `Image ${path} could not be seen and not be read by text recognition: ${error}`,
  notRun: "aborted before this call ran",
};

export interface AgentDeps<C extends AgentContext = AgentContext> {
  llm: AgentLlm<C>;
  tools: ToolRunner;
  maxRounds: number;
  /** The answer a run at the round limit ends with. Default: an English sentence. */
  roundLimitText?: string;
  /** true: a `{"tool": …, "arguments": …}` object in the answer text counts as a tool call.
   *  Warning: a tool call that the answer only quotes (from a note, a web page, an example) is run as well. The only protection
   *  is a confirmation inside the `ToolRunner`; do not switch this on without one for tools that write or send. */
  textFallback: boolean;
  /** Missing: no compaction. */
  compaction?: AgentCompaction<C>;
  /** Reads an image by text recognition when the server rejects it. Missing: the HTTP error stays an error. */
  ocrFallback?: (path: string) => Promise<ToolOutcome>;
  /** A function, so that a switch turned during a run takes effect from the next round on. */
  projectionRules?: () => readonly ToolResultRule[];
  /** Set: appended to the second of two identical failures of the same call in a row. */
  repeatHint?: string;
  texts?: Partial<AgentTexts>;
  compactionTexts?: Partial<CompactionTexts<C>>;
  imageChars?: number;
  argumentKeys?: readonly string[];
}

/** For models without native tool calling: finds a `{"tool": …, "arguments": …}` object in the answer text. */
export function parseTextToolCall(content: string): { name: string; arguments: string } | null {
  const obj = firstJsonObject(content, { fence: "first" });
  if (obj === null) return null;
  if (typeof obj.tool !== "string" || obj.tool.length === 0) return null;
  return { name: obj.tool, arguments: obj.arguments !== undefined ? JSON.stringify(obj.arguments) : "{}" };
}

/** Runs the loop. `reasoning` of the returned messages is turned into the display field `thinking`: it must not reach the
 *  stored session as reasoning. */
export async function runAgent<C extends AgentContext = AgentContext>(
  deps: AgentDeps<C>,
  history: readonly AgentLogEntry<C>[],
  onToken: (t: string) => void,
  onReasoning: (t: string) => void,
  onEvent: (e: AgentEvent) => void,
  signal: AbortSignal,
  onContentReset?: () => void,
): Promise<(AgentMessage<C> | CompactionRecord)[]> {
  const appended = await runLoop(deps, history, onToken, onReasoning, onEvent, signal, onContentReset);
  return appended.map((e) => {
    if (isAgentMessage<C>(e) && e.reasoning !== undefined) {
      const { reasoning, ...rest } = e;
      return reasoning !== "" ? { ...rest, thinking: reasoning } : rest;
    }
    return e;
  });
}

async function runLoop<C extends AgentContext>(
  deps: AgentDeps<C>,
  history: readonly AgentLogEntry<C>[],
  onToken: (t: string) => void,
  onReasoning: (t: string) => void,
  onEvent: (e: AgentEvent) => void,
  signal: AbortSignal,
  onContentReset?: () => void,
): Promise<(AgentMessage<C> | CompactionRecord)[]> {
  const appended: (AgentMessage<C> | CompactionRecord)[] = [];
  // Healed messages of the given history count for the projection of this run only.
  const healed = new Map<number, AgentLogEntry<C>>();
  const entries = (): AgentLogEntry<C>[] => [...history.map((e, i) => healed.get(i) ?? e), ...appended];
  const c = deps.compaction;
  const texts = { ...AGENT_TEXTS_EN, ...deps.texts };
  const imageChars = deps.imageChars ?? AGENT_IMAGE_CHARS;

  const project = (): AgentMessage<C>[] => {
    const opts: ProjectionOptions<C> = { rules: deps.projectionRules?.() ?? [], imageChars };
    if (deps.compactionTexts !== undefined) opts.texts = deps.compactionTexts;
    if (deps.argumentKeys !== undefined) opts.argumentKeys = deps.argumentKeys;
    return projectForModel(entries(), opts);
  };

  const overBudget = (msgs: AgentMessage<C>[]): boolean =>
    c !== undefined && estimateMessageTokens(msgs, c.overheadChars, imageChars) > c.budgetTokens;

  /** Compacts if needed (or forced). True when at least one record was made. */
  const compact = async (forced: boolean): Promise<boolean> => {
    if (c === undefined) return false;
    let did = false;
    let msgs = project();
    if (forced || overBudget(msgs)) {
      const r1 = planStage1(msgs, forced ? 0 : c.keepToolResults, c.now(), forced, imageChars);
      if (r1 !== null) {
        appended.push(r1);
        onEvent({ kind: "compaction", record: r1 });
        did = true;
        msgs = project();
      }
    }
    if ((forced || overBudget(msgs)) && c.summarize !== null) {
      const { completed } = splitTurns(msgs);
      // No progress possible when the completed region is only the result of the last stage 2: one more call costs minutes.
      const onlySummary = completed.length === 1 && completed[0]?.[0]?.merged === true;
      if (completed.length > 0 && !onlySummary) {
        onEvent({ kind: "summarizing" });
        // `summarize` is a foreign port: a throwing one must not break the run.
        const summary = await summarizeTurns(completed, {
          maxChars: c.summaryMaxChars,
          packChars: Math.floor(c.budgetTokens * 4 * PACK_RATIO),
          summarize: c.summarize,
          ...(deps.compactionTexts === undefined ? {} : { texts: deps.compactionTexts }),
        }).catch(() => null);
        if (summary !== null) {
          const r2 = makeStage2Record(completed, summary, c.keepToolResults, c.now(), forced);
          appended.push(r2);
          onEvent({ kind: "compaction", record: r2 });
          did = true;
        }
      }
    }
    return did;
  };

  /** Replaces the images of all messages by their text. True when there was something to replace. */
  const degradeImages = async (): Promise<boolean> => {
    const ocr = deps.ocrFallback;
    if (ocr === undefined) return false;
    const paths: string[] = [];
    const heal = async (e: AgentLogEntry<C>): Promise<AgentMessage<C> | null> => {
      if (!isAgentMessage<C>(e) || e.images === undefined || e.images.length === 0) return null;
      const parts: string[] = [];
      for (const img of e.images) {
        paths.push(img.path);
        const r = await ocr(img.path).catch((err: unknown) => ({ ok: false as const, error: err instanceof Error ? err.message : texts.ocrFailed }));
        parts.push(r.ok ? r.content : texts.imageUnreadable(img.path, r.error));
      }
      const { images: _images, ...rest } = e;
      return { ...rest, content: [e.content, ...parts].join("\n\n") };
    };
    for (const [i, e] of history.entries()) {
      const h = await heal(healed.get(i) ?? e);
      if (h !== null) healed.set(i, h);
    }
    for (const [i, e] of appended.entries()) {
      const h = await heal(e);
      if (h !== null) appended[i] = h;
    }
    if (paths.length === 0) return false;
    onEvent({ kind: "vision-fallback", paths });
    return true;
  };

  // The last failed call (name, arguments, error); a successful call resets it.
  let lastFailure: string | null = null;
  let round = 0;
  let overflowRetried = false;
  let visionRetried = false;
  while (round < deps.maxRounds) {
    await compact(false);
    // A throwing port ends like a network failure: tools of earlier rounds have run, their entries must reach the caller.
    const r: AgentLlmResult = await deps.llm.complete(
      project(), onToken, onReasoning, signal,
      (name) => onEvent({ kind: "tool-call-head", name }),
      onContentReset,
    ).catch((e: unknown) => ({
      ok: false as const, kind: signal.aborted ? "aborted" as const : "network" as const,
      detail: e instanceof Error ? e.message : String(e), partial: "",
    }));

    if (!r.ok) {
      // On the FIRST overflow compact by force (K = 0, then stage 2) and repeat the round; it does not count. Only while no
      // token reached the user, else the half answer would show twice.
      if (r.kind === "overflow" && r.partial === "" && !overflowRetried) {
        overflowRetried = true;
        if (await compact(true)) continue;
      }
      // An HTTP error while an image is in the history: the server takes no images. Decided by the transport error only.
      if (r.kind === "http" && r.partial === "" && !visionRetried) {
        visionRetried = true;
        if (await degradeImages()) continue;
      }
      if (r.partial !== "") appended.push({ role: "assistant", content: r.partial });
      onEvent({ kind: "error", message: r.detail, partial: r.partial, errorKind: r.kind });
      return appended;
    }

    // A native call is complete only with finish_reason "tool_calls" (with "length" the arguments are missing). The text
    // fallback below never has that reason and is exempt on purpose.
    if (r.toolCalls.length > 0 && r.finishReason !== undefined && r.finishReason !== "tool_calls") {
      if (r.content !== "") appended.push({ role: "assistant", content: r.content });
      onEvent({ kind: "error", message: "", partial: r.content, errorKind: "truncated" });
      return appended;
    }

    let calls: AgentToolCall[] = r.toolCalls;
    if (calls.length === 0 && deps.textFallback) {
      const textual = parseTextToolCall(r.content);
      if (textual !== null) calls = [{ id: `text_${round}`, name: textual.name, arguments: textual.arguments }];
    }

    const thought = r.reasoning !== undefined && r.reasoning !== "" ? { reasoning: r.reasoning } : {};
    if (calls.length === 0) {
      appended.push({ role: "assistant", content: r.content, ...thought });
      onEvent({ kind: "final", text: r.content, truncated: isTruncated(r.finishReason) });
      return appended;
    }

    appended.push({ role: "assistant", content: r.content, toolCalls: calls, ...thought });
    for (const [n, call] of calls.entries()) {
      if (signal.aborted) {
        // Every call needs a result: strict servers reject a history with an unanswered tool call for ever.
        for (const open of calls.slice(n)) appended.push({ role: "tool", toolCallId: open.id, content: `ERROR: ${texts.notRun}` });
        onEvent({ kind: "error", message: "", partial: "", errorKind: "aborted" });
        return appended;
      }
      onEvent({ kind: "tool-start", call });
      const outcome = await runTool(deps.tools, call, texts);
      onEvent({ kind: "tool-end", call, outcome });
      let failure = outcome.ok ? "" : `ERROR: ${outcome.error}`;
      if (deps.repeatHint !== undefined) {
        const key = outcome.ok ? null : `${call.name}\u0000${call.arguments}\u0000${outcome.error}`;
        if (key !== null && key === lastFailure) failure = `${failure}\n${deps.repeatHint}`;
        lastFailure = key;
      }
      appended.push({
        role: "tool",
        toolCallId: call.id,
        content: outcome.ok ? outcome.content : failure,
        ...(outcome.ok && outcome.images !== undefined && outcome.images.length > 0 ? { images: outcome.images } : {}),
      });
    }
    round++;
  }

  // Without this sentence the run would end with the last tool result: an empty answer.
  appended.push({ role: "assistant", content: deps.roundLimitText ?? `Stopped after ${deps.maxRounds} tool rounds — ask me to continue if you want more.` });
  onEvent({ kind: "round-limit" });
  return appended;
}

async function runTool(tools: ToolRunner, call: AgentToolCall, texts: AgentTexts): Promise<ToolOutcome> {
  let args: unknown;
  // An empty argument string means the call was cut off, not "no arguments needed": passed on as {} the tool would report
  // the first required field and the model would correct the wrong end.
  if (call.arguments.trim() === "") return { ok: false, error: texts.noArguments(call.name) };
  try {
    args = JSON.parse(call.arguments);
  } catch {
    return { ok: false, error: texts.invalidArguments(visibleLine(call.arguments, 120, { ellipsis: true })) };
  }
  try {
    return await tools.run(call.name, args);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : texts.toolFailed };
  }
}
