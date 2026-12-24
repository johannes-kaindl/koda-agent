// vendored from obsidian-kit@0.167.0, src/apps/koda-agent/obsidian/http-probe.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Transport der Endpunkt-Abfragen (Kontextfenster) über den Kit-Aufruf `requestJsonOrThrow`.

   `requestUrl` statt fetch, weil Obsidians Renderer sonst an CORS scheitert (ein lokaler
   LLM-Server schickt keine Access-Control-Header für app://obsidian.md). Der echte Status
   bleibt erhalten; nur Netzfehler und Frist werfen (Vertrag von `HttpProbe`). */
import { requestJsonOrThrow, type JsonRequest } from "../../../kit-obsidian/request";
import { keyedRequest } from "../../../kit-obsidian/safe-redirect-request";
import { PROBE_TIMEOUT_MS, type HttpProbe } from "../core/llm/probe";

async function ask(req: JsonRequest): Promise<{ status: number; json: unknown }> {
  const res = await requestJsonOrThrow(req, { timeoutMs: PROBE_TIMEOUT_MS, request: keyedRequest });
  return { status: res.status, json: res.json ?? null };
}

export const requestUrlProbe: HttpProbe = {
  getJson: (url, headers) => ask({ url, headers }),
  postJson: (url, body, headers) => ask({ url, method: "POST", headers, body }),
};
