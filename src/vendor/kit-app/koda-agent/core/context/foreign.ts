// vendored from obsidian-kit@0.145.0, src/apps/koda-agent/core/context/foreign.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { isInFolder } from "../../../../kit/folder-scope";
import type { ContextAttachment } from "./types";

/** Geht mit dieser Frage Notiztext an das Modell, den Koda nicht selbst geschrieben hat? Volltext und Tabellen ausserhalb des
 *  Koda-Ordners zaehlen; blosse Verweise (Pfad, Kopfdaten) nicht. */
export function carriesForeignText(context: ContextAttachment | undefined, kodaFolder: string): boolean {
  return context?.items.some((i) => i.kind !== "pointer" && !isInFolder(i.path, kodaFolder, { ignoreCase: true })) ?? false;
}
