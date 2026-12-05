// vendored from obsidian-kit@0.129.0, src/apps/koda-agent/core/llm/probe.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Erreichbarkeits-Probe für eine Endpunkt-Zeile — pure, HTTP injiziert.

   Die Klassifikation selbst kommt aus dem Kit (`classifyEndpointStatus`); hier lebt nur,
   was der Kit-Baustein nicht wissen kann: welche URL gefragt wird, welche Kopfzeilen
   mitgehen und wann aufgegeben wird.

   Abweichung von der Vorlage (`vault-crews`): dort verwirft der Transport den HTTP-Status
   und meldet jede verwertbare Antwort als 200. Ein 401 erscheint dadurch als „kein
   OpenAI-kompatibler Endpunkt", obwohl bloß der Schlüssel fehlt — eine Meldung, die in die
   falsche Richtung schickt. Obsidians `requestUrl` liefert mit `throw: false` den echten
   Status; den geben wir weiter. */
import { normalizeEndpoint } from "../../../../kit/endpoint";
import { authHeaders, type EndpointConfig } from "../../../../kit/endpoint_config";
import {
  classifyEndpointStatus,
  extractModelIds,
  type EndpointStatus,
  type ProbeInput,
} from "../../../../kit/endpoint_diagnostics";
import { withTimeout } from "../../../../kit/timeout";
import type { ClockPort } from "../../../../kit-obsidian/clock";
import { errorMessage } from "../../../../kit/error-message";

export interface HttpProbe {
  /** Muss den echten Status zurückgeben statt bei 4xx/5xx zu werfen. Nur ein
   *  Transportfehler (kein Server, kein DNS) darf werfen. */
  getJson(url: string, headers: Record<string, string>): Promise<{ status: number; json: unknown }>;
  /** Dito fuer POST mit JSON-Body (Ollama `/api/show`). */
  postJson(url: string, body: unknown, headers: Record<string, string>): Promise<{ status: number; json: unknown }>;
}

export const PROBE_TIMEOUT_MS = 5000;

export async function probeEndpoint(
  ep: EndpointConfig,
  http: HttpProbe,
  clock: ClockPort,
  timeoutMs: number = PROBE_TIMEOUT_MS,
): Promise<EndpointStatus> {
  return (await probeModels(ep, http, clock, timeoutMs)).status;
}

/** Dieselbe Probe, aber mit der Modell-Liste aus derselben Antwort. `/v1/models` liefert
 *  beides in einem Aufruf — die Erreichbarkeit UND die Namen. Zwei getrennte Anfragen
 *  dafür wären eine Anfrage zu viel. */
export async function probeModels(
  ep: EndpointConfig,
  http: HttpProbe,
  clock: ClockPort,
  timeoutMs: number = PROBE_TIMEOUT_MS,
): Promise<{ status: EndpointStatus; models: string[] }> {
  const url = `${normalizeEndpoint(ep.url)}/v1/models`;
  const headers = authHeaders(ep.apiKey === "" || ep.apiKey === undefined ? undefined : ep.apiKey);

  const attempt = http.getJson(url, headers).then(
    (r): ProbeInput => ({ kind: "response", status: r.status, body: r.json }),
    (e: unknown): ProbeInput => ({ kind: "error", message: errorMessage(e) }),
  );

  const raced = await withTimeout(attempt, timeoutMs, clock);
  const input: ProbeInput = raced.timedOut ? { kind: "timeout" } : raced.value;
  const status = classifyEndpointStatus(input);
  const models = input.kind === "response" ? extractModelIds(input.body) : [];
  return { status, models };
}
