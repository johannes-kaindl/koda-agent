// vendored from obsidian-kit@0.174.0, src/apps/koda-agent/core/tools/folder-grant.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Ordner, die der Nutzer in diesem Gespräch zum Anlegen und Anhängen freigegeben hat. Nur im Speicher: ein neues oder geladenes Gespräch beginnt ohne Freigaben.
 * Die Freigabe gilt genau für den Ordner (nicht für Unterordner), nie für die Vault-Wurzel und nie für Dateien, die Koda steuern (`isProtected`, je Pfad frisch geprüft). */

import { vaultDirname } from "../../../../kit/vault-path";

export class FolderGrants {
  private readonly folders = new Set<string>();

  constructor(private readonly isProtected: (path: string) => boolean, private readonly changed: () => void = () => {}) {}

  /** Darf für den Ordner dieser Datei eine Freigabe angeboten werden? */
  grantable(path: string): boolean {
    return vaultDirname(path) !== "" && !this.isProtected(path);
  }

  allows(path: string): boolean {
    return this.grantable(path) && this.folders.has(vaultDirname(path));
  }

  grant(path: string): void {
    if (!this.grantable(path)) return;
    this.folders.add(vaultDirname(path));
    this.changed();
  }

  revoke(folder: string): void {
    if (this.folders.delete(folder)) this.changed();
  }

  clear(): void {
    this.folders.clear();
  }

  list(): string[] {
    return [...this.folders].sort();
  }
}
