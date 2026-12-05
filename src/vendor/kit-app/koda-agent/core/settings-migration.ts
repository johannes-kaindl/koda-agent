// vendored from obsidian-kit@0.131.0, src/apps/koda-agent/core/settings-migration.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Einmalige Migration beim Laden — pure.

   Bis 0.22 trug Koda ein globales Modell-Feld (`model`); jetzt führt jede Endpunkt-Zeile ihr
   eigenes. Der Altwert zieht einmal in die Zeilen ohne Modell (Kit `loadLlmSettings`, `legacyModel`), der
   Schlüssel verschwindet. `validateKodaSettings` verwirft Unbekanntes, deshalb liest diese
   Funktion den Altwert aus den ROHDATEN, vor der Validierung. Verschwindet der Schlüssel nicht
   aus dem gespeicherten Objekt, liefe die Migration bei jedem Start erneut und füllte eine vom
   Nutzer geleerte Zeile wieder auf (code-kit TSDoc `fillMissingRowModels`, Punkt 2). */
import { loadLlmSettings } from "../../../kit/llm-settings";
import { DEFAULT_SETTINGS, validateKodaSettings, type KodaSettings } from "./settings-types";

export interface LoadedSettings {
  settings: KodaSettings;
  /** `true`, wenn die Rohdaten den Altschlüssel trugen — dann einmal speichern. */
  changed: boolean;
  /** Je verworfenem Eintrag der Endpunkt-Liste ein Feldname: der Aufrufer meldet sie (CORE-DATA-01) und speichert dann nicht von sich aus. */
  dropped: string[];
}

export function loadKodaSettings(raw: unknown): LoadedSettings {
  const { llm, dropped } = loadLlmSettings(raw, { legacyModel: "model" }, { defaultEndpoints: DEFAULT_SETTINGS.endpoints });
  return {
    settings: { ...validateKodaSettings(raw), endpoints: llm.endpoints },
    changed: typeof raw === "object" && raw !== null && "model" in raw,
    // Koda traegt keinen Anfrage-Block im Kit-Format; Befunde dazu betraefen einen fremden Schluessel.
    dropped: dropped.filter((d) => d === "endpoints"),
  };
}
