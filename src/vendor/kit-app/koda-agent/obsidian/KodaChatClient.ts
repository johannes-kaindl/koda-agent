// vendored from obsidian-kit@0.175.0, src/apps/koda-agent/obsidian/KodaChatClient.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Kodas Chat-Aufruf: duenne Schicht ueber dem Kit-Client (`createChatClient`, obsidian-kit 0.43.0).
   Was hier bleibt, ist genau das, was nur Koda weiss: die festen `params` (Sampling-Werte gehoeren
   ins Plugin, nicht in den Kit-Client), der Denk-Schalter, die deutschen Fehlertexte und die
   Form `LlmResult`, an der Loop, Kompaktierung und Lab-Meldung haengen. Streaming, Tool-Call-
   Puffer, Idle-Frist, Abbruch und Fehlerkoerper-Lesen liegen im Kit — Kodas alter Client war die
   Vorlage dieser Extraktion (Welle 11: rueckgetauscht).
   Kein Obsidian-Import: der Transport wird injiziert (`chat-transport` liefert XHR). */
import { createChatClient, JIT_FIRST_CHUNK_TIMEOUT_MS, type ChatResult, type ChatWireMessage, type SseTransport } from "../../../kit-obsidian/chat-client";
import { resolveRequestParams, type FamilyId, type ModelProfile, type ThinkingLevel, type BackendId } from "../../../kit/sampling-profiles";
import { isAlwaysOnThinker, suppressParams } from "../../../kit/reasoning";
import type { EndpointTransport } from "../../../kit/endpoint-source";
import type { SseUsage } from "../../../kit/sse";
// Anzeige- und Request-Seite treffen dieselbe Entscheidung — deshalb EINE Definition,
// im uebernommenen Toggle-Modul (REGISTRY: „wer nur die Anzeige uebernimmt, hat die Haelfte").
import { effectiveSuppress } from "../core/chat/thinking-binding";
import { realClock, type ClockPort } from "../../../kit-obsidian/clock";
import { toWireMessages, type ChatMessage, type ToolCall } from "../core/agent/types";
import { toWireTools, type ToolDef } from "../core/tools/defs";
import { chatErrorText, type ChatFailureFacts } from "../../../kit-obsidian/chat-error-text";
import { resolveChatWindowStrings } from "../../../kit-obsidian/chat-window-strings";
import { getLang } from "../../../kit/i18n";

export type { SseTransport };

export interface ChatConfig {
  endpoint: string;
  apiKey: string;
  model: string;
  suppressThinking: boolean;
  /** Die gewaehlte Denkstufe (`low` bis `max`) bei angeschaltetem Denken; fehlt sie oder ist sie `null`, gilt der Modellstandard (HTTP sendet nichts, Claude `medium`). */
  thinkingLevel?: ThinkingLevel | null;
  /** Das Profil des Modells beim LLM Endpoint Manager: seine Werte gehen Kodas festen Werten und den Vorgaben der Familie vor. */
  profile?: ModelProfile;
  /** Verbindungsart des aufgelösten Endpunkts; fehlt sie, gilt HTTP (lokale Zeile). */
  transport?: EndpointTransport;
  /** Familie des Modells (Manager-Tabelle oder Namensrater). Sie entscheidet über die Anfrage-Parameter (`paramsFor`) und darüber, ob ein Modell immer denkt. */
  family?: FamilyId | null;
  /** Backend des Endpunkts (Manager, sonst `unknown`); nur mit bekannter Familie gelesen. */
  backend?: BackendId;
  /** Die Freigabe dieses Endpunkts, den Schlüssel auch über `http` an ein anderes Gerät zu senden. Ohne sie lehnt der Kit-Client die Anfrage ab, bevor sie hinausgeht. */
  allowInsecureHttp?: boolean;
  /** Bittet den Server um die Token-Zahlen (`usage` im Ergebnis). Das Plugin setzt es nie; der Messrahmen zählt damit. */
  includeUsage?: boolean;
  /** Die letzte Antwort brach am Token-Limit ab: dieser Aufruf bekommt das doppelte Budget, sofern der Server es annimmt ({@link canGrowBudget}). */
  largerBudget?: boolean;
}

/** Transporte für Endpunkte mit `transport: "anthropic"` (native Messages-API): der Strom und, wenn der XHR
 *  ausfällt, ein Rückfall über Obsidians `requestUrl` (CORS-frei). Beide teilen EINEN Zustand (Denkblöcke,
 *  Modell-Liste), sonst fehlt dem Rückfall das Denken der Werkzeug-Runde. */
export interface AnthropicTransports { primary: SseTransport; fallback?: SseTransport }

export type LlmResult = (
  | { ok: true; content: string; toolCalls: ToolCall[]; finishReason?: string; reasoning?: string; model?: string }
  | { ok: false; kind: "aborted" | "http" | "network" | "timeout" | "overflow" | "truncated"; detail: string; partial: string }
) & { usage?: SseUsage };

export const DEFAULT_TIMEOUT_MS = 120_000;
/** Ausgabe-Budget je Anfrage über HTTP (die Kit-Tabelle hebt es je Familie und Stufe auf ihre Reserve an). */
const HTTP_MAX_TOKENS = 8192;
/** LM Studio streamt Tool-Call-Argumente nicht, es puffert sie: der Kopf-Chunk (`id`, `name`,
 *  leere Argumente) kommt, sobald der Name feststeht, danach kein Byte, bis die kompletten
 *  Argumente auf einmal folgen — die Stille entspricht der vollen Generierungszeit der
 *  Argumente (llm-setup `6f75737`, `docs/reference/setup.md` § „Tool-Calls im Stream").
 *  Das normale Idle-Timeout wuerde einen gesunden Schreib-Call darin abbrechen; ab dem
 *  Kopf-Chunk gilt deshalb eine laengere Frist — Groessenordnung von OpenCodes
 *  `chunkTimeout`-Default (llm-setup `docs/explanation/qwen3.8-27b-toolcall-loop.md`
 *  § „Gegenmittel"). Sie kommt aus dem Kit (`DEFAULT_TOOL_CALL_IDLE_TIMEOUT_MS`, 900 000 ms): Koda hatte denselben Wert als eigene
 *  Konstante gesetzt, „damit ein Kit-Default sie nicht still verschieben kann“. Dieser Grund traegt nicht — das Kit ist auf eine feste
 *  Ref gepinnt und jede Aenderung des Defaults steht im Kit-CHANGELOG, die Pin-Hebung ist der Ort, an dem man sie liest. Zwei
 *  Konstanten fuer denselben Wert waeren Drift (Welle 24). */

/** Kit-Ergebnis → Kodas `LlmResult`. Der Text von `detail` ist hier deutsch und bleibt es: der
 *  Kit-Client liefert Servermeldung bzw. englischen Kurztext, den Satz baut der Konsument. */
/** Ergebnis des Kit-Clients → Ergebnis des Agenten-Loops; `detail` ist der Satz für den Nutzer. */
export function toLlmResult(r: ChatResult): LlmResult {
  if (r.ok) {
    return {
      ok: true,
      content: r.content,
      toolCalls: r.toolCalls,
      ...(r.finishReason !== undefined ? { finishReason: r.finishReason } : {}),
      // Das Kit liefert "" statt fehlend — der Loop und die Sitzung unterscheiden „kein reasoning".
      ...(r.reasoning !== "" ? { reasoning: r.reasoning } : {}),
      // Das Modell, das der SERVER nennt (Alias, Router) — Grundlage des Kontextfenster-Hinweises.
      ...(r.model !== undefined && r.model !== "" ? { model: r.model } : {}),
    };
  }
  const partial = r.partial;
  switch (r.kind) {
    case "aborted":
      return { ok: false, kind: "aborted", detail: "stream aborted", partial };
    case "timeout":
    case "network":
      return { ok: false, kind: r.kind, detail: userText(r), partial };
    case "truncated":
      return { ok: false, kind: "truncated", detail: userText(r), partial: "" };
    case "http":
    case "overflow": {
      // Ein echter Nicht-2xx-Status bekommt den Satz des Kits samt Serverbegruendung.
      // Status 2xx heisst „der Server meldete Erfolg, der Koerper ist ein Fehler" — dort waere
      // „Anfrage abgelehnt (HTTP 200)" falsch, die Servermeldung selbst ist die Auskunft.
      const failedStatus = r.status !== undefined && (r.status < 200 || r.status >= 300);
      return { ok: false, kind: r.kind, detail: failedStatus ? userText({ ...r, kind: "http" }) : r.detail, partial };
    }
  }
}

/** Der Satz zum Fehlschlag in der Sprache der Oberfläche (Kit `chatErrorText`). */
function userText(failure: ChatFailureFacts): string {
  return chatErrorText(failure, resolveChatWindowStrings({ lang: getLang() }));
}

/** Nur LM Studio und Open WebUI bekommen beim zweiten Versuch mehr: ein strenger Server antwortet auf ein an der Kontextgrenze scheiterndes `max_tokens` mit HTTP 400 (siehe {@link cautious}),
 *  Anthropic bekommt ohnehin die Grenze des Modells. */
export function canGrowBudget(cfg: ChatConfig): boolean {
  // Gemessen an dem, was hinausgeht: hat die Familie schon eine höhere Reserve, wäre der zweite Versuch derselbe.
  const budget = (larger: boolean): number => Number(sentParams({ ...cfg, largerBudget: larger }).max_tokens ?? 0);
  return budget(true) > budget(false);
}

function serverTakesMore(cfg: ChatConfig): boolean {
  return (cfg.transport ?? "http") === "http" && (cfg.backend === "lmstudio" || cfg.backend === "openwebui");
}

function httpBudget(cfg: ChatConfig): number {
  return cfg.largerBudget === true && serverTakesMore(cfg) ? HTTP_MAX_TOKENS * 2 : HTTP_MAX_TOKENS;
}

/** Anfrage-Parameter. HTTP-Endpunkte mit bekannter Familie bekommen die Werte der Kit-Tabelle (Modus `agent`: Temperatur mit Untergrenze beim Denken, `top_p` u. a.,
 *  „aus“ je Familie, gpt-oss also `minimal` statt `none`); ohne Familie bleiben Kodas feste Werte, weil die Tabelle für ein unbekanntes Modell weder Denken abschalten noch
 *  etwas Eigenes sagen kann. Ohne eigene Stufenwahl geht kein `reasoning_effort` mit (Modellstandard). Für die Messages-API von Anthropic
 *  baut das Profil `claude` sie: kein `temperature` (auf Claude 4.7 und neuer ein HTTP 400), die Tiefe
 *  des Denkens als `effort` — „aus“ ist dort `low`, weil Claude das Denken nicht abschalten lässt —
 *  und kein festes `max_tokens` (es schließt das adaptive Denken ein; fehlt es, setzt der Transport die
 *  Grenze des Modells). */
function paramsFor(cfg: ChatConfig, suppress: boolean): Record<string, unknown> {
  const chosen = cfg.thinkingLevel ?? null;
  if (cfg.transport === "anthropic") {
    return resolveRequestParams({ family: cfg.family ?? null, mode: "agent", backend: "anthropic", thinking: suppress ? "off" : (chosen ?? "medium"), model: cfg.model, ...(cfg.profile ? { profile: cfg.profile } : {}) }).params;
  }
  if (cfg.family) return familyParams(cfg, cfg.family, chosen);
  return {
    temperature: 0.2,
    // 2048 reichte nicht fuer ein write_note mit ~9 KB Text (~2000 Tokens allein fuer den
    // Inhalt). Vorlaeufiger Wert — die Sampling-Spec (Design-Session obsidian-kit-d8) legt
    // Budgets spaeter je Modus fest; llm-setup empfahl mindestens 8192, siehe Befundnotiz
    // "Tool-Use-Budget und Gemma-Schemas" 2026-09-23.
    max_tokens: httpBudget(cfg),
    ...suppressParams(suppress),
    ...httpEffort(cfg.model, suppress, chosen),
    ...profileParams(cfg, suppress, chosen),
  };
}

/** Ohne bekannte Familie: nur die Felder, die wirklich aus dem Profil kommen. */
function profileParams(cfg: ChatConfig, suppress: boolean, chosen: ThinkingLevel | null): Record<string, unknown> {
  if (!cfg.profile) return {};
  const r = resolveRequestParams({ family: null, mode: "agent", backend: cfg.backend ?? "unknown", model: cfg.model, profile: cfg.profile, thinking: suppress ? "off" : (chosen ?? "medium") });
  const params = Object.fromEntries(r.explain.filter((e) => e.origin === "profile" && e.field in r.params).map((e) => [e.field, r.params[e.field]]));
  // Ohne Familie gibt es keine Denkreserve: beim Denken bleibt es mindestens beim Budget, das auch ohne Profil ginge.
  if (!suppress && typeof params.max_tokens === "number" && params.max_tokens < httpBudget(cfg)) delete params.max_tokens;
  return params;
}

/** Die Parameter, die {@link KodaChatClient.complete} für diese Einstellungen an den Endpunkt schickt — auch für die Aufzeichnung im Lab. */
export function sentParams(cfg: ChatConfig): Record<string, unknown> {
  return paramsFor(cfg, effectiveSuppress(cfg.model, cfg.suppressThinking, cfg.family));
}

/** Die Kit-Tabelle für HTTP. `thinking` ist die Absicht des Nutzers (`suppressThinking`), nicht `effectiveSuppress`: ein immer denkendes Modell bekommt bei „aus“ die
 *  niedrigste Stufe seiner Liste (`minimal` bei gpt-oss), statt wie bisher `none`, das es mehr denken ließ. */
function familyParams(cfg: ChatConfig, family: FamilyId, chosen: ThinkingLevel | null): Record<string, unknown> {
  const { params } = resolveRequestParams({
    family, mode: "agent", backend: cfg.backend ?? "unknown", model: cfg.model, maxTokens: httpBudget(cfg),
    thinking: cfg.suppressThinking ? "off" : (chosen ?? "medium"), ...(cfg.profile ? { profile: cfg.profile } : {}),
  });
  if (!cfg.suppressThinking && (chosen === null || chosen === "off")) delete params.reasoning_effort;
  return cautious(params, cfg, family);
}

/** Werte, die nur dort gemessen sind, wo die Kit-Tabelle misst, gehen auch nur dorthin: ein strenger Server (vLLM, ältere Ollama-Fassungen, unbekanntes Backend) antwortet auf
 *  `xhigh`/`minimal` oder ein an der Kontextgrenze scheiterndes `max_tokens` mit HTTP 400. Außerdem behält er beim Ausschalten die alten Aus-Felder: LM Studio ignoriert sie,
 *  llama.cpp und vLLM schalten Qwen nur über `chat_template_kwargs` ab. */
function cautious(params: Record<string, unknown>, cfg: ChatConfig, family: FamilyId): Record<string, unknown> {
  const backend = cfg.backend ?? "unknown";
  if (backend !== "openwebui" && params.reasoning_effort === "minimal") params.reasoning_effort = "low";
  if (backend === "lmstudio" || backend === "openwebui") return params;
  if (params.reasoning_effort === "xhigh" || params.reasoning_effort === "max") params.reasoning_effort = "high";
  const own = cfg.profile?.maxTokens;
  // Hier gibt es keine Denkreserve der Familie: beim Denken nie unter das, was auch ohne Profil ginge.
  params.max_tokens = own === undefined ? HTTP_MAX_TOKENS : cfg.suppressThinking ? own : Math.max(own, HTTP_MAX_TOKENS);
  if (cfg.suppressThinking && family !== "gpt-oss") {
    const { chat_template_kwargs, reasoning_budget } = suppressParams(true);
    Object.assign(params, { chat_template_kwargs, reasoning_budget });
  }
  return params;
}

/** Eine gewaehlte Stufe geht an HTTP-Endpunkte als `reasoning_effort`, damit das Dropdown der Modellzeile nichts verspricht, was nicht ankommt. Ohne eigene Wahl und bei ausgeschaltetem Denken
 *  ist es leer (der Draht bleibt wie vor der Chat-Zeile); ein Modell, das immer denkt (gpt-oss), bekommt nie eine Stufe von einem anderen Modell (der Knopf ist dort gesperrt). `xhigh` und `max` gibt es
 *  nur bei Claude, ein gespeicherter Wert von dort wird fuer lokale Modelle `high` (die Liste eines lokalen Modells endet dort). `minimal` (code-kit 0.65.0) bietet nur gpt-oss an, das hier nie eine Stufe bekommt; ein gespeichertes
 *  `minimal` wird fuer jedes andere lokale Modell `low`, wie die Tabelle des Kits es fuer jede Familie ausser gpt-oss tut. */
function httpEffort(model: string, suppress: boolean, chosen: ThinkingLevel | null): Record<string, unknown> {
  if (suppress || chosen === null || chosen === "off" || isAlwaysOnThinker(model)) return {};
  return { reasoning_effort: chosen === "xhigh" || chosen === "max" ? "high" : chosen === "minimal" ? "low" : chosen };
}

export class KodaChatClient {
  private readonly chat: ReturnType<typeof createChatClient>;
  private readonly chatAnthropic: ReturnType<typeof createChatClient> | null;

  constructor(
    transport: SseTransport,
    timeoutMs: number = DEFAULT_TIMEOUT_MS,
    clock: ClockPort = realClock,
    anthropic?: AnthropicTransports,
  ) {
    // Kein `fallbackTransport`, bewusst: ein Chat, den der Server per Origin-Pruefung (CORS)
    // abweist, soll als „Probe gruen, Chat rot" sichtbar bleiben (`error.chatBlocked`), statt
    // still ohne Stream weiterzulaufen — der Nutzer soll den Server richtig einstellen.
    const timeouts = {
      clock,
      idleTimeoutMs: timeoutMs,
      // Ein JIT-ladendes Modell schweigt Minuten, bevor der erste Chunk kommt; die Idle-Frist
      // (Default 300 s) gilt sonst auch dafuer. Die Idle-Einstellung bleibt die Untergrenze.
      firstChunkTimeoutMs: Math.max(timeoutMs, JIT_FIRST_CHUNK_TIMEOUT_MS),
    };
    this.chat = createChatClient({ transport, ...timeouts });
    // Anders als beim lokalen Server mit Fallback: ein CORS-Block ist bei Anthropic nichts, was der Nutzer
    // einstellen koennte, und der Rueckfall ueber den Hauptprozess macht die Antwort moeglich.
    this.chatAnthropic = anthropic === undefined ? null : createChatClient({
      transport: anthropic.primary,
      ...(anthropic.fallback !== undefined ? { fallbackTransport: anthropic.fallback } : {}),
      ...timeouts,
    });
  }

  async complete(
    cfg: ChatConfig,
    messages: ChatMessage[],
    tools: ToolDef[],
    onToken: (t: string) => void,
    onReasoning: (t: string) => void,
    signal: AbortSignal,
    // Nur der Status-Zeile gedacht (UI-STANDARD §8 Status-Indikator): feuert einmal je
    // Tool-Call-Index, sobald dessen Name feststeht — also genau am Kopf-Chunk, bevor die
    // lange Stille der gepufferten Argumente beginnt. Optional, weil kein Aufrufer sie
    // BRAUCHT (der Timeout-Wechsel haengt nicht daran).
    onToolCallHead?: (name: string) => void,
    // Aufgeloeste Bild-URLs (Pfad → Data-URL) fuer Tool-Ergebnisse mit Bild; ohne sie geht
    // jede Nachricht als reiner Text (siehe `toWireMessages`).
    imageUrls?: ReadonlyMap<string, string>,
    // Gemma 4 ohne Öffner: der bisher gezeigte Antworttext war Denken und wird verworfen (obsidian-kit 0.60.3).
    onContentReset?: () => void,
  ): Promise<LlmResult> {
    const transport = cfg.transport ?? "http";
    if (transport !== "http" && (transport !== "anthropic" || this.chatAnthropic === null)) {
      return { ok: false, kind: "network", detail: `Der Endpunkt braucht eine Verbindungsart, die Koda nicht unterstützt (${transport}).`, partial: "" };
    }
    const chat = transport === "anthropic" && this.chatAnthropic !== null ? this.chatAnthropic : this.chat;
    const result = await chat.complete({
      endpoint: { url: cfg.endpoint, ...(cfg.apiKey === "" ? {} : { apiKey: cfg.apiKey }), ...(cfg.allowInsecureHttp === true ? { allowInsecureHttp: true } : {}) },
      model: cfg.model,
      messages: toWireMessages(messages, imageUrls) as ChatWireMessage[],
      params: sentParams(cfg),
      tools: tools.length > 0 ? toWireTools(tools) : [],
      signal,
      onToken,
      onReasoning,
      ...(onToolCallHead !== undefined ? { onToolCallHead } : {}),
      ...(onContentReset !== undefined ? { onContentReset } : {}),
      ...(cfg.includeUsage === true ? { includeUsage: true } : {}),
    });
    return { ...toLlmResult(result), ...(result.usage !== undefined ? { usage: result.usage } : {}) };
  }
}
