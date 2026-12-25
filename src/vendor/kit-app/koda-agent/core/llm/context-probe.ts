// vendored from obsidian-kit@0.169.0, src/apps/koda-agent/core/llm/context-probe.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Best-effort-Abfrage des Kontextfensters (LM Studio, dann Ollama; bei Claude die Models-API). Die Abfolge, das Timeout je
   Versuch und das Lesen der Antworten liegen im Kit (`fetchModelContext`, code-kit 0.23.0);
   hier bleibt, was der Baustein nicht wissen kann: Auth-Kopfzeilen, die Basis-URL aus der Zeile
   und der Statusfilter des Transports (nur 2xx zaehlt, sonst `null`). Rein informativ — wirft nie;
   null heisst „dieser Endpunkt meldet es nicht“ (OpenWebUI, vLLM, gehostete Anbieter). */
import { normalizeEndpoint } from "../../../../kit/endpoint";
import { anthropicAuthHeaders, authHeaders, type EndpointConfig } from "../../../../kit/endpoint_config";
import type { CapabilityFetch } from "../../../../kit/capabilities";
import { effectiveContext, fetchModelContext, type ModelContext } from "../../../../kit/model-context";
import type { ClockPort } from "../../../../kit-obsidian/clock";
import { PROBE_TIMEOUT_MS, type HttpProbe } from "./probe";

/** Beide Laengen, die der Server nennt (geladen, hoechstens) — die Zeile der Endpunkt-Liste zeigt beide. */
export async function probeModelContextInfo(
  ep: EndpointConfig,
  model: string,
  http: HttpProbe,
  clock: ClockPort,
  timeoutMs: number = PROBE_TIMEOUT_MS,
  provider?: "anthropic",
): Promise<ModelContext | null> {
  const key = ep.apiKey?.trim() ?? "";
  // Claude will den Schlüssel als `x-api-key` statt als Bearer (Kit-Hülle `fetchEndpointContext`, derselbe Kopfzeilen-Satz); `anthropic-version` setzt der reine Zweig.
  const target = { url: ep.url, allowInsecureHttp: ep.allowInsecureHttp };
  const headers: Record<string, string> = provider === "anthropic"
    ? { ...anthropicAuthHeaders(key, target), "anthropic-dangerous-direct-browser-access": "true" }
    : authHeaders(key === "" ? undefined : ep.apiKey, target);
  const fetchJson: CapabilityFetch = async (req) => {
    const r = req.method === "POST"
      ? await http.postJson(req.url, JSON.parse(req.body ?? "null") as unknown, { ...headers, ...req.headers })
      : await http.getJson(req.url, { ...headers, ...req.headers });
    return r.status >= 200 && r.status < 300 ? { json: r.json } : null;
  };
  return fetchModelContext(fetchJson, normalizeEndpoint(ep.url), model, { timers: clock, timeoutMs, provider });
}

/** Die eine Zahl (geladen vor hoechstens), die Koda fuer Kontextfenster-Uebernahme und -Warnung braucht. */
export async function probeModelContext(
  ep: EndpointConfig,
  model: string,
  http: HttpProbe,
  clock: ClockPort,
  timeoutMs: number = PROBE_TIMEOUT_MS,
  provider?: "anthropic",
): Promise<number | null> {
  return effectiveContext(await probeModelContextInfo(ep, model, http, clock, timeoutMs, provider));
}
