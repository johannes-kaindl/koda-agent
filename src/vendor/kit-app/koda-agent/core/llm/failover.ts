// vendored from obsidian-kit@0.174.0, src/apps/koda-agent/core/llm/failover.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Failover über die Endpunkt-Liste — pure.

   Zwischenspeichern und genau EINEN Neuversuch trägt der Kit (`pure/endpoint-resolver`, `withEndpointRetry`; seit Welle 48, E8). Hier bleibt, was Koda gehört:
   die Frage an die Auflösung (Opt-in-Manager, Transporte) und die synchronen Lesefunktionen über den gemerkten Treffer. */
import { rowModel, type EndpointConfig } from "../../../../kit/endpoint_config";
import {
  resolveEndpointSource,
  type EndpointSourceResult, type SourceReason, type ApiModelInfo, type EndpointChoice, type EndpointTransport, type LlmEndpointManagerApi,
} from "../../../../kit/endpoint-source";
import { createEndpointResolver, type EndpointResolver } from "../../../../kit/endpoint-resolver";
import type { BackendId, FamilyId } from "../../../../kit/sampling-profiles";

/** Die Quelle der Auflösung, frisch bei jedem Durchlauf gelesen: Manager (nur mit Opt-in und nur, wenn er da ist) und die Wahl an ihm (ohne Opt-in `{}`).
 *  **Ein gewählter Endpunkt wird nie ersetzt** (`strictChoice`, Johannes 2026-12-25): Fällt er aus oder fehlt der Manager, gibt es keinen Endpunkt, und
 *  `failure()` nennt den Grund. Nur „Automatisch“ und die lokale Liste weichen aus. Eine Alt-Wahl ohne Endpunkt gilt ohne Manager nicht: Sie darf das Modell
 *  der lokalen Zeile nicht übersteuern. */
export interface EndpointSourceState {
  manager: LlmEndpointManagerApi | null;
  choice: EndpointChoice;
}

/** Der Kit-Auflöser samt Kodas Lesefunktionen. Im Treffer von `resolve()` ist `sentModel` das Modell, das an den Endpunkt geht, `model` die Wahl dahinter
 *  (vor einem Alias), `transport` immer gesetzt. */
export interface KodaResolver extends Pick<EndpointResolver, "resolve" | "invalidate" | "failure"> {
  /** Das Modell, über das der Chat tatsächlich sendet — synchron. Vor der ersten Auflösung das der ersten Zeile (die Liste ist die Priorität), mit Manager die Wahl.
   *  Es gibt kein globales Modell; eine Zeile ohne Modell sendet `""`. */
  peek(rows: readonly EndpointConfig[]): string;
  /** Die Wahl hinter dem gesendeten Modell (Modellzeile, Welle 27): `choice.model`, sonst das Standardmodell des Managers bzw. das Modell der lokalen Zeile; davor wie `peek`. */
  peekSelected(rows: readonly EndpointConfig[]): string;
  /** Das Standardmodell des gemerkten Endpunkts (nur Manager), für „Automatisch (…)“. */
  peekDefault(): string | undefined;
  /** Transport und Backend des gemerkten Endpunkts; davor HTTP und unbekannt. */
  peekTransport(): { transport: EndpointTransport; backend: BackendId };
  /** Familie des gemerkten Modells (Manager, sonst Namensrater); `null` vor der ersten Auflösung oder ohne Familie. */
  peekFamily(): FamilyId | null;
  /** Die Modellzeilen des gemerkten Endpunkts (nur Manager): aus ihnen liest die Vision-Frage (`modelVision`). */
  peekModels(): ApiModelInfo[] | undefined;
  /** Der Manager-Eintrag der gemerkten Auflösung (`undefined`: noch nicht aufgelöst, lokal oder ohne Kennung). */
  peekEndpointId(): string | undefined;
  /** Warum der gewählte Endpunkt nichts bekommt (nur Manager); es springt keiner ein. */
  peekReason(): SourceReason | undefined;
  /** Woher der gemerkte Endpunkt kam (`null`: noch nicht aufgelöst oder keiner gefunden). */
  peekKind(): "manager" | "local" | null;
}

export function createKodaResolver(
  getEndpoints: () => EndpointConfig[],
  ping: (ep: EndpointConfig) => Promise<boolean>,
  /** Nach jeder neuen Auflösung (nicht beim Treffer aus dem Zwischenspeicher), auch ohne Endpunkt: wer das gesendete Modell liest (Thinking-Schalter), zieht damit nach. */
  onResolved: (result: EndpointSourceResult) => void = () => {},
  getSource: () => EndpointSourceState = () => ({ manager: null, choice: {} }),
): KodaResolver {
  const core = createEndpointResolver({
    // `async`: ein Wurf beim Lesen der Quelle oder der Liste wird zur Ablehnung, nicht zum synchronen Wurf aus `resolve()`.
    resolve: async () => {
      const src = getSource();
      const r = await resolveEndpointSource(
        {
          manager: src.manager,
          local: getEndpoints(),
          capability: "chat",
          caller: "koda-agent",
          strictChoice: true,
          // Der Manager ist Opt-in (`useEndpointManager`, Entscheidung Johannes 2026-10-21).
          ...(src.manager !== null || src.choice.endpointId ? { choice: src.choice } : {}),
          ...(src.manager !== null ? { transports: ["http", "anthropic"] as EndpointTransport[] } : {}),
        },
        ping,
      );
      return { ...r, sentModel: r.sentModel || r.model, transport: r.transport ?? "http" };
    },
    onResolved,
  });

  const peek = (rows: readonly EndpointConfig[]): string => {
    const hit = core.peek();
    if (hit !== null) return hit.sentModel;
    const src = getSource();
    if (src.manager !== null || src.choice.endpointId) return src.choice.model?.trim() ?? "";
    const first = rows[0];
    return first === undefined ? "" : rowModel(first);
  };

  return {
    resolve: () => core.resolve(),
    invalidate: () => core.invalidate(),
    failure: () => core.failure(),
    peek,
    peekSelected: (rows) => core.peek()?.model ?? peek(rows),
    peekDefault: () => core.peek()?.defaultModel,
    peekTransport: () => ({ transport: core.peek()?.transport ?? "http", backend: core.peek()?.backend ?? "unknown" }),
    peekFamily: () => core.peek()?.family ?? null,
    peekModels: () => core.peek()?.models,
    peekEndpointId: () => core.peek()?.endpointId,
    peekReason: () => (core.peek() === null ? core.failure() ?? undefined : undefined),
    peekKind: () => core.peek()?.kind ?? null,
  };
}
