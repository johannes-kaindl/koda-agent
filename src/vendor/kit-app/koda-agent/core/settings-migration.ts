// vendored from obsidian-kit@0.145.0, src/apps/koda-agent/core/settings-migration.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Einmalige Migration beim Laden — pure.

   Bis 0.22 trug Koda ein globales Modell-Feld (`model`); jetzt führt jede Endpunkt-Zeile ihr
   eigenes. Der Altwert zieht einmal in die Zeilen ohne Modell (Kit `loadLlmSettings`, `legacyModel`), der
   Schlüssel verschwindet. `validateKodaSettings` verwirft Unbekanntes, deshalb liest diese
   Funktion den Altwert aus den ROHDATEN, vor der Validierung. Verschwindet der Schlüssel nicht
   aus dem gespeicherten Objekt, liefe die Migration bei jedem Start erneut und füllte eine vom
   Nutzer geleerte Zeile wieder auf (code-kit TSDoc `fillMissingRowModels`, Punkt 2). */
import { loadLlmSettings } from "../../../kit/llm-settings";
import { adoptRenamedKey } from "../../../kit/settings";
import { DEFAULT_SETTINGS, validateKodaSettings, type KodaSettings } from "./settings-types";

export interface LoadedSettings {
  settings: KodaSettings;
  /** `true`, wenn die Rohdaten den Altschlüssel trugen — dann einmal speichern. */
  changed: boolean;
  /** Je verworfenem Eintrag der Endpunkt-Liste ein Feldname: der Aufrufer meldet sie (CORE-DATA-01) und speichert dann nicht von sich aus. */
  dropped: string[];
}

export function loadKodaSettings(rawStored: unknown): LoadedSettings {
  // Einstellungs-Angleichung Runde 2: `openOnStartup` → `openSidebarOnStartup` (D2, ein schon gespeicherter neuer Wert gewinnt) und die gespeicherte
  // Sprache fällt weg (D1, Obsidian entscheidet). Beides am ROHEN Bestand, vor der Validierung; die Kopie lässt den Aufrufer-Wert unberührt.
  const raw = typeof rawStored === "object" && rawStored !== null && !Array.isArray(rawStored) ? { ...(rawStored as Record<string, unknown>) } : rawStored;
  const adopted = adoptRenamedKey(raw, "openOnStartup", "openSidebarOnStartup");
  const hadLanguage = typeof raw === "object" && raw !== null && Object.prototype.hasOwnProperty.call(raw, "language");
  const { llm, dropped } = loadLlmSettings(raw, { legacyModel: "model" }, { defaultEndpoints: DEFAULT_SETTINGS.endpoints });
  return {
    settings: { ...validateKodaSettings(raw), endpoints: llm.endpoints },
    changed: (typeof raw === "object" && raw !== null && "model" in raw) || adopted || hadLanguage,
    // Koda traegt keinen Anfrage-Block im Kit-Format; Befunde dazu betraefen einen fremden Schluessel.
    dropped: dropped.filter((d) => d === "endpoints"),
  };
}
