import { isInFolder } from "../../vendor/kit/folder-scope";
import type { ContextAttachment } from "./types";

/** Geht mit dieser Frage Notiztext an das Modell, den Koda nicht selbst geschrieben hat? Volltext und Tabellen ausserhalb des
 *  Koda-Ordners zaehlen; blosse Verweise (Pfad, Kopfdaten) nicht. */
export function carriesForeignText(context: ContextAttachment | undefined, kodaFolder: string): boolean {
  return context?.items.some((i) => i.kind !== "pointer" && !isInFolder(i.path, kodaFolder, { ignoreCase: true })) ?? false;
}
