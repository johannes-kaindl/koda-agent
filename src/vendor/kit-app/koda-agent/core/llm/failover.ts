// vendored from obsidian-kit@0.151.0, src/apps/koda-agent/core/llm/failover.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Failover über die Endpunkt-Liste — pure.

   Der Kit macht bewusst nur EINEN Durchlauf (`resolveActiveEndpointConfig`) und überlässt
   Zwischenspeichern und erneutes Auflösen dem Aufrufer. Das hier ist dieser Aufrufer;
   der Schnitt ist von `vim-dojo/src/llm/endpointResolver.ts` übernommen und von `string`
   auf `EndpointConfig` gehoben (Koda führt Schlüssel und Modell je Zeile mit).

   Warum überhaupt zwischenspeichern: ein lokaler LLM-Server wandert mit dem Netz — daheim
   `localhost`, unterwegs die LAN-Adresse. Vor jeder Frage die ganze Liste anzupingen ließe
   jede Frage diesen Preis zahlen. Also einmal je Sitzung, und erneut erst, wenn eine
   Anfrage wirklich scheitert. */
import { rowModel, type EndpointConfig } from "../../../../kit/endpoint_config";
import {
  resolveEndpointSource,
  type ApiErrorCode, type ApiModelInfo, type EndpointChoice, type EndpointTransport, type LlmEndpointManagerApi,
} from "../../../../kit/endpoint-source";
import type { BackendId, FamilyId } from "../../../../kit/sampling-profiles";

/** Der aufgelöste Endpunkt samt dem Modell, das an ihn geht (das Modell der Zeile, in der
 *  gesendeten Schreibweise der Kit-Auflösung). */
export interface ResolvedEndpoint {
  config: EndpointConfig;
  model: string;
  /** Woher die Zeile kam: Manager oder lokale Liste. */
  kind: "manager" | "local";
  /** `"anthropic"` nur vom Manager; lokale Zeilen sind immer HTTP. */
  transport: EndpointTransport;
  family: FamilyId | null;
  backend: BackendId;
  /** Die Wahl hinter `model` (Welle 27, Modellzeile): `choice.model`, sonst das Standardmodell des Managers bzw. das Modell der lokalen Zeile (`""`: keines) —
   *  vor einem Alias, den `model` schon aufgelöst trägt. Die Modellzeile zeigt dies, nicht das gesendete Modell. */
  selected?: string;
  /** Das Standardmodell des Endpunkts (nur Manager), für „Automatisch (…)“. */
  defaultModel?: string;
  /** Die Kennung des Manager-Eintrags, den die Auflösung benutzt hat (obsidian-kit 0.89.0: gelesen, nie aus `list()` geraten); fehlt bei lokalen Zeilen und bei einem Manager ohne `id`. */
  endpointId?: string;
  /** Warum die Wahl des Nutzers nicht galt und „Automatisch“ einsprang (nur Manager: `disabled`, `not-found`, `secret-missing`): die Modellzeile zeigt dann „Automatisch“ mit Warnzeichen. */
  reason?: ApiErrorCode;
  /** Die Modelltabelle des Managers (nur Manager): daraus entsteht die Liste der Modellzeile, ohne einen Abruf mit Bearer an eine Messages-API. */
  models?: ApiModelInfo[];
}

/** Die Quelle der Auflösung, frisch bei jedem Durchlauf gelesen: Manager (nur mit Opt-in und nur,
 *  wenn er da ist) und die Wahl an ihm. Ohne Manager gilt `choice` nicht — eine alte Wahl darf das
 *  Modell der lokalen Zeile nicht übersteuern. */
export interface EndpointSourceState {
  manager: LlmEndpointManagerApi | null;
  choice: EndpointChoice;
}

export class EndpointResolver {
  private cached: ResolvedEndpoint | null = null;
  /** Laufender Durchlauf, geteilt — sonst pingt jede gleichzeitige Frage die Liste selbst. */
  private pending: Promise<ResolvedEndpoint | null> | null = null;
  /** Grund der letzten Auflösung ohne Endpunkt; nur der Manager nennt einen. */
  private reason: ApiErrorCode | null = null;

  constructor(
    private readonly getEndpoints: () => EndpointConfig[],
    private readonly ping: (ep: EndpointConfig) => Promise<boolean>,
    /** Nach jeder neuen Auflösung (nicht beim Treffer aus dem Zwischenspeicher): wer das
     *  gesendete Modell liest (Thinking-Schalter), zieht damit nach. */
    private readonly onResolved: () => void = () => {},
    private readonly getSource: () => EndpointSourceState = () => ({ manager: null, choice: {} }),
  ) {}

  /** Das Modell, über das der Chat tatsächlich sendet — synchron. Nach einer Auflösung das des
   *  aufgelösten Endpunkts, davor das der ersten Zeile (die Liste ist die Priorität). Es gibt
   *  kein globales Modell mehr; eine Zeile ohne Modell sendet `""`. */
  peek(rows: readonly EndpointConfig[]): string {
    if (this.cached !== null) return this.cached.model;
    const src = this.getSource();
    if (src.manager !== null) return src.choice.model?.trim() ?? "";
    const first = rows[0];
    return first === undefined ? "" : rowModel(first);
  }

  /** Die Wahl hinter dem gesendeten Modell (siehe `ResolvedEndpoint.selected`), synchron; davor wie `peek`. */
  peekSelected(rows: readonly EndpointConfig[]): string {
    if (this.cached !== null) return this.cached.selected ?? this.cached.model;
    return this.peek(rows);
  }

  /** Das Standardmodell des gemerkten Endpunkts (nur Manager). */
  peekDefault(): string | undefined {
    return this.cached?.defaultModel;
  }

  /** Transport und Backend des gemerkten Endpunkts, synchron; davor HTTP und unbekannt. */
  peekTransport(): { transport: EndpointTransport; backend: BackendId } {
    return this.cached === null ? { transport: "http", backend: "unknown" } : { transport: this.cached.transport, backend: this.cached.backend };
  }

  /** Familie des gemerkten Modells (Manager, sonst Namensrater), synchron; `null` vor der ersten Auflösung oder ohne Familie. */
  peekFamily(): FamilyId | null {
    return this.cached?.family ?? null;
  }

  /** Die Modellzeilen des gemerkten Endpunkts (nur Manager), synchron: aus ihnen liest die Vision-Frage (`modelVision`). */
  peekModels(): ResolvedEndpoint["models"] {
    return this.cached?.models;
  }

  /** Der Manager-Eintrag der gemerkten Auflösung, synchron (`undefined`: noch nicht aufgelöst, lokal oder ohne Kennung). */
  peekEndpointId(): string | undefined {
    return this.cached?.endpointId;
  }

  /** Der Grund, aus dem die Wahl nicht galt (siehe `ResolvedEndpoint.reason`), synchron. */
  peekReason(): ApiErrorCode | undefined {
    return this.cached?.reason;
  }

  /** Woher der gemerkte Endpunkt kam (`null`: noch nicht aufgelöst oder keiner gefunden), synchron. */
  peekKind(): "manager" | "local" | null {
    return this.cached?.kind ?? null;
  }

  /** Warum die letzte Auflösung keinen Endpunkt fand (`null`: lokal, oder es klappte). */
  failure(): ApiErrorCode | null {
    return this.reason;
  }

  /** Erster erreichbarer Eintrag, sonst `null`. Ein Fehlschlag wird NICHT gemerkt:
   *  beim nächsten Versuch kann das Netz zurück sein.
   *
   *  Die Auflösung ist die des Kits (`resolveEndpointSource`). Der Manager ist Opt-in
   *  (`useEndpointManager`, Entscheidung Johannes 2026-10-21): ohne ihn bleibt es die lokale Liste wie
   *  bisher. Das Zwischenspeichern und genau EINEN Neuversuch (`withFailover`) behält Koda selbst. */
  async resolve(): Promise<ResolvedEndpoint | null> {
    if (this.cached !== null) return this.cached;
    if (this.pending !== null) return this.pending;
    const src = this.getSource();
    this.pending = resolveEndpointSource(
      {
        manager: src.manager,
        local: this.getEndpoints(),
        capability: "chat",
        caller: "koda-agent",
        // Ohne Manager gilt `choice` nicht (sonst übersteuerte eine alte Wahl das Modell der Zeile).
        ...(src.manager !== null ? { choice: src.choice, transports: ["http", "anthropic"] as EndpointTransport[] } : {}),
      },
      this.ping,
    )
      .then((r) => {
        const ep: ResolvedEndpoint | null = r.config === null ? null : {
          config: r.config, model: r.sentModel || r.model, kind: r.kind,
          transport: r.transport ?? "http", family: r.family, backend: r.backend,
          selected: r.model,
          ...(r.defaultModel ? { defaultModel: r.defaultModel } : {}),
          ...(r.models ? { models: r.models } : {}),
          ...(r.reason ? { reason: r.reason } : {}),
          ...(r.endpointId ? { endpointId: r.endpointId } : {}),
        };
        this.reason = r.config === null && r.kind === "manager" ? (r.reason ?? "no-endpoint") : null;
        this.cached = ep;
        this.onResolved();
        return ep;
      })
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  /** Verwirft den gemerkten Endpunkt; der nächste `resolve()` pingt die Liste erneut. */
  invalidate(): void {
    this.cached = null;
  }
}

/**
 * Führt `run` auf dem aufgelösten Endpunkt aus und wiederholt **genau einmal** auf einem
 * neu aufgelösten, wenn `isRetryable` das Ergebnis als Ausfall liest.
 *
 * Genau einmal, nicht „bis es klappt": eine Schleife über eine Liste toter Endpunkte
 * würde eine Frage minutenlang hängen lassen, ohne dass jemand sieht, worauf gewartet wird.
 *
 * Der Aufrufer entscheidet über `isRetryable`, was ein Ausfall ist — und muss dabei den
 * Streaming-Fall bedenken: sind bereits Token beim Nutzer angekommen, darf NICHT wiederholt
 * werden, sonst erscheint die halbe Antwort zweimal.
 *
 * `onRefusedDespiteProbe` benennt einen Widerspruch, den nur diese Stelle sehen kann: die
 * Probe hat den Endpunkt gerade eben als erreichbar bewertet, und der eigentliche Aufruf
 * scheitert trotzdem am Netz — zweimal, auf frisch aufgelöstem Endpunkt. Dann ist „Server
 * aus, Adresse falsch" genau der falsche Rat: Probe und Aufruf nehmen verschiedene Wege
 * (Probe über Obsidians `requestUrl` im Main-Prozess ohne `Origin`, Chat als XHR aus dem
 * Renderer mit `Origin: app://obsidian.md`), und ein lokaler Server ohne CORS antwortet dem
 * einen und blockt den anderen. Gemessen 2026-08-18 gegen LM Studio ohne CORS: Probe grün,
 * Chat „nicht erreichbar" (Lesson 2026-08-16/yijing-oracle).
 */
export async function withFailover<R>(
  resolver: Pick<EndpointResolver, "resolve" | "invalidate">,
  run: (ep: ResolvedEndpoint) => Promise<R>,
  isRetryable: (result: R) => boolean,
  onNoEndpoint: () => R,
  onRefusedDespiteProbe?: (result: R) => R,
): Promise<R> {
  const first = await resolver.resolve();
  if (first === null) return onNoEndpoint();

  const result = await run(first);
  if (!isRetryable(result)) return result;

  resolver.invalidate();
  const second = await resolver.resolve();
  if (second === null) return result; // nichts Besseres in Sicht: der echte Fehler zählt
  const retried = await run(second);
  if (onRefusedDespiteProbe !== undefined && isRetryable(retried)) return onRefusedDespiteProbe(retried);
  return retried;
}
