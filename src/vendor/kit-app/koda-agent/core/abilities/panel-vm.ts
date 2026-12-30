// vendored from obsidian-kit@0.174.0, src/apps/koda-agent/core/abilities/panel-vm.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* ViewModel des Tabs „Fähigkeiten“ (UI-STANDARD §4: DOM ist eine Funktion des Zustands). Pure — das Panel
 * (`src/obsidian/abilities-panel.ts`) zeichnet nur, was hier steht. */
import type { Skill } from "../skills/skill";
import { effectiveDisabledTools, effectiveSkillMode, overlayCount, type ProviderTools } from "./resolve";
import type { Arbeit, Overlay, SkillMode } from "./types";

export interface SkillRowVM { name: string; chars: number; mode: SkillMode; fromOverlay: boolean }
/** Ein Skill, der nicht geladen werden konnte — ausgegraut mit Grund, nicht verschwunden. */
export interface FailedSkillVM { name: string; reason: "no-description" | "read-error" }
export interface ToolRowVM { name: string; on: boolean; fromOverlay: boolean; /** Aus, weil `write_note` aus ist; der Schalter wirkt dann nicht. */ locked?: boolean }
export interface ProviderRowVM { id: string; total: number; enabled: number; on: boolean; fromOverlay: boolean }

export interface AbilitiesVM {
  /** Namen aller Arbeiten, sortiert. */
  arbeiten: string[];
  selected: string | null;
  /** Namen der wählbaren Rollen und die geltende. */
  roles: string[];
  role: string | null;
  /** Zahl der Abweichungen dieses Gespraechs gegenueber der Arbeit bzw. der Grundeinstellung. */
  changes: number;
  hints: string[];
  skills: SkillRowVM[];
  failed: FailedSkillVM[];
  /** Kodas eigene Werkzeuge, nach Name. */
  tools: ToolRowVM[];
  /** Fremde Plugins, nach Id. */
  providers: ProviderRowVM[];
  /** Der gemeinsame Wert je Gruppe für den Schalter „alle“; `null` = gemischt oder leer. */
  all: { skills: SkillMode | null; tools: boolean | null; providers: boolean | null; alles: boolean | null };
  /** Zeichen, die „ganz“ für alle Skills bräuchte. */
  allSkillChars: number;
  /** Der letzte Schalter „alle“ lässt sich zurücknehmen. */
  canUndo: boolean;
  /** Für dieses Gespräch zum Schreiben freigegebene Ordner. */
  grantedFolders: string[];
  /** In diesem Gespräch ist der ganze Vault freigegeben. */
  grantedVault: boolean;
  /** Die dauerhaften Freigaben aus den Einstellungen. */
  storedGrants: { vault: boolean; folders: string[] };
  /** Summe der Texte, die auf „ganz“ stehen. */
  pinnedChars: number;
  budgetChars: number;
}

export interface AbilitiesInput {
  skills: Skill[];
  failed: FailedSkillVM[];
  arbeiten: string[];
  /** Name der gewaehlten Arbeit, auch wenn die Datei fehlt (dann ist `arbeit` null und ein Hinweis erklaert es). */
  selected: string | null;
  arbeit: Arbeit | null;
  hints: string[];
  overlay: Overlay;
  roles?: readonly string[];
  role?: string | null;
  /** Das Gespräch weicht in der Rolle ab (zählt als Änderung). */
  roleChanged?: boolean;
  settingsDisabled: readonly string[];
  ownTools: readonly string[];
  providers: readonly ProviderTools[];
  budgetChars: number;
  canUndo?: boolean;
  grantedFolders?: readonly string[];
  grantedVault?: boolean;
  storedGrants?: { vault: boolean; folders: readonly string[] };
}

/** Der Wert, den alle tragen; `null` bei gemischten oder ohne Einträge. */
function common<V>(values: readonly V[]): V | null {
  const [first, ...rest] = values;
  return first !== undefined && rest.every((v) => v === first) ? first : null;
}

const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function abilitiesViewModel(i: AbilitiesInput): AbilitiesVM {
  const overlaySkills = Object.keys(i.overlay.skills).map((k) => k.toLowerCase());
  const skills = [...i.skills].sort((a, b) => byName(a.name, b.name)).map((s): SkillRowVM => ({
    name: s.name,
    chars: s.body.length,
    mode: effectiveSkillMode(s, i.arbeit, i.overlay),
    fromOverlay: overlaySkills.includes(s.name.toLowerCase()),
  }));
  const off = new Set(effectiveDisabledTools(i.settingsDisabled, i.ownTools, i.providers, i.arbeit, i.overlay));
  const tools = [...i.ownTools].sort(byName).map((name): ToolRowVM => ({
    name, on: !off.has(name), fromOverlay: name in i.overlay.werkzeuge, ...(name === "write_notes" && off.has("write_note") ? { locked: true } : {}),
  }));
  const providers = [...i.providers].sort((a, b) => byName(a.id, b.id)).map((p): ProviderRowVM => ({
    id: p.id,
    total: p.tools.length,
    enabled: p.tools.filter((n) => !off.has(n)).length,
    on: (i.overlay.anbieter[p.id] ?? i.arbeit?.anbieter[p.id]) !== "aus",
    fromOverlay: p.id in i.overlay.anbieter,
  }));
  const everyOn = common([...skills.map((s) => s.mode !== "aus"), ...tools.map((x) => x.on), ...providers.map((x) => x.on)]);
  return {
    all: { skills: common(skills.map((s) => s.mode)), tools: common(tools.map((x) => x.on)), providers: common(providers.map((x) => x.on)), alles: everyOn },
    allSkillChars: skills.reduce((sum, s) => sum + s.chars, 0),
    canUndo: i.canUndo === true,
    grantedFolders: [...(i.grantedFolders ?? [])],
    grantedVault: i.grantedVault === true,
    storedGrants: { vault: i.storedGrants?.vault === true, folders: [...(i.storedGrants?.folders ?? [])] },
    arbeiten: [...i.arbeiten].sort(byName),
    selected: i.selected,
    roles: [...(i.roles ?? [])].sort(byName),
    role: i.role ?? null,
    changes: overlayCount(i.overlay) + (i.roleChanged === true ? 1 : 0),
    hints: i.hints,
    skills,
    failed: [...i.failed].sort((a, b) => byName(a.name, b.name)),
    tools,
    providers,
    pinnedChars: skills.reduce((sum, s) => sum + (s.mode === "ganz" ? s.chars : 0), 0),
    budgetChars: i.budgetChars,
  };
}
