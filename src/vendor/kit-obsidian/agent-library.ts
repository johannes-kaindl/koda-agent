// vendored from obsidian-kit@0.173.1, src/obsidian/agent-library.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Liest Rollen und Skills der gemeinsamen Sammlung aus dem Vault (`pure/agent-library` trägt Ordner, Format und Schutz). */
import type { App, TFile } from "obsidian";
import {
  ROLES_SUBFOLDER, SHARED_SKILLS_SUBFOLDER, libraryBase, libraryEntryName, parseRole, parseSkill, type Role, type Skill,
} from "../kit/agent-library";
import { joinVaultPath } from "../kit/vault-path";

export interface LibraryFailure { kind: "role" | "skill"; name: string; reason: "no-description" | "no-text" | "read-error" }
/** `skillPaths`: Skill-Name (klein) auf die Datei, aus der der Eintrag in `skills` stammt; `rolePaths` ebenso für `roles`. Wer den Text einer Rolle an ein Modell gibt, braucht den Pfad
 *  für jede Prüfung, die nach Ordnern entscheidet (ausgeschlossene Ordner, Protokoll der berührten Notizen). */
export interface AgentLibrary { roles: Role[]; rolePaths: Map<string, string>; skills: Skill[]; skillPaths: Map<string, string>; failed: LibraryFailure[] }

/** `transform` bekommt jede Notiz vor dem Parsen (zum Beispiel, um den Text für ein Modell aufzubereiten). Rollen und Skills sind nach Namen sortiert. */
export async function readAgentLibrary(app: App, folder: string, options: { transform?: (path: string, raw: string) => string } = {}): Promise<AgentLibrary> {
  const base = libraryBase(folder);
  const roleDir = joinVaultPath(base, ROLES_SUBFOLDER);
  const skillDir = joinVaultPath(base, SHARED_SKILLS_SUBFOLDER);
  const out: AgentLibrary = { roles: [], rolePaths: new Map(), skills: [], skillPaths: new Map(), failed: [] };
  const read = async (file: TFile, kind: LibraryFailure["kind"], name: string): Promise<string | null> => {
    try {
      const raw = await app.vault.cachedRead(file);
      return options.transform === undefined ? raw : options.transform(file.path, raw);
    } catch {
      out.failed.push({ kind, name, reason: "read-error" });
      return null;
    }
  };
  for (const file of [...app.vault.getMarkdownFiles()].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const role = libraryEntryName(file.path, roleDir);
    if (role !== null) {
      const raw = await read(file, "role", role);
      if (raw === null) continue;
      const r = parseRole(role, raw);
      if (r.ok) {
        // Derselbe Name zweimal (Ordner nur in Groß/klein verschieden): Es gilt die erste eingeschaltete Datei, sonst die erste.
        const key = r.role.name.toLowerCase();
        const enabledBefore = out.roles.some((o) => o.enabled && o.name.toLowerCase() === key);
        if (!out.rolePaths.has(key) || (r.role.enabled && !enabledBefore)) out.rolePaths.set(key, file.path);
        out.roles.push(r.role);
      }
      else out.failed.push({ kind: "role", name: r.name, reason: r.reason });
      continue;
    }
    const skill = libraryEntryName(file.path, skillDir, { skillFolders: true });
    if (skill === null) continue;
    const raw = await read(file, "skill", skill);
    if (raw === null) continue;
    const s = parseSkill(skill, raw);
    if (s.ok) {
      // Derselbe Name zweimal (`x.md` und `x/SKILL.md`): die erste Datei gilt, für den Text wie für jedes Schreiben.
      const key = s.skill.name.toLowerCase();
      if (!out.skillPaths.has(key)) { out.skillPaths.set(key, file.path); out.skills.push(s.skill); }
    }
    else out.failed.push({ kind: "skill", name: s.name, reason: s.reason });
  }
  return out;
}
