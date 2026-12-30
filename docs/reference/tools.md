---
plugin: koda-agent
bereich: reference
summary: "The model decides which tool to call while it answers; every call appears as a step in the chat."
---

# Tools and commands

## Koda's tools

The model decides which tool to call while it answers; every call appears as a step in the chat. Each tool can be switched off or reworded under **Settings → Koda → Agent → Model control → Tools** (see [Tune Koda for a smaller model](../how-to/model-control.md)).

"Asks first" means a dialog shows the change and nothing happens until you confirm. When text is replaced (a note, a skill, your selection), the dialog is **Review changes**: you accept, reject or comment on each change, and only what you accepted is written; with the setting **Review changes** on *In the note*, Koda writes the proposal into your note as change marks instead (never into skills, tasks, the memory or a note that a task takes along as context). Creating, appending, moving and deleting are confirmed as a whole. The dialogs for creating or appending a note and for moving also offer **Write and allow folder** (**Move and allow folder**; the folder with its subfolders) and **Whole vault for this conversation**: Koda then creates, replaces, moves, inserts into the active note and generates images there without asking, **replacing without a preview**. Deleting, files that steer Koda and new web addresses always ask, and so does replacing a note Koda has not read in this conversation or a selection the model has not been given. Commands run from the terminal use no permissions. Your permissions of the conversation are listed in the **Abilities** tab, where **Revoke** takes one back; a new or reopened conversation starts without any. The same permissions can be set permanently in the settings (**Write permissions**), for this vault. The **Koda folder** (setting, default `Koda`) is where Koda may write without asking.

| Tool | What it does | Asks first |
|---|---|---|
| `search_notes` | Searches note text for a term (case-insensitive), 10 results by default. With Vault Retrieval installed, it also returns matches by meaning, as a separate, labelled block: a literal hit proves a wording exists, a semantic one does not. | never |
| `read_note` | Reads one note in full: `.md`, `.base` (a Bases view, YAML) or `.canvas` (JSON). | never |
| `list_notes` | Lists the notes in a folder, optionally recursive, with the frontmatter fields asked for. A flat listing also names the subfolders with their note counts, empty folders included. `.base` and `.canvas` files, which Koda can read but which are not notes, appear on their own line ("Weitere lesbare Dateien") and as a count per subfolder, never in the note count. With `depth` 2 or 3 it shows the folder tree instead. A note named like its folder is marked as the folder note. Capped by **Maximum listed notes**; a capped list says so in its first line and names the `offset` for the next page. With `where` (field, operator `=`, `!=`, `contains`, `exists` or `missing`, value) only notes whose frontmatter matches all conditions are listed — for example all open tasks of one project in a single call; the count then covers the filtered notes and the first lines name the filter. | never |
| `get_workspace` | What you are looking at: the active note with its properties, the full selection, the lines around the cursor, every open tab. | never |
| `open_note` | Opens a note in your workspace, optionally at a heading. Koda is told to do this only when you ask it to open or show something. Changes nothing, so it never asks. | never |
| `get_datetime` | Today's date, weekday, local time and time zone. Koda also gets this line in every prompt (section `## Now`), so it does not invent dates; the tool is for asking again during a long conversation. | never |
| `read_image` | Looks at one image in the vault (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`). A model that sees images gets the picture with the result; otherwise Koda reads the text in it through Image to Markdown. Only offered when one of the two is possible. Above **Largest image Koda reads** it reads the text instead, or says the image is too large. | never |
| `generate_image` | Generates an image from a prompt through Local Image Generator and saves it in the vault (default `<Koda folder>/images`). Answers with an embed, so the image shows in the chat. Only offered while Local Image Generator is active. | outside the Koda folder, **before** generating |
| `related_notes` | Notes similar to a given note, from Vault Retrieval's index. **Not Koda's own tool:** Vault Retrieval offers it (see *Tools from other plugins* below), so it is only present while Vault Retrieval is active, and it stands in that plugin's group in the settings. | never |
| `write_note` | Creates, appends to or replaces a Markdown note, or creates or replaces a `.base` or `.canvas` file (see *Bases and Canvas files* below). Replacing opens **Review changes**. Creating a note whose file name already exists in another folder is refused and names the existing path, so short links stay unambiguous. Replacing a note that changed since Koda read it in this conversation is refused with the request to read it again. The name of a new note (and of a new folder in its path) goes through the file-name policy first (see *File names* below); the answer names the path that was written. | outside the Koda folder; replacing `<Koda folder>/Memory.md` (appending to it never asks) |
| `write_notes` | Creates or appends to up to 50 notes with **one** approval. The dialog lists every note with its path and content, each with a checkbox; **Write selected** writes only the ticked ones. The answer to the model reports each note with its path and properties, or why it was not written. It never replaces a note. Switched off together with `write_note`. | outside the Koda folder and the allowed folders |
| `edit_active_note` | Replaces the selection in the note you are working in, or inserts at the cursor. Fails if another note became active or the selection changed since the preview. | outside the Koda folder; replacing a selection in `<Koda folder>/Memory.md` |
| `move_note` | Moves or renames a note, `.base` or `.canvas` file (the extension stays); Obsidian updates the links pointing to it (with *Automatically update internal links* off it asks in its own dialog, and Koda waits for your answer there). Never overwrites. The new name goes through the file-name policy (see *File names* below). The dialog names both paths and how many notes link there; for `<Koda folder>/Memory.md` it also says that the memory is no longer read into the prompt. | outside the Koda folder; moving or renaming `<Koda folder>/Memory.md` |
| `delete_note` | Moves a note, `.base` or `.canvas` file to the vault's trash (as configured in Obsidian). The dialog warns how many links will break. | always |
| `save_memory` | Appends a dated line to `<Koda folder>/Memory.md`, which goes into every conversation. Once Koda has read your notes in the same run (a note outside the Koda folder, search hits, the workspace, an image, listed properties, another plugin’s tool, or full note text sent as context), it asks first; the same holds for every other write to `Memory.md` in that run. | after reading notes in the same run |
| `load_skill` | Reads the full instructions of a skill that is listed under `## Skills` with its description only. Skills with `pinned: true` are already in the prompt. A skill switched off in the settings, in the Abilities tab or in the task is refused. | never |
| `write_skill` | Creates or replaces a skill in `<Koda folder>/Skills/`. The skill name goes through the file-name policy (see *File names* below). | always |

## Bases and Canvas files

`write_note` takes a `.base` or `.canvas` path with `create` or `replace`; `append` is refused, so Koda reads the file and replaces it as a whole. Before the approval dialog, Koda checks the structure: a canvas must be valid JSON whose cards and edges are complete and point to existing cards, a base must be valid YAML with the expected shape. A file that fails is not written, and the model gets the reason with the line. Filter and formula expressions of a base are not checked, and Koda says so in its answer. A file card that points to nothing is reported, but does not stop the write.

Queries in the text cards of a canvas (Dataview and the like) are switched off, as they are in notes; what a card already had stays. A web address that the file did not contain before makes Koda ask, also in the Koda folder and in an allowed folder, and the dialog lists it. So does replacing a file that Koda has not read in this conversation, or could not read in full. A new `url` of a link card counts in any form. In a base, Koda also asks when a formula builds an image or HTML from parts (`image(`, `html(`), when a view newly loads images from a property (`image:`), and whenever the base has a **Koda context** view, because a task can take context from it. Change marks exist only in notes.

## Change marks Koda reads

A proposal you have not accepted does not steer Koda. Whenever note text goes to the model (`read_note`, `search_notes`, the working context including your selection and the lines around the cursor, skills, the memory), a Markdown note is read as if every open change mark were rejected: insertions are absent, deletions are still there, replacements show the old text. Comments and highlights stay as they are, and so does anything inside code or the frontmatter. This holds for CriticMarkup from any source, not only for Koda's proposals. Writing works on the note as it stands in the file, so open marks are not lost when Koda appends or revises.

One limit inside the Koda folder: where Koda writes there without asking, it replaces the text as it reads it, so open change marks in that file can disappear without a dialog. The run keeps the previous version of the file.

Notes you added to the context in the chat count like the notes of a task: a replacement in one of them is always reviewed before writing, never left in the note as open marks.

## Saved runs

Before every write with its own note tools Koda saves the previous state, with or without a question, inside and outside the Koda folder. **Restore a run** (command, or the button in the chat) lists these writes and brings one back; images from `generate_image` and what tools of other plugins write are not in that list. **Versions of this file** shows the earlier states of the active note. Older runs are thinned out: Koda keeps the newest run, today's newest six, the oldest run of each of the last 7 days, 4 weeks and 6 months, and in addition the newest 20 deletions and the newest 30 runs that touched a note outside the Koda folder, so frequent memory entries do not push those out. A write that changed nothing leaves no run. Moving a note back restores the note itself; Obsidian rewrites the links to it again: they stay valid, their spelling may not be the one before. With Obsidian's setting *Automatically update internal links* off, Obsidian asks about the links in its own dialog, both when moving and when moving back. A file that is not valid UTF-8 cannot be saved first, so Koda does not move, delete or overwrite it.

## File names

A name Koda invents for a **new** note, a new folder in its path, the name of a skill or the target of `move_note` goes through a file-name policy before anything is written, and the dialog shows the cleaned path. Notes and folders that already exist keep their names, and so does the source of a move. If the plugin *Filename Sanitizer* is active, its policy decides; without it Koda applies the default rules of the obsidian-kit library: `: ` becomes ` — `, `:`, `\`, `/` and `|` become `-`, `?`, `<` and `>` go, `*` becomes `_`, `"` becomes `'`, `#` and `^` become a space, `[` and `]` become `(` and `)`; control characters and spaces or dots at the edge of the name go, a name is at most 255 bytes long, and an empty one becomes `Untitled`. When the name changed, the answer to the model says so, so it knows the path to use next. If the cleaned name is already taken, the write is refused as before ("exists already").

## Tools from other plugins

Other Obsidian plugins can offer Koda their tools. Koda looks for them each time it sends a question and adds them next to its own. A plugin tool with the same name as one of Koda's own never replaces it, and Koda no longer carries a copy of what another plugin owns: `related_notes` comes from Vault Retrieval only. When a plugin tool wants to write, it asks through Koda's dialog **Koda wants to write through another plugin**, which names the affected paths. Whether and when it asks is up to the providing plugin; Koda only supplies the dialog.

Under **Settings → Koda → Agent → Model control → Tools** these tools stand in their own group "From the plugin …", with the same switch and description field as Koda's own. If a write would also affect something outside the vault (a calendar server, an invitation by mail), the dialog lists it under "Outside the vault". A plugin that does not follow the tool contract is not offered; the list says why, see [Troubleshooting](../how-to/troubleshooting.md#the-tools-of-another-plugin-are-missing-from-the-tool-list).

### Crews through Vault Crews

When *Vault Crews* is active in a version that offers its plugin API, Koda gets two tools, in the group "From the plugin vault-crews": `list_crews` (the crews of the vault and what each may write) and `run_crew` (start one, optionally with notes to hand over). Before a run starts, Koda's dialog **Koda wants to write through another plugin** names every path the crew can touch; nothing is written until you allow it. What a crew may write comes from its crew file and the Vault Crews settings alone. Koda waits for the run to end. Cancelling the conversation does not stop a crew; use the Vault Crews command **Abort current run**. If a crew puts its actions up for approval, you approve them in the Vault Crews sidebar.

### Tasks through TaskNotes

When the plugin *TaskNotes* is active, Koda adds five tools for its tasks, in the group "From the plugin tasknotes": `tasknotes_list` (path, title, status, priority and due date of up to 50 tasks, with the total in the first line; filter by `status`, title `text`, `include_done`), `tasknotes_create`, `tasknotes_update` (only the named fields change), `tasknotes_complete` and `tasknotes_delete`. Koda keeps no task list of its own: every call goes to TaskNotes' in-app interface, so folder, file name, field mapping, default values and the trash setting are TaskNotes' own. Status and priority must be values TaskNotes knows (the tool descriptions list them; Koda rejects anything else before asking, because TaskNotes itself would write an unknown status into the task). Read the content of a task with `read_note` on the path from the list. The four writing tools ask first in the dialog **Koda wants to write through another plugin**, one question per call, and `tasknotes_delete` always asks (TaskNotes moves the file to the trash your vault is set to use). Without TaskNotes the tools do not exist, and nothing else in Koda changes. Each tool can be switched off in the tool list like any other.

## Commands

All commands appear in the command palette with the prefix **Koda:**. None has a default hotkey; assign one under **Settings → Hotkeys**.

| Command | What it does |
|---|---|
| Open chat | Opens the sidebar (also the dog icon in the ribbon). |
| Start new chat | Starts a new conversation. With **Past chats** off it asks first and the old conversation is gone; with it on it files the conversation and says so. Only while the sidebar is open. |
| Open past chats… | Opens the list of filed conversations; a click restores one. Only while the sidebar is open and **Past chats** is on. |
| Toggle thinking | Switches thinking on or off, like **Off** in the thinking dropdown of the model row; it comes back at the level you chose, and a notice names the new level. Needs the open sidebar; says so if the model has no thinking setting or always thinks. |
| Restore a run | Lists the writes Koda saved and brings one back. Files changed since are not ticked by default. |
| Versions of this file | Shows the saved states of the active note and restores one. |
| Review the changes in this note | Opens the list of change marks in the note, to accept, reject or comment on each. |
| Set context mode to Off / Workspace / Note / All tabs / Vault | Sets the context mode for the next question. Vault needs Vault Retrieval. |
| Ask about the selection | Opens the sidebar with the cursor in the input; switches the mode from Off to Workspace so the selection goes along. Also in the editor's right-click menu as **Ask Koda**, when text is selected. |
| Show Chat tab / Show Context tab / Show Abilities tab | Switches the sidebar tab. |
| Add the active note to the context / Add a note to the context… / Add a folder to the context… | Adds notes to the context by hand (see [Choose what goes along with a question](../how-to/working-context.md)). |
| Edit the last message | Like the pencil under your last message: the chat ends before it and its text goes back into the input. Only while a message of yours is in the chat and nothing is running. |
| Reset the context selection | Brings back everything you left out and clears what you added by hand, like **Reset selection** in the Context tab. Only when there is something to reset. |
| Save changes to the task | Writes the current state into the picked task, like **Save** in the Abilities tab. Only while a task is picked. |
| Save as a new task… | Opens the sidebar if needed and asks for the name of a new task. |
| Use the Base view as context | Takes over the **Koda context** view shown in the most recently used tab, like **Use as context** at its top. Only while such a view has rows. |
