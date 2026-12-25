// vendored from obsidian-kit@0.168.0, src/apps/koda-agent/core/llm/probe.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Transport-Vertrag der Endpunkt-Abfragen — pure, HTTP injiziert. Die Erreichbarkeits-Probe selbst ist der Kit-Aufruf `probeModelList`. */

export interface HttpProbe {
  /** Muss den echten Status zurückgeben statt bei 4xx/5xx zu werfen. Nur ein
   *  Transportfehler (kein Server, kein DNS) darf werfen. */
  getJson(url: string, headers: Record<string, string>): Promise<{ status: number; json: unknown }>;
  /** Dito fuer POST mit JSON-Body (Ollama `/api/show`). */
  postJson(url: string, body: unknown, headers: Record<string, string>): Promise<{ status: number; json: unknown }>;
}

export const PROBE_TIMEOUT_MS = 5000;
