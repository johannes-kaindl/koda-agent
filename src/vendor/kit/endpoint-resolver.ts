// vendored from obsidian-kit@0.173.0, src/pure/endpoint-resolver.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Ein gemerkter Endpunkt-Auflöser samt genau einem Neuversuch, für Plugins mit eigenem Chat-Client (z. B. mit Werkzeugrunden). Wer den Kit-Chat-Client benutzt,
 *  nimmt `createLlmConnection`; die merkt sich nur die lokale Liste, nie die Antwort des Managers. Dieser Auflöser merkt sich jeden Treffer bis `invalidate()`.
 *
 *  Herkunft (Welle 48, E8): koda-agent `core/llm/failover.ts`. Ein lokaler Server wandert mit dem Netz; vor jeder Frage die ganze Liste anzupingen ließe jede Frage
 *  diesen Preis zahlen, also einmal je Sitzung und erneut erst, wenn eine Anfrage scheitert. Zwei Abweichungen vom Original, beide Fehlerbehebungen: `invalidate()`
 *  verwirft auch einen noch laufenden Durchlauf (sein Ergebnis galt für die alte Liste; wer auf ihn wartet, bekommt das des neuen), und ein Wurf in `onResolved` lässt die Auflösung
 *  nicht scheitern. */
import type { EndpointSourceResult, SourceReason } from "./endpoint-source";

/** Ein Ergebnis mit Endpunkt: nur ein solches wird gemerkt und an `run` gegeben. */
export type ResolvedEndpointSource = EndpointSourceResult & { config: NonNullable<EndpointSourceResult["config"]> };

export interface EndpointResolverOptions {
  /** Ein Durchlauf, frisch bei jedem Aufruf (`resolveEndpointSource` mit den aktuellen Einstellungen). */
  resolve(): Promise<EndpointSourceResult>;
  /** Nach jedem abgeschlossenen Durchlauf (nicht beim Treffer aus dem Zwischenspeicher), auch ohne Endpunkt. */
  onResolved?(result: EndpointSourceResult): void;
}

export interface EndpointResolver {
  /** Der gemerkte oder neu aufgelöste Endpunkt, `null` ohne Endpunkt (ein Fehlschlag wird nicht gemerkt). Gleichzeitige Aufrufe teilen sich den Durchlauf. */
  resolve(): Promise<ResolvedEndpointSource | null>;
  /** Verwirft den Treffer und einen laufenden Durchlauf; der nächste `resolve()` beginnt neu. Wer schon auf den verworfenen Durchlauf wartet, bekommt den Endpunkt, der danach gilt. */
  invalidate(): void;
  /** Der gemerkte Treffer, synchron (`null`: noch nicht aufgelöst oder verworfen). */
  peek(): ResolvedEndpointSource | null;
  /** Warum der letzte Durchlauf keinen Endpunkt fand: der Grund des Managers, bei der lokalen Liste nur `insecure-key`; `null` sonst. */
  failure(): SourceReason | null;
}

export function createEndpointResolver(o: EndpointResolverOptions): EndpointResolver {
  let cached: ResolvedEndpointSource | null = null;
  let pending: Promise<ResolvedEndpointSource | null> | null = null;
  let reason: SourceReason | null = null;

  const resolve = (): Promise<ResolvedEndpointSource | null> => {
    if (cached !== null) return Promise.resolve(cached);
    if (pending !== null) return pending;
    const p: Promise<ResolvedEndpointSource | null> = o.resolve().then((r) => {
      if (pending !== p) return resolve();   // inzwischen verworfen: Der alte Endpunkt gilt für niemanden mehr, auch nicht für den, der auf ihn gewartet hat
      const hit = r.config === null ? null : (r as ResolvedEndpointSource);
      pending = null;
      cached = hit;
      reason = r.config !== null ? null : r.reason ?? (r.kind === "manager" ? "no-endpoint" : null);
      try { o.onResolved?.(r); } catch { /* ein Fehler im Rückruf darf die Auflösung nicht scheitern lassen */ }
      return hit;
    }, (e: unknown) => {
      if (pending !== p) return resolve();
      pending = null;
      throw e;
    });
    pending = p;
    return p;
  };

  return {
    resolve,
    invalidate() { cached = null; pending = null; },
    peek: () => cached,
    failure: () => reason,
  };
}

/** Führt `run` auf dem aufgelösten Endpunkt aus und wiederholt **genau einmal** auf einem neu aufgelösten, wenn `isRetryable` das Ergebnis als Ausfall liest. Keine
 *  Schleife: eine Liste toter Endpunkte ließe eine Frage minutenlang hängen.
 *
 *  Der Aufrufer entscheidet in `isRetryable`, was ein Ausfall ist, und muss den Stream bedenken: sind Token schon beim Nutzer, darf nicht wiederholt werden.
 *
 *  `onRefusedDespiteProbe` benennt den Widerspruch, den nur diese Stelle sieht: die Probe hielt den Endpunkt für erreichbar, der Aufruf scheitert auf frisch
 *  aufgelöstem Endpunkt trotzdem. Probe (`requestUrl`, kein `Origin`) und Stream (Renderer, `Origin: app://obsidian.md`) gehen verschiedene Wege, ein Server ohne CORS
 *  antwortet dem einen und blockt den anderen. */
export async function withEndpointRetry<R>(
  resolver: Pick<EndpointResolver, "resolve" | "invalidate">,
  run: (endpoint: ResolvedEndpointSource) => Promise<R>,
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
  return onRefusedDespiteProbe !== undefined && isRetryable(retried) ? onRefusedDespiteProbe(retried) : retried;
}
