// vendored from obsidian-kit@0.174.0, src/apps/koda-agent/core/chat/profile-thinking.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Denken je Modell (Modellprofile): die Wahl für dieses Modell geht vor, dann sein Profil, dann die allgemeinen Werte. Obsidian-frei. */
import type { ThinkingLevel } from "../../../../kit/sampling-profiles";

export interface ThinkingChoice { suppressThinking: boolean; thinkingLevel: ThinkingLevel | null }

const fromLevel = (level: ThinkingLevel, general: ThinkingChoice): ThinkingChoice =>
  (level === "off" ? { suppressThinking: true, thinkingLevel: general.thinkingLevel } : { suppressThinking: false, thinkingLevel: level });

/** Was für eine Anfrage an dieses Modell gilt. `own`: die für das Modell gemerkte Wahl; `profile`: die Stufe seines Profils. */
export function effectiveThinking(general: ThinkingChoice, own: ThinkingLevel | undefined, profile: ThinkingLevel | undefined): ThinkingChoice {
  const level = own ?? profile;
  return level === undefined ? { suppressThinking: general.suppressThinking, thinkingLevel: general.thinkingLevel } : fromLevel(level, general);
}

/** Wohin eine Wahl in der Modellzeile geschrieben wird. Legt das Profil eine Stufe fest, gilt die Wahl nur für dieses Modell (`byModel`, sonst verschluckte das Profil sie);
 *  sonst wie bisher allgemein, und eine frühere Wahl je Modell entfällt. Wer die Stufe des Profils wählt, merkt sich nichts und folgt dem Profil. `current` ist, was gerade gilt. */
export function chooseThinking(
  general: ThinkingChoice, byModel: Readonly<Record<string, ThinkingLevel>>, model: string, profile: ThinkingLevel | undefined,
  patch: { suppress?: boolean; level?: ThinkingLevel },
): { general: ThinkingChoice; byModel: Record<string, ThinkingLevel> } {
  const next = { ...byModel };
  if (profile !== undefined && model !== "") {
    const current = effectiveThinking(general, byModel[model], profile);
    const suppress = patch.suppress ?? current.suppressThinking;
    const chosen: ThinkingLevel = suppress ? "off" : (patch.level ?? current.thinkingLevel ?? "medium");
    // Die Stufe des Profils zu wählen heißt, ihm wieder zu folgen: der einzige Rückweg.
    if (chosen === profile) delete next[model]; else next[model] = chosen;
    return { general, byModel: next };
  }
  delete next[model];
  return {
    general: { suppressThinking: patch.suppress ?? general.suppressThinking, thinkingLevel: patch.level ?? general.thinkingLevel },
    byModel: next,
  };
}
