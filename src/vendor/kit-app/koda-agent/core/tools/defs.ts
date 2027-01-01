// vendored from obsidian-kit@0.177.0, src/apps/koda-agent/core/tools/defs.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { mountProviderTools, type MountedTools, type ProviderOffer } from "../../../../kit/tool-provider";

export interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export const TOOL_DEFS: ToolDef[] = [
  {
    name: "search_notes",
    description:
      "Search the vault by file name and full text. Returns matching note paths with a short snippet. Use before answering questions about the vault. Use list_notes instead when you need everything in a folder — search only finds literal matches and cannot tell you what a folder contains.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "One or two keywords, not a sentence (case-insensitive substring; the whole text must occur literally, so a question finds nothing)" },
        max_results: { type: "integer", description: "Maximum results, default 10" },
      },
      required: ["query"],
    },
  },
  {
    name: "read_note",
    description: "Read the full content of one note. Path must be vault-relative and end in .md, .base (a Bases view definition, YAML) or .canvas (a canvas, JSON).",
    parameters: {
      type: "object",
      properties: { path: { type: "string", description: "Vault-relative path, e.g. Projekte/Plan.md or Projekte/Overview.base" } },
      required: ["path"],
    },
  },
  {
    name: "list_notes",
    description:
      "List every note in a vault folder in ONE call, with the frontmatter fields you ask for. Use this whenever completeness matters — all tasks in a folder and their status, all notes of a project — instead of opening notes one by one or inferring the list from prose you read elsewhere. If the result is capped, the first line says so. Without recursive, the first lines also name the subfolders and how many notes each holds, including subfolders that hold no notes. To see how a folder is organised several levels deep — e.g. whether every project folder has the same subfolders — set depth instead of calling list_notes on each subfolder.",
    parameters: {
      type: "object",
      properties: {
        folder: { type: "string", description: "Vault-relative folder, e.g. Projekt/_Tasks. Empty string means the vault root." },
        recursive: { type: "boolean", description: "Include subfolders. Default false." },
        offset: { type: "integer", description: "Skip this many matching notes. A capped result names the value for the next page." },
        depth: {
          type: "integer",
          description: "Show the folder tree this many levels deep (folders only, each with its note count, empty folders included). Default 1 = only the direct subfolders. Try 2 or 3 first; a capped tree says so in the first line.",
        },
        fields: {
          type: "array",
          items: { type: "string" },
          description: "Frontmatter field names to show per note, e.g. [\"status\",\"priority\"]. Omit for paths only.",
        },
        where: {
          type: "array",
          items: { type: "object" },
          description: "Only list notes whose frontmatter matches ALL conditions, e.g. [{\"field\":\"status\",\"op\":\"=\",\"value\":\"offen\"}]. op is one of \"=\" (whole value; on a list one element), \"!=\", \"contains\" (substring), \"exists\", \"missing\" (the last two take no value). Case-insensitive. The count then covers the filtered notes only, and the subfolder and tree lines are left out.",
        },
      },
      required: ["folder"],
    },
  },
  {
    name: "get_workspace",
    description:
      "What the user is looking at right now: the active note with its properties, the full selection, the lines around the cursor, and every open tab. A user message may start with a short [Working context] block that summarises this; call get_workspace when you need the full selection, the cursor surroundings, or the complete tab list.",
    parameters: {
      type: "object",
      properties: {
        around_cursor: { type: "integer", description: "Lines of context above and below the cursor, default 20" },
      },
      required: [],
    },
  },
  {
    name: "open_note",
    description:
      "Open a note in the user's workspace so they see it. Only call this when the user explicitly asks you to open or show a note — never to browse, and not after every search. It changes nothing in the vault and asks nothing. Path ends in .md, .base or .canvas.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Vault-relative path, e.g. Projekte/Plan.md" },
        heading: { type: "string", description: "Optional heading in that note to jump to, without the leading #" },
      },
      required: ["path"],
    },
  },
  {
    name: "get_datetime",
    description:
      "The current date, weekday, local time and time zone. Call it whenever you need today's date or the time (file names, log entries, deadlines, \"tomorrow\"); never guess them.",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "load_skill",
    description:
      "Read the full instructions of a skill listed under \"## Skills\" as \"not loaded\". Call it when the task matches the skill's description, before you follow it.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "The skill's name exactly as listed under ## Skills" },
      },
      required: ["name"],
    },
  },
  {
    name: "edit_active_note",
    description:
      "Edit the note the user is working in: replace the current selection or insert at the cursor. Asks the user first outside the Koda folder, and always before replacing text in the memory note (Memory.md). Pass the path of the active note exactly as given in the working context; the call fails if another note became active or the selection changed since.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Vault-relative path of the active note, as shown in the working context" },
        // Kein `enum` hier — google/gemma-4-31b (Original-Template) scheitert an einem
        // String-enum im Tool-Schema mit HTTP 400 "Unknown test: sequence" (llm-setup
        // gemma-4-31b-tool-schema-bug.md). Die erlaubten Werte stehen deshalb nur in der
        // description; VaultTools.editActiveNote validiert sie selbst und meldet einen
        // falschen Wert als Tool-Ergebnis zurueck.
        mode: { type: "string", description: "One of replace_selection, insert_at_cursor. replace_selection needs a selection; insert_at_cursor inserts at the caret" },
        text: { type: "string", description: "The replacement or the text to insert" },
      },
      required: ["path", "mode", "text"],
    },
  },
  {
    name: "write_note",
    description:
      "Create, append to, or replace a Markdown note. Writing outside the Koda folder requires the user's approval, and so does replacing the memory note (Koda/Memory.md) - appending to it does not; a rejected write is reported back to you. "
      + "Also creates and replaces .base files (YAML) and .canvas files (JSON Canvas): pass the whole file, append works for .md only. Their structure is checked before writing and a broken file is not written; "
      + "read the skill obsidian-bases or json-canvas first if you have it. Adding a web address to such a file always asks the user.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Vault-relative path ending in .md, .base or .canvas" },
        content: { type: "string", description: "Markdown content to write" },
        // Kein `enum` (s. edit_active_note.mode oben) — die Werte stehen in der description,
        // write() in vault-tools.ts validiert sie.
        mode: {
          type: "string",
          description:
            "Required, one of create/append/replace. 'create' for a new note (fails if it exists), 'append' to add to the end of an existing note, 'replace' to overwrite it entirely. Prefer 'append' when adding to an existing note — 'replace' discards everything else in the file.",
        },
      },
      required: ["path", "content", "mode"],
    },
  },
  {
    name: "write_notes",
    description:
      "Create or append to several Markdown notes in one call, with ONE approval for all of them. Use this instead of repeated write_note calls. The user sees one list and can deselect single notes. "
      + "Only create and append; replace a note with write_note. The result reports every note with its path and frontmatter, or why it was not written.",
    parameters: {
      type: "object",
      properties: {
        notes: {
          type: "array",
          description: "Up to 50 notes",
          items: {
            type: "object",
            properties: {
              path: { type: "string", description: "Vault-relative path ending in .md" },
              content: { type: "string", description: "Markdown content to write" },
              mode: { type: "string", description: "One of create, append" },
            },
            required: ["path", "content", "mode"],
          },
        },
      },
      required: ["notes"],
    },
  },
  {
    name: "move_note",
    description:
      "Move or rename a Markdown note, .base or .canvas file; the extension stays. Obsidian updates the wikilinks in every note that "
      + "links to it, so links stay intact. Moving within the Koda folder is free, except moving or "
      + "renaming the memory note (Memory.md); anything else requires the user's approval. Fails if the source is missing or the target "
      + "path is already taken — it never overwrites.",
    parameters: {
      type: "object",
      properties: {
        source_path: { type: "string", description: "Vault-relative path of the note to move, ending in .md, .base or .canvas" },
        destination_path: {
          type: "string",
          description:
            "Vault-relative target path with the same extension as the source. Same folder with a different file name renames the file; "
            + "a different folder moves it. Missing folders are created.",
        },
      },
      required: ["source_path", "destination_path"],
    },
  },
  {
    name: "delete_note",
    description:
      "Move a Markdown note, .base or .canvas file to the trash. Always requires the user's approval, even inside "
      + "the Koda folder. The note goes to the vault's configured trash rather than being "
      + "erased, but notes linking to it will have broken links — prefer move_note into an "
      + "archive folder when the content might still be wanted.",
    parameters: {
      type: "object",
      properties: { path: { type: "string", description: "Vault-relative path ending in .md, .base or .canvas" } },
      required: ["path"],
    },
  },
  {
    name: "save_memory",
    description:
      "Append one learned fact, preference, or correction to Koda's persistent memory note. Use sparingly for durable knowledge, not conversation details.",
    parameters: {
      type: "object",
      properties: { text: { type: "string", description: "One concise memory line" } },
      required: ["text"],
    },
  },
  {
    name: "write_skill",
    description:
      "Create or replace one of your own skills — a named Markdown instruction that changes how you behave in future conversations. Always requires the user's approval, even though skills live in the Koda folder. Use this when the user teaches you a rule that should keep applying; use save_memory for facts instead. A skill contains only steps you can carry out with your own tools — no bash or python blocks as action steps, you cannot run them.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Short skill name, becomes the file name" },
        description: {
          type: "string",
          description: "One sentence describing what will be different from now on. Shown to the user for approval.",
        },
        body: { type: "string", description: "The instruction itself, in Markdown. Steps use only your own tools; no bash or python blocks as action steps." },
        // Kein `enum` (s. edit_active_note.mode oben) — writeSkill() in vault-tools.ts
        // validiert die Werte.
        mode: {
          type: "string",
          description: "Required, one of create/replace. 'create' for a new skill (fails if it exists), 'replace' to overwrite an existing one entirely.",
        },
      },
      required: ["name", "description", "body", "mode"],
    },
  },
];

/** Werkzeuge, die nichts ändern: nach ihnen darf ein Modellaufruf noch wiederholt werden (code-kit `AgentRecovery.isReadOnly`). Alles andere, auch jedes fremde Anbieter-Werkzeug, zählt als Schreiben. */
/** true: das angebotene Werkzeug dieses Namens verlangt kein Argument (manche Server schicken dann gar keinen Argument-Text). */
export function takesNoArguments(defs: readonly ToolDef[], name: string): boolean {
  const required = defs.find((d) => d.name === name)?.parameters.required;
  return defs.some((d) => d.name === name) && (!Array.isArray(required) || required.length === 0);
}

export const READ_ONLY_TOOL_NAMES: ReadonlySet<string> = new Set(["search_notes", "read_note", "list_notes", "get_workspace", "get_datetime", "load_skill", "read_image"]);

export function toWireTools(defs: ToolDef[]): unknown[] {
  return defs.map((d) => ({ type: "function", function: d }));
}

/** Bild ansehen — nur angeboten, wenn Koda ein Bild auch lesen KANN: das Modell sieht Bilder
 *  wahrscheinlich selbst, oder ein OCR-Anbieter (image-to-markdown) ist aktiv. Eigener Name
 *  statt `read_note` zu erweitern: `read_note` hat einen klaren Vertrag (Text), ein Bild ist
 *  etwas anderes, und ein Modell waehlt ein Werkzeug nach seinem Namen. */
const READ_IMAGE_DEF: ToolDef = {
  name: "read_image",
  description:
    "Look at one image in the vault (png, jpg, jpeg, gif or webp). Returns what the image shows — or, if the model cannot see images, the text recognised in it. Use it when the user mentions an image, a screenshot, a scan or a photo in the vault; read_note cannot open images.",
  parameters: {
    type: "object",
    properties: { path: { type: "string", description: "Vault-relative path of the image, e.g. Anhang/Rechnung.png" } },
    required: ["path"],
  },
};

/** Bild erzeugen — nur angeboten, wenn local-image-generator seinen Vertrag erfuellt. Der
 *  Nutzer bestaetigt VOR der Erzeugung (ausser im Koda-Ordner), weil eine Erzeugung Minuten
 *  Rechenzeit kostet und eine Datei in den Vault legt. */
const GENERATE_IMAGE_DEF: ToolDef = {
  name: "generate_image",
  description:
    "Generate an image from a text prompt and save it in the vault. Returns the vault path of the new image as an embed (![[path]]) — repeat that embed in your answer so the user sees the picture. Outside the Koda folder the user is asked first. Describe the picture in the prompt; do not ask for text in the image.",
  parameters: {
    type: "object",
    properties: {
      prompt: { type: "string", description: "What the image should show" },
      folder: { type: "string", description: "Vault-relative target folder. Optional; default is an images folder inside the Koda folder." },
    },
    required: ["prompt"],
  },
};

/** Die Werkzeugliste haengt am Zustand der Nachbarplugins UND an der Wahl des Nutzers und
 *  wird deshalb je Gespraech gebaut statt als Konstante ausgeliefert. Sie ist der einzige
 *  Ort, an dem sie entsteht — abgeschaltet heisst hier: nicht gesendet, das Modell erfaehrt
 *  nichts davon (Spec E3). Die Kopie ist Absicht: ein Aufrufer soll TOOL_DEFS nicht
 *  versehentlich veraendern koennen. */
export function toolDefs(opts: ToolSetOptions): ToolDef[] {
  return toolSet(opts).defs;
}

export interface ToolSetOptions {
  /** `read_image` anbieten: Vision wahrscheinlich ODER ein OCR-Anbieter da. */
  readImage?: boolean;
  /** `generate_image` anbieten: der Bildgenerierungs-Anbieter erfuellt seinen Vertrag. */
  generateImage?: boolean;
  disabled?: string[];
  descriptions?: Record<string, string>;
  /** Werkzeug-Anbieter (Spike 2026-09-25): was fremde Plugins ueber den Vertrag anbieten,
   *  in Lesereihenfolge. Fehlt das Feld, verhaelt sich Koda wie vor der Montage. */
  providers?: ProviderOffer[];
}

export interface ToolSet extends MountedTools {
  /** Die Namen aller Werkzeuge, die dieser Wirt selbst traegt — auch die gerade nicht
   *  gesendeten. Der Runner unterscheidet damit „abgeschaltet" von „nie meins". */
  hostNames: Set<string>;
}

/** Wirts-Werkzeuge plus montierte Anbieter-Werkzeuge als EINE Menge: Definitionen fuer den
 *  Draht, Routen fuer den Runner, Schreibkennzeichen fuer die Bestaetigung. Abschaltung und
 *  eigene Beschreibung des Nutzers gelten fuer beide Sorten gleich — der Schalter je
 *  Werkzeug ist die Feinsteuerung, mit der ein Anbieter mit vielen Werkzeugen ertraeglich
 *  bleibt. **Montiert statt handgeschrieben:** `related_notes` traegt Koda nicht mehr selbst,
 *  es kommt von vault-rag ueber den Anbieter-Vertrag (Faehigkeiten wandern zur Quelle). Die
 *  Route eines abgeschalteten Werkzeugs bleibt bekannt, damit ein halluzinierter Aufruf als
 *  „abgeschaltet" abgelehnt wird und nicht als „unbekannt". */
export function toolSet(opts: ToolSetOptions): ToolSet {
  const providers = opts.providers ?? [];
  const eigene = [
    ...TOOL_DEFS,
    ...(opts.readImage === true ? [READ_IMAGE_DEF] : []),
    ...(opts.generateImage === true ? [GENERATE_IMAGE_DEF] : []),
  ];
  const m = mountProviderTools(eigene, providers);
  const aus = new Set(opts.disabled ?? []);
  const eigen = opts.descriptions ?? {};
  const defs = m.defs
    .filter((d) => !aus.has(d.name))
    .map((d) => {
      const text = (eigen[d.name] ?? "").trim();
      return text === "" ? { ...d } : { ...d, description: text };
    });
  return { ...m, defs, hostNames: new Set(HOST_TOOL_NAMES) };
}

/** Alle Werkzeuge, die Koda selbst ausfuehrt — unabhaengig davon, ob sie gerade gesendet
 *  werden. Ein Name ausserhalb dieser Menge ist ein Anbieter-Werkzeug oder unbekannt. */
export const HOST_TOOL_NAMES: ReadonlySet<string> = new Set([...TOOL_DEFS, READ_IMAGE_DEF, GENERATE_IMAGE_DEF].map((d) => d.name));
