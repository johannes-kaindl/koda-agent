// vendored from obsidian-kit@0.169.0, src/apps/koda-agent/core/chat/thinking-binding.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Die Denk-Steuerung in der Modellzeile (Kit `thinking-control`, ueber `buildModelBar({ thinking })`): Kodas Zustand auf die Optionen des Kit-Knopfs abgebildet.
// Obsidian-frei, in Node getestet (`tests/thinking_control_bindung.test.ts` misst den echten Kit-Knopf dagegen).
//
// Koda kennt zwei Zustaende des Nutzers (`suppressThinking` an/aus), dazu seit 0.34.0 die gewaehlte Stufe (`thinkingLevel`), und einen dritten des Modells (immer an: gpt-oss, harmony). Die Modellzeile des Kits
// zeigt seit obsidian-kit 0.73.0 immer ein Dropdown mit den Stufen des Modells; eine Stufe, die nichts bewirkt, waere eine Luege, darum geht jede gewaehlte Stufe in den Request (`KodaChatClient`).
// Den dritten Zustand traegt `locked` (obsidian-kit 0.70.1). Zustand und Request-Seite kommen aus dem Kit (`think-toggle`, code-kit 0.27.0): `thinkToggleState` sagt, was der
// Schalter zeigt, `effectiveSuppress`, was der Request tut — beide Haelften in EINEM Modul, weil ein Schalter, der etwas anderes verspricht, als der Request liefert, luegt.
import { describeModel } from "../../../../kit/endpoint-source";
import type { BackendId, FamilyId, ThinkingLevel } from "../../../../kit/sampling-profiles";
import { thinkToggleState } from "../../../../kit/think-toggle";

export { effectiveSuppress } from "../../../../kit/think-toggle";

export interface ThinkingBindingDeps {
  /** Das Modell, ueber das der Chat tatsaechlich sendet (`KodaApp.sentModel()`). */
  model(): string;
  /** Familie des gemerkten Modells (Manager oder Namensrater); `null` vor der ersten Aufloesung: dann entscheidet der Name. */
  family?(): FamilyId | null;
  /** Backend des gemerkten Endpunkts (`KodaApp.sentBackend()`); vor der ersten Aufloesung `unknown`. */
  backend(): string;
  suppress(): boolean;
  /** Die gewaehlte Stufe (`thinkingLevel`), `null` ohne eigene Wahl. */
  level(): ThinkingLevel | null;
  /** Schreibt `suppressThinking` und/oder `thinkingLevel` in EINEM Speichern (`saveSettings()` zeichnet die Zeile neu). Ein fehlendes Feld bleibt, wie es ist. */
  setThinking(patch: { suppress?: boolean; level?: ThinkingLevel }): Promise<void>;
}

export interface ThinkingBinding {
  // Funktions-Eigenschaften statt Methoden: die Ansicht reicht sie einzeln an den Kit-Knopf weiter (`unbound-method`).
  family: () => FamilyId | null;
  backend: () => BackendId;
  current: () => ThinkingLevel;
  onLevel: () => ThinkingLevel;
  setLevel: (level: ThinkingLevel) => Promise<void>;
  levelPicker: () => boolean;
  /** Das Modell denkt immer (gpt-oss): der Knopf ist gesperrt (Kit `locked`), der Request unterdrueckt nie. Der Text kommt vom View (Sprache). */
  alwaysOn: () => boolean;
  /** Die Namens-Heuristik des Kits rät „denkt vermutlich immer“ (deepseek-r1, qwq …), das Modell ist aber nicht gesperrt: der Knopf bleibt bedienbar und trägt den Hinweis (Kit `hint`). Der Text kommt vom View (Sprache). */
  guessAlways: () => boolean;
  /** Der Befehl „Thinking umschalten“ (ein Zugang ohne den Knopf, Lehre 0.10.1): kippt an/aus, bei einem gesperrten Modell tut er nichts. */
  toggle: () => Promise<void>;
}

export function createThinkingBinding(d: ThinkingBindingDeps): ThinkingBinding {
  const family = (): FamilyId | null => d.family?.() ?? null;
  const alwaysOn = (): boolean => thinkToggleState(d.model(), d.suppress(), family()).mode === "always";
  return {
    family: () => family() ?? describeModel(d.model(), undefined).family,
    // `unknown` und jede unbekannte Kennung behandelt das Kit wie die Familie als solche.
    backend: () => d.backend() as BackendId,
    // Ohne eigene Wahl gilt wie bisher `medium` als Anzeige; das Kit legt sie auf die Liste des Modells (`resolveThinkingLevel`), geschrieben wird erst bei einer Wahl.
    current: () => (d.suppress() ? "off" : (d.level() ?? "medium")),
    onLevel: () => d.level() ?? "medium",
    // „aus“ schaltet nur das Denken aus und laesst die gewaehlte Stufe stehen (sie kommt beim Einschalten zurueck); jede andere Stufe schaltet ein und merkt sich die Wahl.
    setLevel: (level) => d.setThinking(level === "off" ? { suppress: true } : { suppress: false, level }),
    levelPicker: () => false,
    alwaysOn,
    guessAlways: () => thinkToggleState(d.model(), d.suppress(), family()).hint === "alwaysGuess",
    // Wie der Klick auf den Kit-Knopf, plus die Sperre: ein gerade gesperrter Zustand darf nicht durchschlagen (Muster canActivatePack).
    toggle: () => (alwaysOn() ? Promise.resolve() : d.setThinking({ suppress: !d.suppress() })),
  };
}
