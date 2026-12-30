// vendored from obsidian-kit@0.174.0, src/apps/koda-agent/core/tools/folder-grant.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Schreibfreigaben aus zwei Quellen: was der Nutzer in diesem Gespräch freigegeben hat (nur im Speicher: ein neues oder geladenes Gespräch beginnt ohne) und was
 * dauerhaft in den Einstellungen steht (`stored`, je Abfrage frisch). Ein Ordner gilt samt Unterordnern, ganze Segmente, Groß/klein egal. Die Vault-Wurzel deckt nur
 * die Vault-Freigabe, Dateien, die Koda steuern (`isProtected`, je Pfad frisch geprüft), deckt keine. */

import { isInFolder } from "../../../../kit/folder-scope";
import { vaultDirname } from "../../../../kit/vault-path";

export interface StoredGrants { vault: boolean; folders: readonly string[] }

const NONE: StoredGrants = { vault: false, folders: [] };

export class FolderGrants {
  private readonly folders = new Set<string>();
  private vault = false;

  constructor(
    private readonly isProtected: (path: string) => boolean,
    private readonly changed: () => void = () => {},
    private readonly stored: () => StoredGrants = () => NONE,
  ) {}

  /** Darf für den Ordner dieser Datei eine Freigabe angeboten werden? */
  grantable(path: string): boolean {
    return vaultDirname(path) !== "" && !this.isProtected(path);
  }

  /** Darf mit dieser Datei der ganze Vault zur Freigabe angeboten werden? */
  vaultGrantable(path: string): boolean {
    return !this.isProtected(path);
  }

  allows(path: string): boolean {
    if (this.isProtected(path)) return false;
    const { vault, folders } = this.stored();
    if (this.vault || vault) return true;
    // Ein Eintrag, der auf nichts zeigt („“, „/“, „.“), enthält bei `isInFolder` nichts.
    return [...this.folders, ...folders].some((folder) => isInFolder(path, folder, { ignoreCase: true }));
  }

  grant(path: string): void {
    if (!this.grantable(path)) return;
    this.folders.add(vaultDirname(path));
    this.changed();
  }

  grantVault(): void {
    if (this.vault) return;
    this.vault = true;
    this.changed();
  }

  revoke(folder: string): void {
    if (this.folders.delete(folder)) this.changed();
  }

  revokeVault(): void {
    if (!this.vault) return;
    this.vault = false;
    this.changed();
  }

  clear(): void {
    this.folders.clear();
    this.vault = false;
  }

  /** Die Ordner dieses Gesprächs. */
  list(): string[] {
    return [...this.folders].sort();
  }

  /** Ist in diesem Gespräch der ganze Vault freigegeben? */
  vaultGranted(): boolean {
    return this.vault;
  }
}
