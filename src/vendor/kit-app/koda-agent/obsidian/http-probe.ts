// vendored from obsidian-kit@0.159.2, src/apps/koda-agent/obsidian/http-probe.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Transport der Endpunkt-Abfragen (Kontextfenster) über den Kit-Aufruf `requestJson`.

   `requestUrl` statt fetch, weil Obsidians Renderer sonst an CORS scheitert (ein lokaler
   LLM-Server schickt keine Access-Control-Header für app://obsidian.md). Der echte Status
   bleibt erhalten; nur Netzfehler und Frist werfen (Vertrag von `HttpProbe`). */
import { requestJson, type JsonRequest } from "../../../kit-obsidian/request";
import { PROBE_TIMEOUT_MS, type HttpProbe } from "../core/llm/probe";

async function ask(req: JsonRequest): Promise<{ status: number; json: unknown }> {
  const res = await requestJson(req, { timeoutMs: PROBE_TIMEOUT_MS });
  if (res.failure === "network" || res.failure === "timeout") throw new Error(res.message);
  return { status: res.status, json: res.json ?? null };
}

export const requestUrlProbe: HttpProbe = {
  getJson: (url, headers) => ask({ url, headers }),
  postJson: (url, body, headers) => ask({ url, method: "POST", headers, body }),
};
