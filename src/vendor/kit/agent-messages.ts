// vendored from code-kit@0.129.2, src/ts/pure/agent-messages.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** The history of a tool-using chat agent: messages with tool calls, the compaction mark, and the way from the history to the
 *  OpenAI wire format. Origin: `core/agent/types.ts` of the koda-agent app (Welle 48, stage 5, E24). The shape is the persisted
 *  one, so a stored session keeps working.
 *
 *  `chat-history` is the other model (a chat window without tools, rounds of question and answer); it stays separate because this
 *  one carries tool calls, images by path, attached context and compaction marks.
 *
 *  Pure: no I/O. */

/** Context attached to a user message. `text` is the block as it was sent; the caller adds its own fields. */
export interface AgentContext { text: string }

export interface AgentToolCall { id: string; name: string; arguments: string }

export interface AgentMessage<C extends AgentContext = AgentContext> {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  toolCalls?: AgentToolCall[];
  toolCallId?: string;
  /** Only in the projection: this tool result is a stub. Never persisted. */
  stubbed?: true;
  /** Only in the projection: earlier user messages joined into one (stage 2). Never persisted. */
  merged?: true;
  /** Working context that went with this user message. Persisted; `content` stays the plain user text, the two are joined only in
   *  the projection. */
  context?: C;
  /** Only in the projection: the context block of this message is a stub (stage 1). */
  contextStubbed?: true;
  /** Only while `runAgent` runs (never persisted, the loop removes it before returning): the thinking with which this round chose
   *  its tool calls. Some endpoints break a multi-round tool run after the second round when it is not sent back. */
  reasoning?: string;
  /** The thinking of this answer, for display only. Persisted with the session; never sent, never counted, never compacted. */
  thinking?: string;
  /** Images of a tool result, stored as paths only (never base64 in the session). `toAgentWireMessages` turns them into
   *  `image_url` parts at the transport edge. */
  images?: { path: string }[];
}

/** Compaction mark in the history. It references nothing: its POSITION is the reference ("everything before me is compacted
 *  by this rule"), so it survives lost JSONL lines and needs no message ids. */
export interface CompactionRecord {
  kind: "compaction";
  stage: 1 | 2;
  /** ISO time stamp, for display and logs only. */
  at: string;
  /** Forced after an overflow. */
  forced?: true;
  /** Stage 1: the K youngest tool results before the mark stay verbatim. */
  keepToolResults: number;
  /** Stage 2: summary text. No text, no record. */
  summary?: string;
  /** Stage 2: how many completed turns were summarized. */
  turns?: number;
  /** What was shortened, for the mark in the chat. `contexts` is missing in old marks. */
  stats: { stubbed: number; bytes: number; contexts?: number };
}

/** Any other record the caller keeps in the same log (error marks, session state). The library skips it: everything with a
 *  `kind` is not a message. */
export interface AgentRecord { kind: string }

export type AgentLogEntry<C extends AgentContext = AgentContext> = AgentMessage<C> | CompactionRecord | AgentRecord;

export function isCompactionRecord(e: object): e is CompactionRecord {
  return (e as { kind?: unknown }).kind === "compaction";
}
export function isAgentMessage<C extends AgentContext>(e: AgentLogEntry<C>): e is AgentMessage<C> {
  return (e as { kind?: unknown }).kind === undefined;
}

/** A tool call whose arguments are not a JSON object goes out as `{}`. Models sometimes return an empty or half argument string;
 *  LM Studio answers such a message in the HISTORY with HTTP 500, and every later request of the session fails with it. Repaired
 *  at the transport edge only, so the stored session heals with the next send. */
function wireArguments(raw: string): string {
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? raw : "{}";
  } catch {
    return "{}";
  }
}

/** A tool result with an image goes out as `[text, image_url…]`. Without a resolved URL (file gone, too large) it stays text. */
function toolContent(m: AgentMessage, imageUrls: ReadonlyMap<string, string> | undefined): unknown {
  const urls = (m.images ?? []).map((i) => imageUrls?.get(i.path)).filter((u): u is string => u !== undefined);
  if (urls.length === 0) return m.content;
  return [{ type: "text", text: m.content }, ...urls.map((url) => ({ type: "image_url", image_url: { url } }))];
}

/** Messages → OpenAI wire format. `imageUrls` maps an image path to a data URL. */
export function toAgentWireMessages(msgs: readonly AgentMessage[], imageUrls?: ReadonlyMap<string, string>): unknown[] {
  return msgs.map((m) => {
    if (m.role === "assistant" && m.toolCalls && m.toolCalls.length > 0) {
      return {
        role: "assistant",
        content: m.content,
        // Both field names: the consumer decides which one it reads, a client cannot know (opencode reads `reasoning`,
        // Open WebUI/gpt-oss ignores `reasoning_content`).
        ...(m.reasoning !== undefined && m.reasoning !== "" ? { reasoning: m.reasoning, reasoning_content: m.reasoning } : {}),
        tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: wireArguments(c.arguments) } })),
      };
    }
    if (m.role === "tool") return { role: "tool", content: toolContent(m, imageUrls), tool_call_id: m.toolCallId ?? "" };
    return { role: m.role, content: m.content };
  });
}
