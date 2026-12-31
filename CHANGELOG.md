# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (without a `v` prefix).

## [Unreleased]

### Added

- A list of folders that stay in your network (setting, empty by default). Notes from them are only sent to endpoints on this device or in your own network; for any other endpoint Koda leaves them out of the context, the history and the tools, and says what it left out. Text recognition, image description and the search of other plugins do not follow this list.
- The list also follows renamed folders (old and new name stay listed), covers notes named by tools of other plugins (in their arguments, data or error texts) and is checked again before every request of a run. The setting marks a folder that does not exist.

### Changed

- The German interface calls a saved profile „Arbeitsprofil“ instead of „Arbeit“ (tab, commands, settings, messages). The frontmatter key `koda: arbeit` and the folder `Arbeiten/` are unchanged; English keeps “task”.

### Fixed

- Context choices in past chats follow renames made before a restart (the last 500 renames are kept).
- Images, PDF, HTML and other files without text go into the context as their path with a short hint, not as raw bytes, and no longer use up the places for linked notes. Plain text such as `.tex`, `.org`, `.log`, `.xml` and source code still goes in as text; only image formats `read_image` accepts point to it.
- A newly saved profile is selected and found right away, instead of being reported as not found.

## [0.52.0] — 2026-12-30

### Changed

- **Write and allow folder** now covers more: the folder with its subfolders, and also replacing, moving, inserting into the note you are in and generating images there, not only creating and appending. Deleting, files that steer Koda and new web addresses still ask.

### Added

- Write permissions for the whole vault: **Whole vault for this conversation** in the approval dialog (also when moving), and permanently under **Settings → Koda → Write permissions** as a switch and a folder list, both off by default. The **Abilities** tab shows what is allowed. A replaced note Koda has not read in this conversation still asks.

- Koda writes Bases and Canvas files: `write_note` creates or replaces `.base` and `.canvas`, `move_note` and `delete_note` take them too. The structure is checked before the approval dialog, a broken file is not written, and new web addresses are named in the dialog, also in the Koda folder. Filter and formula expressions of a base are not checked. Koda also asks before it replaces such a file it has not read in this conversation, and before it writes a base that newly loads images from a property or has a **Koda context** view.

## [0.51.0] — 2026-12-30

### Changed

- Past chats are now kept by default: Koda keeps the last 50 conversations in `Koda/Chats`. The files hold your questions and the answers, so the content of conversations is written to your vault. A setting already stored on your vault stays as it is, also 0; a value that cannot be read still means off. **Chats to keep** (0 turns it off) is under **Settings → Koda → Storage → Past chats**.
- Your context choices now hold across more situations, until you change them yourself.
- If a left-out file is moved outside Obsidian, a note with the same name that appears since stays out until you put it back. A note you pinned yourself stays in.
- Pinned notes and the rows of a base follow when a note or folder is renamed or moved in Obsidian.
- A left-out row of a base is shown greyed out in the **Context** tab, so you can put it back. **Ask about the selection** puts the note in front and its selection back in. Adding a single note by hand puts it back in, adding a folder leaves your choices as they are. **Reset selection** and **New chat** reset them.
- With **Keep context choices** off, clearing the input also drops the notes that came back with that question; undo brings them back.
- The origin of a handed-over text follows the passage while you shorten it, rearrange its lines or write around it, also after **Edit** and a restart. A cut across two handed-over texts carries the notes of both.
- Waiting questions are stored with their text and context choices and come back after a restart, each pane with its own. **Edit** saves the question as a draft before taking it out of the conversation, and text handed over meanwhile stands behind it. A question that could not be sent returns to its pane.
- If a run cannot be written to disk, Koda writes the whole conversation again with the next question. After an interrupted write of the draft or the conversation, Koda takes the version before.

## [0.50.0] — 2026-12-30

### Added

- New tool `write_notes` creates or appends to up to 50 notes with one approval. The list shows path and content of every note, and each one can be deselected. It is off while `write_note` is off.
- The approval for a new or appended note can allow its folder for the current conversation. The tab “Abilities” lists the allowed folders and revokes them there. Subfolders, the vault root and files that steer Koda are never covered; replacing, moving and deleting still ask.
- In the tab “Abilities” you can switch all skills, all tools, all plugins or everything at once for the current conversation, and take it back with “Undo”. Switching everything on also turns on tools that are switched off in the settings, for this conversation; writing still asks.
- Model profiles of the LLM Endpoint Manager apply in Koda: sampling values, thinking level, context window and answer length. For a model whose profile sets one of these, it wins over Koda's general setting. The description of “Context window” says when the value in use comes from a profile or from the server. A thinking level you pick for a model whose profile sets one is remembered for that model (new key `thinkingByModel` in `data.json`).
- New row “Copy into model profile”: copies your own context window and chosen thinking level into the profile of the current model. It appears only with a manager version that has profiles and once there is a value of your own.
- A long `list_notes` result names the `offset` for the next page. The command line action `list` takes `offset=`.
- The text of an answer in the sidebar can be selected and copied.

### Changed

- Replacing a note that changed since Koda read it stops and asks Koda to read it again. Until now text added in between could be lost.
- With an endpoint chosen in the LLM Endpoint Manager, Koda never switches to another one. If it is switched off, deleted, has no key or does not answer, nothing is sent: your question goes back to the input, and the message names the endpoint and the reason. With “Automatic” and with Koda's own endpoint list, the next reachable one still takes over.
- A model that has loaded a smaller context window than you set is used with the smaller size automatically; a notice says so once. The button “Use …” in that notice is gone, and your stored value stays.
- Text from a model, a server or an imported file that Koda writes into a new note stays text: queries and commands in it are not run, and the approval dialog says so. At rare places an invisible character (U+2060) is added. A change between `<%` and `%>` is reviewed before writing.
- An API key in the endpoint list belongs to the server it was entered for. If you change an entry to another server, the row says so and offers “Use it here too”. Keys that are set up already keep working.
- If `data.json` is damaged, Koda does not start with default settings any more. A notice offers to start over (the damaged file is renamed, not deleted), and Koda starts by itself once a readable version arrives. Every save is read back, and a notice says so if it did not reach the file.
- Messages about requests that were not sent or stopped (key over plain http, redirect, CORS, certificate, timeout, server off) are German sentences in a German interface.

### Fixed

- A change to a note counts as written only when it is saved. If saving fails, for example on a full disk, Koda says that the text is in the open note but not saved.
- Writing into a note you are working in loses nothing: unsaved typing, a Canvas card or page preview, a second pane or window, the table cell you type in, numbered lines and the cursor in a property are respected. A note that is not saved as UTF-8 is not changed.
- If you switch to another pane while Koda waits for your confirmation, it inserts at the cursor only in the right note.
- Your question appears in the conversation and is saved before Koda looks for an endpoint. A question that could not be sent is still in the input after a restart (kept in `sessions/draft.json` in the plugin folder until it is sent), with its pinned notes. “Edit” brings back the notes and bases of exactly that question, and keeps what you type meanwhile.
- Past chats: before Koda reports a chat as saved it checks the file, a full archive no longer removes the chat you open, a chat you deleted is not written again, and “Edit” with a full disk loses no answers.
- Text handed over from another plugin: the line with model and endpoint stays until you send it, and a question carries only the notes of the texts it still contains.
- *Allow unencrypted on the home network* now also applies to questions and summaries, not only to the connection test.
- The context mode “Vault” stays when Vault Retrieval is still waiting for its settings at start.
- A note cut in the middle of an emoji no longer makes the request fail with HTTP 400.
- Tools without required fields, such as the date and time, also run when the model server sends no arguments at all.
- A note with many links puts at most five linked notes with their text into the working context and names how many others there are.
- When the saved endpoint is gone, the model row says so instead of showing its internal ID.
- Deciding single changes in a note: what your text and the accepted text form together stays text, and the colours of insertions and deletions have more contrast.

### Security

- LLM Lab no longer records text from an excluded folder in three more cases (a role or skill that is no longer selected, a renamed role or moved memory note, a base added as a table).
- Error messages no longer repeat a server address with its user name or password, and a request with a key accepts `http` and `https` addresses only.
- More kinds of credentials are replaced before a message is sent. HTML and styles in an answer are only rendered when they are sure to load nothing from outside.
- The question before Koda creates or changes a TaskNotes task shows the values in quotes and makes invisible characters and doubled spaces in a path visible.

## [0.49.1] — 2026-12-25

### Fixed

- When Koda edits the open note, it now waits until the note has finished loading and saving. Before, if you switched to another note at that moment, one of the two notes could lose text or end up with text of the other, and Koda could report success although nothing was written. If the note is no longer open for editing, Koda writes nothing and says why, and its answer contains the text.
- In reading view, Koda no longer edits the open note and says so before it asks you.

## [0.49.0] — 2026-12-25

### Added

- When Koda writes a crew or agent file, Vault Crews checks it, and Koda sees what is wrong together with an example of the structure. Without Vault Crews, or with an older version of it, nothing changes.
- The **Context** tab has a **History** section with the turns of the conversation: leave a turn out, replace its answer with your own text, or restore it. The saved conversation keeps every turn.
- An answer that hits the token limit before any text appears is asked again once with a larger budget (LM Studio, Open WebUI).
- A plugin API that lets another plugin hand a conversation over to Koda: it lands in the input field with the model and endpoint named above it; nothing is sent until you send it.
- CLI actions `search`, `context-remove`, `context-folder`, `context-reset`, `context-depth` and `task-choose`.
- Choose a role per conversation, per task (`rolle:`) or as the default. Skills from the shared folder are offered next to Koda's own; Koda asks before writing into that folder.
- A notice appears when the model thinks although thinking is off.

### Changed

- The command **Open chat** is now called **Open sidebar**; a hotkey you set for it keeps working.
- Past chats that go beyond **Chats to keep**, or that you delete, now follow Obsidian's setting **Deleted files** (system trash, `.trash` folder or permanent). Before, they were deleted for good.
- The settings page now shows all areas on one page with a jump menu at the top. The new row **Settings layout** under **Appearance** switches back to **Subpages** or to **Single page**.
- The line that unfolds the thinking of an answer has more contrast and is easier to tap on phones, and the copy buttons are larger.
- Every round of a run is written to the conversation as it happens, so a restart in the middle keeps what Koda already did.

### Fixed

- **Past chats** keeps one file per chat across restarts. Before, every restart started a second file for the same chat; those counted towards **Chats to keep** and pushed out older chats. Files that already exist twice stay as they are.
- A chat file that was edited by hand, continued on another device or has not fully arrived through sync is never overwritten; the chat goes on in a new file. A renamed file in the folder is found again.
- While **New chat** or opening a past chat is still writing, Koda takes no question; the text stays in the input field. Before, the question could end up in the wrong chat or disappear.
- If the old chat cannot be cleared, for example because the disk is full, a notice says why and the chat stays.
- Long dialog titles no longer run under the close button. On phones, a dropdown with long entries no longer makes the settings page scroll sideways.
- A past chat whose title the disk refuses as a file name is saved under its date and time instead of not at all.
- When Koda replaces text in a note that mixes Windows and Unix line endings, unchanged lines at its start and end keep theirs. Before, the whole note was changed to Windows line endings.
- Koda now writes a plain hyphen and a plain space where the model uses a non-breaking hyphen or a narrow no-break space. Characters already in the note and link targets stay as they are.
- Notes that Koda found by searching or listing, that went along as context or were open in the workspace, or that came up earlier in the conversation now count for the folder exclusion of LLM Lab.
- Stored versions of a file follow a rename or move.

### Security

- Requests to a model server no longer follow a redirect to another address. Before, your text and the API key could be sent on to that address. A server entered as `http://` that redirects to `https://` is now refused: enter the `https://` address.
- On phones and tablets, the status check and the model list of a server with an API key now need CORS on the server too, as the chat already did. A chat request that gets redirected ends with an error there, with or without a key: enter the final address.
- Koda now also tells LLM Lab the paths of the notes in the system prompt (skills, role, memory), so a folder you excluded there covers them too. With **Strict folder exclusion** off they count only if no other note was involved; an older LLM Lab ignores them.
- Koda now also replaces passwords it recognizes (in an address, behind a label such as `password:`, in a `curl` command) and more kinds of API keys (for example from Google, Hugging Face, Groq, xAI and GitLab) with placeholders before a message is sent.
- The question before Koda creates or changes a TaskNotes task now shows the values it will write; before, it showed only the title or the names of the fields.
- An endpoint address that contains a user, a password or a key is no longer saved when you enter it; put the key into the API key field. An address you saved earlier stays and shows a warning.

### Known limits

- If you switch to another note at the very moment Koda writes into the open note, one of the two notes can, in rare cases, lose text or end up with text of the other. Let Koda finish writing before you switch. Earlier versions behave the same; the next update is meant to fix it.

## [0.48.3] — 2026-12-23

### Changed

- Requires Obsidian 1.16.2 or later.

### Fixed

- Docs: say that a tool lent by another plugin can reach outside the vault, and that saved previous states cover Koda's own note tools.

## [0.48.2] — 2026-12-23

### Changed

- The line of a finished tool step in the chat names the outcome, the tool and its target, for example `✓ write_note: Tasks/This week.md`. Before, it showed German text in an English interface. Unfold the step to read the full result.
- When the chosen endpoint is switched off, deleted or without its key and nothing steps in for it, the model row shows the reason instead of "Automatic".
- The plugin description says what the write rule is: Koda asks before writing outside its own folder.

### Fixed

- Docs: which writes can be restored, and that tools of other plugins decide themselves when they ask.

## [0.48.1] — 2026-12-22

### Changed

- README: context tab screenshot updated.

## [0.48.0] — 2026-12-22

### Added

- Command line actions `read`, `skill-read`, `workspace` and `datetime`.

### Changed

- LLM Lab records now include request parameters and tool calls with their results; folders excluded in LLM Lab stay excluded for tool results too.

### Fixed

- Disabling or updating the plugin now stops a running answer; no further requests, writes or new dialogs follow.
- If saving fails, "Review changes" keeps the previous mode.

## [0.47.1] — 2026-12-17

### Security

- Security: the endpoint key is only sent over https, to this device, or when the endpoint is allowed in the LLM Endpoint Manager.

### Fixed

- Stopping a run now also ends a move_note call waiting on Obsidian's Update-links dialog (and reports the real state).
- A new Memory.md gets its header in the interface language.
- A tool call skipped by Stop now gets an error result in the history.

## [0.47.0] — 2026-12-13

### Changed

- Settings with many steps (tool rounds, list rows, image size, context limits and others) and **Chats to keep** are number fields instead of sliders, and their descriptions name the allowed range.
- With an empty Koda folder, saving a memory asks first: `Memory.md` in the vault root is then one of your own files.
- Internal: shared library updated to obsidian-kit 0.151.0 and code-kit 0.124.0.

### Fixed

- Vision, the thinking switch and request parameters follow the model family, so model aliases work.
- The **Review changes**, link and chat-history settings show the stored value after closing and reopening the settings.
- **Stop** also closes the open confirmation dialogs for image generation and for tools of other plugins.

## [0.46.0] — 2026-12-11

### Added

- The help row in the settings has a new **Request a feature** button.

### Fixed

- Hitting the tool-round limit shows a short note instead of an empty reply.

### Security

- API keys still stored as plain text in data.json are moved to secret storage when the plugin loads, also with the Endpoint Manager.

## [0.45.1] — 2026-12-10

### Changed

- Links in answers, source and context chips and the open-note tool open notes the same way: Ctrl- or Cmd-click opens a new tab.
- Change review shows invisible and direction-changing characters, so a change cannot hide in them.
- Internal: shared library updated to obsidian-kit 0.145.0 and code-kit 0.120.0.

### Fixed

- Pressing **Stop** while a confirmation dialog is open no longer lets anything be written. This also applies to tools provided by other plugins (such as TaskNotes) and to image generation.
- The move dialog says when Obsidian itself will ask about updating links.
- Context notes added in the chat now count like configured context notes: Koda's changes to them are reviewed before anything is written.
- Opening a link to a note that does not exist says so and no longer creates an empty note.
- The context window check works with Claude.
- Restoring an earlier state keeps the byte order mark of a note, and restoring from the version list only overwrites the state you were shown.

## [0.45.0] — 2026-12-08

### Changed

- **Settings are split into pages:** **Settings → Koda** now shows the Help row and seven pages: Agent, Chat, Context, Storage, Appearance, Connection and Advanced. The Connection entry carries a warning while no endpoint is set up.
- **The language setting is gone:** Koda follows Obsidian's language, in the interface and in the prompt. A stored choice (Deutsch or English) is dropped on the first start.
- **Open sidebar on startup** (page Appearance) keeps your choice: it is stored under a new name (`openSidebarOnStartup`) and taken over on the first start. Going back to 0.44.1 afterwards turns the option off.
- The response timeout is now a number field named **Timeout** on the Connection page instead of a slider in steps of 30; the range (30–900 seconds) and the stored value are unchanged.
- Internal: shared library updated to obsidian-kit 0.137.1 and code-kit 0.115.0.

## [0.44.1] — 2026-12-08

### Changed

- The project’s type settings now match the ones the automated community store review uses, so the review no longer reports unnecessary type assertions. The plugin’s code and behaviour are unchanged from 0.44.0.

## [0.44.0] — 2026-12-05

### Added

- **Review changes one by one:** when Koda replaces a note, a skill or your selection, **Review changes** shows every change: accept some, reject or comment on others, or send the proposal back for revision. Creating, appending, moving and deleting still ask as a whole.
- **Review in the note:** the setting **Review changes** offers *Before writing* (default) or *In the note*. In the note, Koda writes its proposal as change marks that you accept or reject there; files that steer Koda (skills, tasks, memory and the notes a task takes along as context) are always reviewed before writing.
- **Saved runs:** before every write Koda keeps the previous state, also for writes inside its own folder. **Restore a run** (and the button in the chat) undoes a write, **Versions of this file** shows earlier states of the active note.
- **Input settings:** **Input position** (bottom or top) and **Enter sends**. The defaults keep the previous behaviour.

### Security

- **A proposal you have not accepted does not steer Koda:** note text with open change marks (CriticMarkup) reaches the model as if the changes were rejected, whether through a tool, the working context, a skill or the memory. Versions 0.1.0 to 0.43.0 passed such text to the model as written.

### Fixed

- **Data loss:** if something else changed a note or skill while the dialog for replacing it was open (sync, another plugin, an external editor), accepting overwrote that change. Koda now refuses the write. Affects versions 0.1.0 to 0.43.0.

### Changed

- **Toggle thinking** now comes from the shared library and announces the new level; the command ID stays, so keyboard shortcuts keep working.
- Koda no longer moves, deletes or overwrites a note that is not valid UTF-8, because its previous state cannot be saved first.
- Saved runs are thinned out over time (today's newest six, then one per day, week and month); the newest 20 deletions and the newest 30 runs on notes outside the Koda folder stay in any case. A write that changed nothing leaves no run.
- Internal restructuring: the code of the plugin now lives in the shared library (obsidian-kit 0.131.0, code-kit 0.109.0) and is copied into the plugin.

## [0.43.0] — 2026-12-05

### Added

- **Commands at the Obsidian command line:** `koda-agent:status`, `koda-agent:prompt` (the instructions Koda would send), `koda-agent:list` (the notes of a folder with frontmatter fields), `koda-agent:context-mode` and `koda-agent:context-add` (both with `dry-run`). No command writes into the vault or asks a model; see [Command line](README.md#command-line).

### Changed

- Updated the shared building blocks (obsidian-kit 0.126.0, code-kit 0.105.0). The guards for rendered answers are hardened: an element with more than 1,000 attributes is removed together with its content, and a part of an answer that cannot be checked is discarded instead of being shown.

## [0.42.0] — 2026-12-02

### Security

- **Koda asks before writing to its memory once it has read your notes in the same run** (`save_memory`, and any other write to `Memory.md`), so an instruction hidden in a note cannot silently enter every future conversation. Without reading, remembering stays as before.

### Added

- **Run a crew from the chat:** with a Vault Crews version that offers its plugin API, Koda can list your crews and run one after you confirm the paths it may touch. See [Crews through Vault Crews](docs/reference/tools.md#crews-through-vault-crews).
- **Your own messages can be copied and sent again:** under each one are a copy button and a pencil (**Edit and send again**, also the command **Edit the last message**). The chat ends before that message and its text returns to the input; Koda asks first when answers would be removed. With past chats on, the old state stays filed.
- Commands for actions that so far only had a button: **Reset the context selection**, **Save changes to the task**, **Save as a new task…** and **Use the Base view as context**.

### Fixed

- **Replacing a selection keeps the line breaks around it.** The blank line after a replaced block no longer disappears, so the following text does not run into a table or list; the preview shows exactly what is written.
- **Questions and answers are in the same size as the rest of the sidebar** (the small interface font of the shared chat window); headings and paragraph spacing inside answers are tightened.
- After the sidebar moves (phone: drawer to tab), the context preview follows the unsent text again.
- **Unreadable endpoint entries in the saved settings are reported** instead of disappearing without a word, and Koda no longer saves the settings on its own while such entries are present.
- **Damaged entries of a stored conversation are no longer dropped silently:** Koda loads the rest and says how many entries it skipped, at start and when a past conversation is opened. A write cut off mid-line no longer takes the next message with it.

### Changed

- **Koda needs Obsidian 1.15.1 or newer** (the current public release). The settings page is drawn from the declarative settings definitions only; the old fallback for older apps is gone.
- Kit pins move to obsidian-kit 0.116.0 and code-kit 0.97.0.
- Changes under the Koda folder (tasks and skills) are collected for a moment (300 ms) and read once instead of once per file, using the shared folder watcher.
- `list_notes` recognises a folder note with the shared case folding, so a note whose name differs from its folder only as `ß`/`SS` (or `ſ`/`s`) is marked as a folder note too.

## [0.41.0] — 2026-12-01

### Fixed

- **"Save as new task" never replaces a task another writer creates at the same moment** (shared `createNote` with `ifExists: "reject"`, obsidian-kit 0.115.0): the name is reserved while the note is created; a name taken in between is reported instead of overwritten.

### Changed

- Command names without a prefix before a colon: "Add the active note to the context", "Add a note to the context…", "Add a folder to the context…", "Set context mode to …".
- The name dialog for a new task is the shared text dialog (the reason for a rejected name stays in the dialog), and "Add a folder" uses the shared fuzzy folder picker.
- Sizes in the context panel and the compaction note use the shared byte format (base 1000).
- The language follows the shared `initPluginLanguage` (an explicit choice wins; if Obsidian's language cannot be read, the current one stays).
- The model bar shows the reason for its warning as a line below the bar (obsidian-kit 0.115.0); on phones the chat keeps clear of the floating navigation bar also without a home bar.

## [0.40.0] — 2026-11-25

### Changed

- **The “Instructions for Koda” row is the shared system prompt row of the library (obsidian-kit 0.110.0, lifted from this row).** Same behaviour as before (empty means the shipped version, “Edit shipped prompt”, copy, warnings), with one difference: resetting puts your own instructions into the clipboard first and only empties the field when that worked, so they are never lost. The placeholders `{{sprache}}` and `{{ordner}}` are listed under the description.
- Missing parent folders for files Koda writes are created by the shared folder creation of the library; a folder that cannot be created now shows its error instead of a later, vaguer one.
- Kit pins move to obsidian-kit 0.111.0 and code-kit 0.91.1.

## [0.39.1] — 2026-11-24

### Fixed
- **A skill description in the form of a time (`14:55`, `1:30:00`) is written quoted.** Obsidian can read a bare time in front matter as a number; the shared library now quotes it, so `write_skill` keeps the description as text.
- The folder for the session files is created together with any missing parent folder (the shared folder creation of the library).

### Changed
- Shared library updated (obsidian-kit 0.108.0, code-kit 0.88.0); the hub tab bar styles gain the rules for the overflow menu.

## [0.39.0] — 2026-11-24

### Added

- **A model that cannot see images now gets a description of the picture.** When Image to Markdown (0.35.0 or newer) is active, `read_image` asks it to describe the image before it falls back to text recognition; the result names its source and says the picture came as a description. The same route serves an image above the size limit and the swap after a server rejects a picture. Older plugin versions behave as before (text recognition only).

## [0.38.1] — 2026-11-19

### Changed

- **Two commands drop the plugin name from their names (UI-STANDARD §11).** The palette shows "Koda: Open chat" and "Koda: Ask about the selection" instead of "Koda: Open Koda" and "Koda: Ask Koda about the selection" (German: "Chat öffnen", "Zur Markierung fragen"); the ribbon tooltip of the dog icon now reads "Open chat". The command ids stay, so bound hotkeys keep working.

### Fixed

- **A very long run of spaces or blank lines no longer freezes Obsidian for seconds.** Five places read such a run quadratically: the property overview of `list_notes` (a note property with tens of thousands of blanks), the `remember` and skill-description tools (text from the model), the memory file when a line is appended, and the folder placeholder in the rules text. A run of 50,000 characters took about two seconds and the time grew with the square of the length; it is now linear.

- **Credentials that stand directly behind a word or underscore character are now redacted as well.** Before a message goes to the model (and into the llm-lab log), `key_sk-proj-…`, `my_AKIA…` and `x_Bearer …` are blanked like the same credential on its own; previously they went out in clear text.

## [0.38.0] — 2026-11-18

### Added

- **Koda can read, create, change, complete and delete tasks through TaskNotes.** With the plugin TaskNotes active, five tools appear (`tasknotes_list`, `tasknotes_create`, `tasknotes_update`, `tasknotes_complete`, `tasknotes_delete`); each writing call asks first, deleting always. Koda uses TaskNotes' own interface, so its folder, file names and field mapping apply. Without TaskNotes nothing changes.

### Changed

- **The API key field in the endpoint list reads "API key (optional)"** like the other plugins; the old placeholder was cut off in the narrow field. The hint to leave it empty for a local server moved into the description of the endpoint list.

## [0.37.1] — 2026-11-15

### Fixed

- **The error dialog "A JavaScript error occurred in the main process" no longer appears when a reply or a note holds an `iframe` that points at an `app:`, relative or `file:` address.** The guard in the Markdown renderer leaves a removed `iframe`, `frame`, `object` or `embed` as an empty, hidden shell for 250 ms before it takes it out (kit update to obsidian-kit 0.92.0 and code-kit 0.73.0). Nothing is visible; a driver check straight after the guard that expects no `iframe` waits 250 ms.

## [0.37.0] — 2026-11-14

### Fixed

- **A reply that is still running when Koda moves to a tab now shows what was already written.** On a phone or tablet Koda moves from the drawer to a tab in the main area when you open it; until now the new view showed the running reply only from its next piece on (the beginning appeared when the reply ended). The text and thinking written so far are now drawn into the new view at once.

### Changed

- **The copy button under an answer now comes from the shared library** (obsidian-kit 0.89.0, `createCopyButton`) instead of a copy inside Koda. Looks and behaves the same (check mark for a moment, short notice, 44 px touch target on a phone); the timer of the check mark is now cleaned up when the view closes or the log is redrawn. **If you restyle the button with a CSS snippet:** the class `koda-copy` is still on the button, but Koda's own look rules for it are gone; they now sit on `okit-copy-button` (colour, padding, check-mark colour, the phone touch area). A snippet that targets `.koda-copy` keeps matching, but one that relied on Koda's rules being there should name `.okit-copy-button` too.
- **With the LLM Endpoint Manager, the model row lists the models of every endpoint, grouped by endpoint** (obsidian-kit 0.87.0). Until now the row showed only the endpoint Koda was using and you went to the manager's settings to switch. Now **Automatic** is on top, each endpoint is a group of its own with its default and its models, and **Manage endpoints …** at the end opens the manager. Picking a model under another endpoint sets that endpoint and that model for Koda only; a group whose endpoint does not answer stays, with a greyed-out *not reachable* entry; a saved choice whose endpoint was switched off or deleted shows **Automatic** with a warning sign and keeps the saved choice untouched. The row also follows changes by itself, in the manager and in Koda's settings. The row and the model choice name and bind the endpoint the manager actually uses (not the first enabled one when that one does not answer); a model choice made while the chosen endpoint is switched off or deleted now applies to the endpoint picked automatically instead of staying on the dead one. For an endpoint the manager knows no model list for, Koda asks the manager. Without the manager, or with "Take endpoints from the LLM Endpoint Manager" off, the row stays a flat list as before.
- **Kit: the pieces of the shared library for the model row moved to obsidian-kit 0.89.0 and code-kit 0.68.0 (single pins, the rest stays).** The model row (`model-bar`, `model-bar-strings`, `thinking-control`), the copy button, the redline and, as they need it, `sampling-profiles` (code-kit 0.40.0 → 0.68.0) and `error-message`. What reaches you through `sampling-profiles`: a model that cannot be turned off and sends `minimal` for off (gpt-oss) now has that level under its own name in the kit's tables (Koda keeps gpt-oss locked at "always on", so nothing changes in the dropdown), a stored `minimal` goes to other local models as `low`, the Claude rows of the table are measured against the API (their output limit now known for more models), and a non-streaming request at the top levels reserves what `high` reserves (Koda streams, no change). The container width at which the thinking dropdown shrinks to its sign moved from 260 to 340 px.
- **The word-level changes in the confirmation dialog read better on dark themes.** The inserted words are mixed slightly lighter against the text colour so they keep the contrast of 4.5 to 1 on the editor background and on the side-bar background (obsidian-kit 0.89.0, `REDLINE_CSS`). Koda does not colour by author, so the six author colours that the same update adjusts do not appear here.

## [0.36.2] — 2026-11-14

### Security

- **Links and forms in model answers are now cut harder.** The link guard of the shared library (obsidian-kit 0.88.0, code-kit 0.68.0) removes event-handler attributes (`on*`) from every element of an answer, and `form`, `formaction`, `ping`, `commandfor`/`popovertarget` and `label for` as well; a model answer can no longer submit a form or fire a script-like attribute. Only the four guard modules moved to the new version, the rest of the shared library stays where it was. The GUI smoke has new checks that measure this in the real window.

## [0.36.1] — 2026-11-12

### Fixed

- **An unsent message and the status line survive Koda moving to a tab.** On a phone or tablet Koda moves from the drawer to a tab in the main area when you open it; the text you had typed in the input field was lost on the way, and a reply that was still running showed no activity in the new view until its next step. The text now comes along and the status line shows the running reply at once.
- **A folder typed with a trailing slash or a backslash is found.** `list_notes` and the folder suggestions compared folder names with plain Unicode normalisation only; they now use the kit's shared folder comparison, so `Bücher/` or `Bücher\Tief` lead to the same folder as `Bücher`.

## [0.36.0] — 2026-11-11

### Added

- **A copy button under every finished answer.** One click puts the answer's Markdown source on the clipboard, the icon turns into a check mark for a moment, and a short notice confirms it. The button is always visible (there is no hover on a phone) and has a 44 px touch target there.

### Changed

- **File names that the model invents are cleaned before they are written.** A new note, a new folder in its path, the new name in `move_note` and the name of a skill written with `write_skill` go through the file-name policy (obsidian-kit `safeFileName`, 0.82.2): `Plan: Q1?.md` becomes `Plan — Q1.md` (a colon used to fail with an error from Obsidian; a skill name used to lose such characters, `Plan: Q1` became `Plan Q1`), `[` `]` `#` and `^` no longer end up in a name where they break links, and the confirmation dialog shows the cleaned path. If the plugin *Filename Sanitizer* is active, its policy decides; without it the default rules apply. Existing notes and folders keep their names, and the answer to the model names the path that was written. See *File names* in the tools reference.
- **Deletions and insertions in the confirmation preview are easier to read.** The strike-through (removed) and underline (added) text in the diff of a write or move now mixes its accent colour with the theme's text colour (orange and blue), which reaches a contrast of at least 4.5 : 1 in the default theme, Field Report and Kuro, light and dark (the raw accent colours measured 2.9 to 4.2 : 1 in four of the twelve cases). Only the redline module and its CSS were taken from obsidian-kit 0.80.4; the rest of the kit pin stays.

### Fixed

- **The plugin no longer carries a regular expression that Safari before 16.4 cannot parse.** The e-mail redaction rule (`redact`, code-kit 0.60.0) matches the same addresses without a lookbehind, so the plugin loads on older iPhones and iPads. The slash menu in the input field (`textarea-suggest`, obsidian-kit 0.80.3) takes its position from CSS custom properties instead of direct style assignments (store lint 0.5.0); it looks and behaves the same.

## [0.35.0] — 2026-11-03

### Changed

- **On a phone or tablet, Koda opens as a tab in the main area instead of the side drawer.** Under the drawer, Obsidian's own tab picker hangs, and the chat ended about 155 px above the keyboard; in the main area it reaches down to the edge of the device (decided 2026-11-02, all mobile devices). On the desktop Koda still opens in the right sidebar and an open chat stays where it is. If the saved layout still holds Koda in the drawer, the next opening on a phone or tablet moves it to the main area (the drawer view is closed; the conversation, the chosen work and the context live in the plugin and stay).
- **On a phone the status line ("Context 30 % used", the chosen work) shows only while an answer is running or when the warning applies.** In the idle state it cost about 1.3 lines of the conversation. The side effect: with the keyboard closed the context usage is not shown on a phone until the warning shows up; a tablet and the desktop keep the line.
- **No empty area between *Send* and the keyboard on a phone.** Obsidian counts the keyboard twice (it shrinks the app container and sets `--safe-area-inset-bottom` to the keyboard height), which left about 215 px of empty space at the iPhone; the kit now sets the bottom spacing of the chat once (`markChatHost`, obsidian-kit 0.76.1), and the floating navigation bar does not cover the bottom row of buttons. Measured in the emulation of the device (390 × 844, keyboard 336 px): empty area 116 px → 8 px, the conversation grows from 4.2 to 6.2 lines.
- **The thinking levels in the model row start with a sign** (obsidian-kit 0.76.0): `○ Off`, `▂ Low`, `▄ Medium`, `▆ High`, `▇ Very high`, `█ Max`, and `● Always on` for a model that always thinks. In the narrow row only the sign stays, so the model name keeps its room; the list and the spoken label still carry the full name. Below 260 px of width the thinking icon stays visible now (before it was hidden).
- Kit: obsidian-kit 0.74.0 → 0.77.0 (through 0.75.0, 0.76.0 and 0.76.1; 0.77.0 brings `openChatLeaf`, which decides where Koda opens; code-kit stays 0.40.0). What reaches you is listed above. Also in these releases and without effect for Koda: `block-writer` (0.75.0), `askChoice` and the status indicator (0.76.0, Koda vendors neither), the larger touch area of the copy buttons and the hidden *Past chats* button at a retention of 0 (both belong to the kit's chat window, which Koda does not use; Koda's own buttons already behave so), and the row "Level picker in chat" in the request section, which Koda never showed (the smoke checks that it stays absent).

## [0.34.0] — 2026-11-01

### Added

- **Past chats.** Koda can keep finished conversations in the vault: one `.json` file per conversation in a folder of your choice (default `Koda/Chats`), listed by **Open past chats…** (command, and the clock icon next to *New chat*), searchable by title. A click restores the conversation, including its task and what you changed for it; **Shift+Enter** saves it as a note, **Alt+Enter** deletes it (final, no trash). **Settings → Past chats** has the folder and how many conversations to keep (0–500). **It is off by default (0):** with it off, *New chat* asks first and the discarded conversation is gone. With it on, *New chat* files the conversation, clears the window and says so, without asking; each answer (also a stopped one or an error) is filed as it ends. Lowering the number deletes the surplus at the next save; deleting in the dialog is final. Not measured: whether Obsidian Sync carries the `.json` files.
- **You choose the thinking level.** The model row offers the levels of the model (Claude low to max, a local model off / low / medium / high), and the level you pick is the one that is sent: to Claude as the effort, to other endpoints as `reasoning_effort` (a stored *very high* or *max* is sent as *high* to a local model). Until you pick one, nothing changes on the wire. *Off* keeps your level, and it comes back when you switch thinking on again. Models that always think (gpt-oss) stay locked on *Always on*. **The setting *Suppress thinking* stays** and still decides on or off; the new `thinkingLevel` only says which level is sent while thinking is on (so with *Suppress thinking* on, a stored level is not sent), and nothing is migrated.

### Changed

- **The chat row is rebuilt after obsidian-kit 0.74.0.** The header with the plus button is gone. *New chat* is a pen icon under the input (greyed out while the conversation is empty and while an answer runs), *Past chats* sits next to it (only when the history is on), the model row moved down into the same block, and *Send* is replaced by *Stop* while an answer runs. The commands are called **Start new chat** and **Open past chats…** (Deutsch: *Neues Gespräch beginnen*, *Vergangene Chats öffnen…*) and appear only while the sidebar is open.
- **Compact input on a short window.** Below 640 px of window height (a phone with the keyboard open) and from 20 em of chat width, *Send* moves next to the input and *New chat*, *Past chats* and the model row sit in one row below it. On a phone at 390 × 508 px the answer area grows from 0.8 to 3.3 lines. The mode dropdown (Workspace / Vault / Off) does not fit in that row and is hidden there; the mode stays in the Context tab and in the commands. On the desktop at the usual window height nothing moves.
- **Bigger touch targets on a phone:** *New chat*, *Past chats* and *Reload models* are 44 × 44 px (before: *Reload* 30 × 26 px).
- **The model row has no visible label any more,** the name is in the spoken label of the dropdown. The dropdown's tooltip shows the full model name. Where the kit knows no levels for a model (no recognised model family and a server that is not LM Studio or Open WebUI), there is no thinking control in the row; **Suppress thinking** in the settings still switches thinking on and off.
- **Claude: *off* sends the model's default effort** (code-kit 0.39.0, decided 2026-10-27), as the model row now shows: Claude cannot switch thinking off, so a stored *off* used to send *low*. With the default setting (*Suppress thinking* on) Claude answers think more, take longer and cost more until you lower the level in the model row. Sampling values are not sent to Claude by Koda, so the removal of `temperature`, `top_p` and `top_k` for Opus 4.6, Sonnet 4.6 and Opus 4.5 changes nothing here.
- Kit: obsidian-kit 0.72.0 → 0.74.0 and code-kit 0.38.0 → 0.40.0 (through 0.39.0). What reaches you is listed above. Also in these releases and without effect for Koda: `anthropic-wire` now comes from code-kit (the vendored copy is replaced, same behaviour), `detectEol` reads every CRLF as CRLF, the kit's own chat window, the `live-indexer` fixes (Koda has no index), the extra Claude texts for Claude over Open WebUI (Koda speaks the Messages API). `MODEL_BAR_CSS`, `THINKING_CONTROL_CSS` and the new `CHAT_ARCHIVE_CSS` are copied into `styles.css`.
- **The old `sessions/archive.jsonl` is not written any more.** Before, *New chat* appended the discarded conversation to it, with no way to open it. The file stays where it is (nothing is deleted or imported: it has no separators, so it cannot be split into conversations); delete it if you do not need it.

## [0.33.0] — 2026-10-26

### Added

- **The confirmation for moving or renaming `Memory.md` now says what follows:** the memory is no longer read into the prompt. Before, the dialog named the two paths and the number of notes that link there, and nothing about the file being special. The line "From now on:" (in German "Künftig:") stands below the paths; any other move or rename shows no such line.

### Changed

- Kit: obsidian-kit 0.71.0 → 0.72.0 and code-kit 0.37.5 → 0.38.0 (through 0.37.6). What reaches you:
  - **The thinking button of a model where *off* cannot be reached (Claude) names one reason:** its spoken name and tooltip read *Thinking: lowest level. Thinking can't be fully turned off here …* and no longer add "this model probably always thinks" next to it (the sentence was doubled, with a double full stop). With the button on, and for models without that reason (deepseek-r1, qwq), the hint stays.
  - **A cut link in a chat answer looks like text:** a link whose target was removed (`javascript:`, `data:`, `file:`, `app:`, `obsidian://` while it is off) kept the colour, underline, pointer and arrow of a link and did nothing; now it shows as plain text. Links with a target are unchanged. The kit's rule only covers the answer while it streams (`.okit-stream-body`); Koda adds the same two rules for the finished text in the history of the conversation (`.koda-assistant`), where the cut links were still drawn as links (measured in the renderer: 6 of 6 before, 0 of 6 after).
  - No effect for Koda: the cancel of a full re-index in code-kit's `live-indexer` (Koda has no index), `anthropic-wire` moving to code-kit (Koda keeps vendoring it from obsidian-kit), the new source texts in the `claude` sampling profile (no value changed), the comment in `link-guard`, the clearer border of the question in the kit's chat window (Koda has its own chat), `onRefreshed` and the steadier time-limit tests of the kit.

## [0.32.1] — 2026-10-25

### Fixed

- **The hint "this model probably always thinks — turning it off likely has no effect" is back** (obsidian-kit 0.71.0; 0.32.0 dropped it when the button moved into the model row). It stands in the tooltip and the spoken name of the button, with the button on or off, for the models that the name guess of the kit flags (deepseek-r1, qwq, magistral, glm-z1 and, by the same guess, Claude). The button stays operable and switches as before; for a model that really always thinks (gpt-oss) the button is locked and says *always on* without the "probably". For Claude and gemma 4 on LM Studio in the *off* state the name carries both reasons: *lowest level* and the hint.
- **The locked thinking button (*Thinking: always on*) is easier to read:** its text had a contrast of 1.8 : 1 on a light and 2.3 : 1 on a dark theme (opacity 0.4) and looked like "not available"; now 4.4 : 1 and 5.5 : 1 (kit 0.71.0, measured by Koda in 0.32.0). It is still clearly not operable (no pointer, no hover effect).

### Changed

- Kit: obsidian-kit 0.70.1 → 0.71.0 (code-kit stays 0.37.5). What reaches you: the hint and the locked button above (the kit's `THINKING_CONTROL_CSS` is copied again into `styles.css`). New in the kit and not used by Koda: `onRefreshed` on the model row and `listStyle: "block"` in `patchFrontmatter`.

## [0.32.0] — 2026-10-25

### Changed

- **The thinking button moves into the model row** (obsidian-kit 0.70.1). It is the kit's button now and sits next to the model dropdown; the header of the sidebar keeps only *New chat*. It switches the same setting as before (*Suppress thinking*), and the command *Toggle thinking* is still there. What you will notice:
  - For a model that always thinks (gpt-oss) the button is locked and reads *Thinking: always on* (in German *Denken: immer an*); a click or the command changes nothing, as before.
  - Where *off* cannot be reached (Claude, gemma 4 on LM Studio) the button reads *Thinking: lowest level* instead of *Thinking: off*: that is what arrives there (Claude lowers the effort, gemma 4 on LM Studio thinks at the level *low*, measured by the kit).
  - The button is locked while an answer is running, like the dropdown (the old button in the header was not).
  - German labels now read *Denken: an* and *Denken: aus* (before *Thinking: an/aus*), so that they match the kit's text for the locked state.
  - The hint "this model probably always thinks — turning it off likely has no effect" (a guess from the model name, for example deepseek-r1 and qwq) is gone: the kit's button has no place for a hint on the *on* state. The button is not wrong without it; it still switches the setting.
- Kit: obsidian-kit 0.70.0 → 0.70.1 (code-kit stays 0.37.5). What reaches you: the `locked` field of the thinking button (above). Besides that the kit's lint now checks the vendored copy of code-kit, and a `resolve()` called from `onResolved` no longer loops when it runs synchronously; Koda does neither.

## [0.31.0] — 2026-10-25

### Added

- **A model row above the conversation** (obsidian-kit 0.70.0): the model of the active endpoint in a dropdown, *Automatic* (the endpoint's default or the row's own model), and a reload button for the list. A choice goes where the settings put it: into the row of the endpoint that is being used, with the Endpoint Manager into its choice, so the dropdown and the settings show the same thing (a change in either is picked up by the other). The row is locked while an answer is being written. The thinking button stays in the header: the kit's thinking control has no state for models that always think (gpt-oss), where Koda's button is locked.
- **A settings group "Links and images in answers" with two switches, both off:** "Allow obsidian:// links" and "Show local images from the vault".

### Fixed

- **Links in a finished answer are guarded like those in a streaming one.** The history is redrawn when an answer ends, and that drawing bypassed the guard: a link to a `file:`, `app:` or `obsidian://` target was clickable there although the stream had already cut it. All four dangerous schemes (`javascript:`, `data:`, `file:`, `app:`) are now cut in both places, `obsidian://` unless you allow it. A wikilink like `[[javascript:alert(1)]]` no longer opens anything when clicked; an ordinary internal link does as before.

### Changed

- Kit: obsidian-kit 0.67.1 → 0.70.0 and code-kit 0.36.0 → 0.37.5. What reaches you: the link guard above (a cut link still looks like a link but does nothing; the icon of a callout and the copy button of a code block stay); the model row (it needs `model-bar`, `model-bar-strings` and `link-guard`, and its CSS in `styles.css`); the thinking control of the kit and its CSS are vendored but not used yet. Not used by Koda and without effect: the Anthropic branch of `model-context` (Koda has its own check since 0.28.0), `fetchEndpointContext` with a provider, `withThinkingLevel`, the chat window and its names, `restoreContent: "json"`, `installTabRefreshOnOpen`, `summarizeList`, `stampsSnapshot`.
- **Moving or renaming the memory note `Memory.md` now asks first.** Before, `move_note` was free when both ends were inside the Koda folder, so Koda could move its own memory out of the place the prompt reads it from without anyone being asked. Replacing its text asked already (0.30.0); adding a line still does not. A move *to* `Koda/Memory.md` onto a free place stays free, and so does a file called `Memory.md` in a subfolder (it is not read).

## [0.30.0] — 2026-10-24

### Changed

- **The write boundary also holds for paths it cannot read (code-kit 0.36.0):** a path with a `..` segment or a NUL byte now counts as inside every folder when Koda decides whether `Skills/` and `Arbeiten/` ask first (`Koda/Skills/../x.md` asks from that side as well). Nothing changes for you: such a path already asked, because it never lay in the free zone `<Koda folder>/`; the two checks now agree.
- **The endpoint list knows the role "used for search — does not write"** (obsidian-kit 0.67.0, code-kit 0.36.0): the settings list has a text for it in English and German. Koda marks no row as search-only (it has no search of its own), so you will not see it; it is there so that a re-vendored kit cannot show "Standby — position undefined".
- **`list_notes` counts the notes below each folder in one pass** (`countInFolders`, code-kit 0.36.0), in the folder line and in the folder tree (`depth`). The numbers stay the same, with one difference: a path with a `..` segment or a NUL byte is counted in no folder (before, the text decided and `a/../b` counted as inside `a`). In an Obsidian vault such a path does not occur, so you will not see a change.
- **`search_notes` says what was empty when the semantic side did not run.** With no full-text hit and a failed semantic search the result used to read "Keine Treffer." with the reason in brackets below; it now reads "Keine Volltext-Treffer. Die semantische Suche lief nicht: …" (no index, endpoint not reachable, note not in the index) or, when paused, "Keine Volltext-Treffer. Die semantische Suche ist pausiert — …". With full-text hits and a failed semantic search the result is unchanged. The tool description now tells the model to search for one or two keywords, not a sentence, since the whole text must occur literally.
- **Replacing the memory note asks first; adding a line stays free.** `write_note` with `mode: "replace"` on `<Koda folder>/Memory.md` and `edit_active_note` replacing a selection in it now open the confirmation dialog (with a line diff), because a replace throws away what Koda has learned about you. `save_memory`, `write_note` with `append` and `insert_at_cursor` are unchanged. The path is read like the protected `Skills/` folder (`memory.md`, `Memory.md ` and `Memory.md.` count; `Memory.md.bak` does not). Not covered on purpose: creating a `Memory.md` that does not exist yet, and moving or renaming it.
- **Fixed in the tool descriptions and the reference:** `edit_active_note` was documented as "always asks"; it asks outside the Koda folder (and, as above, for replacing in `Memory.md`), like `write_note`.
- Kit: obsidian-kit 0.66.1 → 0.67.1 (also brings the model bar, the `image-crop` module, a darker backdrop for `CropModal`, `critic-editor` fixes and a store-CSS lint in the kit's gate, none of which Koda uses yet) and code-kit 0.34.0 → 0.36.0 (also brings `parseNumeric` and `countInFolders`).

## [0.29.0] — 2026-10-23

### Added

- **Bases view "Koda context".** A base can show a view of the type *Koda context*: **Use as context** stores a snapshot of its rows with the time it was taken, handed over as a **table**, as **notes** (in full text) or **both** (option *Hand over as*). The table goes along in every mode except Off, the notes in the modes that send full text; both share the context budget and a table is cut by whole rows. The Context tab has a **Bases** section with one chip per snapshot (the × removes it), and snapshots are kept with the conversation. Missing values arrive empty, never as the word "null".
- **A task can take a base along:** `base: "<path>.base#<view>"` in the task. Picking the task (and **New chat** with the task picked) checks the file and the view, opens the base and takes the rows over by itself; a missing file or view, or a view of another type, is named in the Abilities tab and nothing is opened. Koda never writes to a base file.
- **Settings → Model control → Instructions for Koda: edit and copy.** **Edit the shipped version** puts the shipped rule block into the empty field so you change it instead of writing a new one; the copy button copies the instructions that apply (to keep your version before overwriting it); the dialog **Show active instructions** has a **Copy** button for the whole prompt. A text you load and leave unchanged, or type back unchanged, is still stored as "the shipped version applies", so later improvements reach you.

### Changed

- **The confirmation dialog for replacing a note shows the change as a redline** (obsidian-kit 0.64.0 `renderRedline`): removed lines are struck through and orange, added lines underlined and blue, unchanged lines plain; a screen reader hears "removed" or "added" in front of a changed line. Before, added and removed lines differed by a green or red background (and only the removed ones were struck through) — unreadable with red-green colour blindness. The form now carries the kind of change, the colour is only an extra.
- **The three-position switch for skills (off · description · full)** is the kit's segmented control (obsidian-kit 0.65.0): the arrow keys pick and focus the neighbour, Home and End jump to the first and last position, and the chosen button is semibold with an underline and a lighter surface, not only coloured.
- **The thinking block under a finished reply** is built by the kit (`buildReasoningBlock`, obsidian-kit 0.65.0) instead of a copy inside Koda; same look, same copy button, still collapsed.
- Kit: obsidian-kit 0.63.0 → 0.66.1 (also brings the chat window, `CropModal`, `critic-editor` folding and `version-list` fixes for narrow sidebars, none of which Koda uses).
- **`related_notes` now comes from Vault Retrieval only.** Koda no longer carries its own copy of the tool: it is offered by the plugin that owns the index, shows up in that plugin's group in **Settings → Model control → Tools** and no longer produces the warning "its tool “related_notes” is not offered to Koda — Koda has a tool with that name itself". Without Vault Retrieval there is no `related_notes` (as before), and the greyed-out "needs the vault-rag plugin" row is gone. Vault Retrieval offers the tool while it is active, also before the index is built (the tool then answers "no index available"). One message is less specific than Koda's own was: for a note in the index that is not indexed yet, Vault Retrieval does not tell "only front matter, nothing to index" from "the indexer will catch up, try again".
- **The write boundary for `Skills/` and `Arbeiten/` comes from the kit (code-kit 0.33.0):** a path that the strictest file system would put into one of the two folders still asks first — `Skills `, `Skills.`, `Skills:x`, a long s or a Kelvin sign in the name — and so does a name made only of dots or blanks in between (`Koda/.../Skills`). The free zone `<Koda folder>/` is still read the way the path is written, the narrower reading.
- **Claude is recognised as a model that reads images by the kit's name guess (code-kit 0.33.0),** not by a special case for the Anthropic transport; local models that only carry the word "claude" in their name (a distill, a fork) keep no image reading. The thinking button on Claude Sonnet 5, Opus 4.7 and newer, Haiku 5 and Fable says up front that turning it off will likely do nothing (the kit's guess, since thinking cannot be switched off there).
- Kit: code-kit 0.31.0 → 0.34.0 (also brings `chat-history`, `crop`, the Diachronic modules and `markdown-table`, none of which Koda uses yet).

## [0.28.0] — 2026-10-21

### Added

- **Claude (Anthropic API) through the LLM Endpoint Manager.** **Settings → Take endpoints from the LLM Endpoint Manager** (off by default, only shown when the manager is installed): the endpoint, API key and model then come from the manager, with an **Endpoint** and **Model** choice, **Add Koda's endpoints to the manager** and a named reason when the manager has nothing usable (no endpoint, endpoint gone, switched off, key missing, no answer). Koda's own list stays and keeps working unchanged; nothing in `data.json` is migrated, and without the manager Koda behaves as before.
- Requests to Claude go to the native Messages API with streaming, tool calls (the thinking of a tool round goes back with the result) and images; if the stream breaks, the same request is repeated once without streaming.

### Changed

- For Claude the request parameters come from the sampling profile, not from Koda's fixed values: no `temperature` (refused on Claude 4.7 and newer), the thinking switch sets the effort (off: low, on: medium — Claude cannot switch thinking off, and the button says so), and no fixed token limit (it includes the thinking). Requests to local servers are unchanged.
- Claude models can read images (`read_image` is offered); Koda's name guess did not know them.

## [0.27.0] — 2026-10-18

### Added

- **Tasks and the Abilities tab.** A task is a note under `<Koda folder>/Arbeiten/` (with `koda: arbeit` in its frontmatter) that names, for one conversation, which skills, tools and context apply. The new **Abilities** tab next to Chat and Context picks a task, switches each skill between **off**, **description** and **full**, and switches Koda's tools and the tool plugins on and off; a dot marks what you changed in this conversation, and **Save** and **Save as new task …** write the differences back. Everything applies from the next question, is kept with the conversation (it comes back after a restart; **New chat** keeps the task and clears the rest) and appears in the status line as the name of the task. See [Work in tasks](docs/how-to/tasks.md).
- **`/` menu in the input field.** `/` at the start or after a space lists skills and tasks and narrows with every letter; Enter picks without sending, Escape closes. A skill goes to **full** for this conversation, a task is picked like in the tab.
- **Settings → Koda → Skills:** each skill's default position (off, description, full), written into the skill's frontmatter.
- **Settings: "Replace loaded skill texts in the history with a note"** (on) — a skill's full text no longer goes to the model twice: a text fetched with `load_skill` is replaced, in what is sent, by a short note once the skill stands in the prompt, or by a note that it is switched off.
- **The thinking stays after the answer.** A reply's thinking is a collapsed block above the reply, saved with the conversation, with a button to copy it (the same button now sits on the live thinking block). It never goes to the model, and sharing and exporting leave it out. **Settings: "Keep the thinking with the conversation"** (on) turns the saving off.
- The Abilities tab names a task entry that cannot be used (an unknown skill, a wrong value, a note that is not found, a key written without the umlaut) instead of dropping it silently.

### Changed

- **The sliders "Link depth" and "Notes from vault-rag" in the Context tab now apply to the conversation, not to the settings.** They no longer write `data.json`; the settings are the default, a task can set them, and Save writes them into a task.
- **A switched-off skill is really off:** `load_skill` refuses it, whether it was switched off in the frontmatter, in the tab or by a task.
- Koda's writes into `<Koda folder>/Arbeiten/` ask first, like writes into `Skills/` (the write rule lets a note decide what Koda may do).
- The thinking block of a running reply has a copy button, and long lines in the running answer wrap instead of running off to the right (obsidian-kit 0.63.0).
- Settings → Model control → Tools: a description field is as tall as its text (at least three lines), so no fourth line is cut in half.
- **Path rules shared with other plugins (code-kit 0.31.0):** a path with a NUL byte or a segment `.. ` (with a blank) is refused, and a path with `..` is in no folder, so a write to `Koda/../x.md` asks first. The protection of `Skills/` and `Arbeiten/` also reads names the way Windows and case-insensitive volumes do (`Skills ` and `Skills.` are `Skills`, `Skills:x` is `Skills`, a long s counts as an `s`), so such a name asks as well.
- Errors from image generation and text recognition come from the kit; the German sentences per code are unchanged.
- The Thinking switch, the request section and the model checks gain what obsidian-kit 0.62.0 and 0.63.0 and code-kit 0.29.0–0.31.0 brought where Koda uses it: for LM Studio, thinking and vision of a model now come from its metadata instead of only from its name, so the Thinking button can appear for more models. The rest of those releases (Claude API transport, request section, retrieval kernel) concerns parts Koda does not use yet.
- Kit pins moved to obsidian-kit 0.63.0 and code-kit 0.31.0.

## [0.26.0] — 2026-10-16

### Added

- **`list_notes` can filter by frontmatter** (`where`: field, operator `=`, `!=`, `contains`, `exists` or `missing`, value; all conditions must match). "All open tasks of a project" is now one call. The count and the "N of M" line cover the filtered notes, the first lines name the filter, and an invalid filter is an error instead of a silently unfiltered list.
- When vault-rag has paused semantic search, Koda says so ("Die semantische Suche ist pausiert") and keeps searching the full text, instead of looking like the search found nothing. The Vault context mode names the pause as well.

### Fixed

- **Gemma 4 in LM Studio: its thinking no longer shows up as the answer.** The model writes its thought into the answer text without an opening tag and ends it with a channel marker; Koda showed all of it as the reply, and a `<channel|>` stood in the middle. Now the thought goes into the collapsible thinking block, the bubble shows only the answer, and the saved history holds only the answer. Turning thinking off does not stop this model from thinking (LM Studio ignores the switch for it), the thought just lands in the block.

### Changed

- **Arguments of tools from other plugins are checked against the tool's own schema** before the call (required fields, types, dates, whole numbers). A wrong call comes back to the model as a plain error naming the field, instead of reaching the plugin; a field the model made up is dropped. A schema the check cannot read completely is not half-checked: the plugin judges those calls alone, as before.
- A tool of another plugin that Koda cannot offer because the name is already taken (by one of Koda's own tools or by another plugin that comes first) now gets a notice line in Settings → Model control → Tools, instead of just missing from the list.
- `write_skill` tells the model that a skill contains only steps it can carry out with its own tools, no bash or python blocks as action steps.
- Settings → Model control → Tools: the description fields show three lines and use the full row width.
- Kit pins moved to obsidian-kit 0.61.0 and code-kit 0.28.0 (skipping obsidian-kit 0.60.2–0.60.3 and code-kit 0.27.2). Besides the Gemma fix above, nothing else is visible in Koda: the changes to endpoint resolution, the thinking switch's per-backend note, the index-model lookup and the Claude profile concern parts of the kit Koda does not use.

## [0.25.0] — 2026-10-14

### Added

- **A failed request now stays visible in the history.** When the endpoint is unreachable, the model is still loading or the request times out, an error bubble is saved right under your question, also across a restart. Before, only the question stayed and a retry piled up identical questions with no explanation.
- **`open_note` tool:** Koda opens a note in your workspace (optionally at a heading) when you ask it to. It changes nothing, so it never asks.
- **`list_notes` shows `.base` and `.canvas` files** on a separate line ("Weitere lesbare Dateien") and as a count per subfolder. They are not counted as notes.
- When an image reaches the model only as text from the text recognition, the result now says so and why (model without image support, image over the size limit, or the model refused the image), so Koda does not answer questions about layout or colours from a text report.

- **Tools from other plugins in the settings.** Under Settings → Koda → Model control → Tools, each plugin that lends Koda tools has its own group "From the plugin …" with the same switch and description field as Koda's own tools. A plugin that does not follow the tool contract (version 1) is no longer missing silently: the list says why. Switches for tools of plugins that are not loaded stay visible, greyed out. A write that reaches outside the vault names that in the approval dialog ("Outside the vault").
- Settings: the Vault mode description no longer says "not built yet"; the slider "Notes from vault-rag" says so when Vault Retrieval is not active.

### Changed

- `write_note` with mode `create` refuses a note whose file name already exists in another folder and names the existing path, so short links `[[Name]]` stay unambiguous. Appending or replacing is unaffected.
- Kit pins moved to obsidian-kit 0.60.1 and code-kit 0.27.1 (skipping code-kit 0.25.0–0.26.0, which change nothing visible here). Byte-token decoding, the thinking-switch state, the model-name context hint and the tool contract now come from the kit; a byte-order mark written as `<0xEF><0xBB><0xBF>` is kept as a character instead of being swallowed. New in the kit and visible in Koda: error messages for a missing API key or a switched-off endpoint name the actual reason instead of "no endpoint" (obsidian-kit 0.60.0).

### Fixed

- **Settings, native settings path (Obsidian 1.13+):** the tool list no longer appears twice or three times after you flip a switch, and the "Instruction for Koda" text box is no longer squeezed to a sliver (about 18 px wide before, now the full row). The tool list uses the full row width.

## [0.24.1] — 2026-10-12

### Changed

- **Endpoint rows:** the "move up" and "remove endpoint" buttons stay together, and the address and the model ID stay fully visible at normal width; in a narrow window the block of model and buttons moves as a whole into a second line (obsidian-kit 0.59.0–0.59.1). The key field gives way first, so its placeholder may be shortened.
- **Chat:** the streamed reply keeps following the end — also when a large block arrives at once, such as a table or a code block — as long as you are at the bottom. Before, one big block could stop the scrolling for the rest of the reply. If you scroll up while it streams, the view stays where you put it (obsidian-kit 0.59.0).
- Kit pins moved to obsidian-kit 0.59.1 and code-kit 0.24.0 (skipping obsidian-kit 0.56.1–0.58.0, whose changes nothing in Koda shows).

## [0.24.0] — 2026-10-12

### Added

- **Context length per endpoint row.** Under a reachable row with a model, the settings now show what the server reports for that model, e.g. `Context: loaded 8,192 · max 32,768 tokens` (LM Studio gives both, Ollama only the maximum). The check that fills **Context window** and this line share one request per row and model; **Fetch models** asks again.
- The model picker of every row offers **— (server picks)** again to clear the choice (the row then sends no model).

### Changed

- Kit pins moved to obsidian-kit 0.56.0 and code-kit 0.23.0 (skipping obsidian-kit 0.54.0–0.55.0 and code-kit 0.22.0–0.22.1): long streamed replies are checked for remote sources noticeably faster and leak less; the `<think>` clean-up in the kit is linear for degenerate replies; the Bearer mask and the Mermaid rule from the previous pin stay.
- The text tool-call fallback now reads the JSON through the kit. **A tool call behind prose that contains brackets is found** (e.g. `see [1]: {"tool": …}`; before, the first bracket pair hid it). **An unclosed `<think>` now drops the rest of the reply**, so no tool call is read from behind it. Of the existing cases nothing else changes.
- Reading the context window goes through the kit: LM Studio first, then Ollama, as before. Each attempt stops waiting after 5 seconds (as before); the status check still accepts only 2xx answers.

## [0.23.0] — 2026-10-11

### Fixed

- The text tool-call fallback no longer slows down on a reply with many unclosed `<think>` tags: 50 000 of them took 7.6 s to read, now 0.3 ms. With two or more stray `</think>` in a reply, everything up to the last one is now dropped (before: up to the first).

### Changed

- The global *Model* setting is gone; each endpoint row carries its own model. An existing value moves once into the rows that had none, and a row you clear stays empty. A row without a model now sends none (before: the global model).
- With the row, what hung on it is gone: the separate model field with its "Fetch models" button in the main settings list. Per row, the model picker and **Fetch models** stay.
- The thinking switch, the image mode (vision or text recognition) and the context-window check now follow the model that is actually sent, not a separate setting.
- Kit pins moved to obsidian-kit 0.53.0 and code-kit 0.21.1. The mask for `Bearer …` tokens now catches more (prose such as "Bearer authentication" is masked too), and a Mermaid diagram in a reply that could load a remote source is shown as text instead of being drawn.

## [0.22.1] — 2026-10-10

### Changed

- The settings screenshot in the README now shows the current Settings page, including the Help row.

## [0.22.0] — 2026-10-09

### Changed

- **API keys move into Obsidian's secret storage.** Keys are no longer kept in `data.json`: an existing key moves there the first time Koda uses the endpoint, and a saved key shows as "saved" with **Change key** and **Remove key** in the endpoint list. Requires Obsidian 1.11.4 (was 1.8.7).
- **Secrets are masked before they leave Obsidian.** Private-key blocks, `Bearer …` tokens and common API-key shapes are replaced by placeholders in everything sent to the model, including the arguments of earlier tool calls. Notes Koda writes and the replies you read get the originals back. The llm-lab log records what was sent, so it shows the placeholders too.
- **Replies are rendered defensively.** Images in a reply appear as text and code is shown as plain text, so a placeholder in an image address or a `dataviewjs` block cannot do anything on its own. Inline code and code fences in Koda's replies lose their code formatting.
- **A model that loads on demand has time to start.** Before the first piece of an answer arrives Koda now waits at least 10 minutes (before: the "Response timeout" setting, default 5 minutes). The setting still limits silence once the answer is flowing.
- Endpoint choice uses the shared kit resolution (row model before global model); the failover behaviour (look again once) is unchanged. Kit pins moved to obsidian-kit 0.51.2 and code-kit 0.15.0.

## [0.21.1] — 2026-10-03

### Changed

- The author in the manifest now reads "Johannes Kaindl" (shown in Obsidian's plugin list).
- The changelog is now written entirely in English.
- Internal design notes moved out of the repository; the user documentation is unchanged.

## [0.21.0] — 2026-09-30

### Added

- **Koda can look at images.** A new tool `read_image` opens a `.png`, `.jpg`, `.jpeg`, `.gif` or `.webp` from the vault. If the model sees images (judged by its name; "probably" is enough), the picture goes to the model together with the tool result. Otherwise, with [Image to Markdown](https://github.com/johannes-kaindl/image-to-markdown) active, Koda reads the text in the image instead. Without either, the tool is not offered. The session file keeps only the image's path, never the picture itself.
- If the server rejects a request that carries an image (HTTP error) and text recognition is available, Koda swaps the image for the recognised text and repeats the round once; a notice says so.
- **Koda can generate images.** A new tool `generate_image` asks [Local Image Generator](https://github.com/johannes-kaindl/local-image-generator) for a picture and answers with an embed so the image shows in the chat. Inside the Koda folder (default: `Koda/images`) it runs without asking; anywhere else a dialog shows the prompt and the target folder **before** anything is generated. The tool appears only while that plugin is active.
- Setting **Largest image Koda reads (KB)** (default 4096). Above it, `read_image` does not hand the picture to the model: with text recognition active it reads the text, otherwise it says the image is too large.

### Changed

- **Settings → Koda → Model control → Tools** lists `read_image` and `generate_image` with a switch like the other tools, greyed out with the reason while the tool cannot work (no vision model and no Image to Markdown, or no Local Image Generator).
- Kit modules `ocr-provider` and `image-gen-provider` 0.45.1 (the contracts the two neighbour plugins answer to).

## [0.20.0] — 2026-09-30

### Added

- Koda knows the date and time. Every conversation's prompt ends with a `## Now` section (for example `2026-09-30 (Wednesday) 23:45, Europe/Berlin`), and a new tool `get_datetime` answers again when a long conversation needs it. Before, Koda had no clock and made dates up (session logs dated `2026-10-01`). The section sits outside the editable rules block, so the rules comparison does not report a daily change.
- The GitHub release now also carries a ready-to-unpack `koda-agent.zip` (the plugin folder with `main.js`, `manifest.json` and `styles.css`) and a `checksums.sha256` file. For a manual install, download the zip and unpack it into `.obsidian/plugins/` instead of creating the folder and saving three files by hand.

### Fixed

- Koda warns when the model's context window is smaller than the setting. If the model name says so (a suffix like `-ctx128k`, as in `gpt-oss:120b-ctx128k`) or the endpoint reports a smaller window, a notice names the model and both numbers and offers **Use N** to adopt the model's value. Koda never changes the setting by itself; the notice shows once per model and session.
- Memory lines (`save_memory`) were dated with the UTC date, so between 00:00 and 02:00 (summer time, Central Europe) they carried the previous day. They now use your local date.
- Some local models write non-ASCII characters into notes as literal byte tokens (`<0xF0><0x9F><0x97><0x82>` instead of 🗂). Koda now decodes such sequences before writing (`write_note`, `write_skill`, `save_memory`, `edit_active_note`), so the confirmation preview shows exactly what lands in the file. An incomplete sequence is rejected with a message naming the line, instead of being silently repaired; nothing is written.

### Changed

- **Skills load in two steps.** Only skills with `pinned: true` in their frontmatter go into the system prompt in full; all others appear with their name and description and a hint to call the new tool `load_skill`, which returns the full text from `<Koda folder>/Skills/` (only that folder; a disabled skill or a name with a path is refused with the list of available names). Before, every skill was loaded in full up to the skill budget, so many skills filled the prompt. **To keep the old behaviour for a skill, add `pinned: true`** (for example to a start routine). **Skill budget** is now the upper limit for pinned skills: pinned skills always load, and the chat reports by how much they exceed it (**⚠ Pinned skills are over budget: N characters**). `write_skill` with `replace` keeps an existing pin. The chat line for the rest reads **⚙ N skill(s) on demand** instead of **⚙ Description only (budget exhausted)**.
- Kit chat client 0.44.0 (no user-visible change).

## [0.19.0] — 2026-09-26

### Changed
- **Chat calls go through the Kit client** (obsidian-kit 0.43.0, `createChatClient` with XHR transport): Koda's own streaming client and transport are gone, and Koda's earlier repairs (tool-call arguments are awaited without aborting, truncated calls, the reasoning echo for models like `verdigado-pro`) stay unchanged. Visible consequences: if a server answers with HTTP 200 but a JSON error in the body (e.g. "model not loaded"), Koda now reports the server's message instead of an empty answer. An answer without a stream (the server ignores `stream: true`) is read instead of discarded. An abort before the stream starts no longer reaches the server at all. A transport error still reads "not reachable"; falling back to a request without a stream when the origin is refused is deliberately not done.
- **llm-lab connection through the Kit** (`lab-client`): same recording as before (apiVersion 4). New: if the installed llm-lab has a different contract version, Koda writes a warning to the console once per session instead of silently skipping the recording.
- The endpoint list and the answer area in the settings and in the chat carry the style of Kit 0.43.0 (endpoint row: child selectors; an empty status line in the answer area hides itself).

## [0.18.0] — 2026-09-26

### Added
- Help row at the top of the settings with links to the documentation and the issue tracker (English and German).

## [0.17.1] — 2026-09-26

### Changed
- **New README and user documentation**: The README is trimmed to the essentials (features, installation, usage, links) and no longer names an outdated version. The details now live in user documentation under `docs/`: Getting started, Troubleshooting (every message verbatim, with cause and remedy), how-tos on working context, skills and model control, a reference of all settings, tools and commands, and an explanation of how Koda works. Corrected against the old README: the endpoint list takes the first reachable entry (not a fixed first one), the answer timeout measures silence rather than total duration, and `search_notes` always queries Vault Retrieval as well, not only when there are few hits.

## [0.17.0] — 2026-09-26

### Added
- **`list_notes` shows the folder tree**: With `depth` (e.g. 2 or 3), `list_notes` returns the structure of a folder across several levels in one call — every folder with its full path and the number of notes in it, empty folders included. That way Koda sees at a glance whether every project folder has the same subfolders, instead of opening each one. The tree respects the maximum number of listed notes; if it is cut off, the first line says so and names the depth up to which it is complete. Without `depth`, everything stays as before.
- **Tools from other plugins**: A plugin that offers its capabilities under the tool contract (`api.tools()`/`api.execute()`, first instance vault-rag) gets its tools mounted in Koda without Koda rebuilding them. They appear in the list sent to the model after Koda's own, can be switched off and re-described in the settings like those, and a writing tool asks first with the provider's preview. If vault-rag offers `related_notes` itself, it replaces Koda's built-in version. A tool whose name collides with a Koda tool is not mounted.

## [0.16.0] — 2026-09-25

### Added
- **Vault mode** in the working context: Koda queries vault-rag with the question you are sending and puts the best hits into the context in full text. In the Context tab the hits appear while you type (debounced by 400 ms), as chips marked "vault-rag". If the search is unavailable (plugin missing, no index, endpoint not reachable), that shows as a notice line in the block and in the Context tab instead of staying silently empty. Without vault-rag the entry stays visible in the dropdown but locked ("Vault (needs vault-rag)").
- **Semantic neighbours in Note mode**: in addition to links and backlinks, Koda takes along the notes that vault-rag finds similar to the active note (marked "similar" in the Context tab). If they are missing, only that section is missing, without a message.
- In Vault mode, the context line under your message names the source: "vault-rag · 3 hits" or "Vault search unavailable".
- New setting **"Notes from vault-rag"** (0–20, default 5, 0 switches off vault hits and neighbours) and a stepper for it in the Context tab.

### Fixed
- The Context tab was not visible in Obsidian (since 0.13.0): the chat stayed below the tab and pushed the Context tab out of view. The chat is now hidden there.

## [0.15.2] — 2026-09-25

### Fixed
- `list_notes` no longer hides subfolders. Without `recursive`, the result already says in the header line how many subfolders there are and how many notes lie beneath them, and names each one in the second line — including folders without a single note. Recursively, the folders without a note that cannot show up in the paths are named. Reason: Koda took inhabited subfolders of `_Koda` for non-existent, because the flat list did not mention them at all.
- A folder that does not exist is now reported as such; an existing folder without a note is a finding rather than an error.

## [0.15.1] — 2026-09-24

### Changed
- `authorUrl` in the manifest points to the GitHub profile again (return to the Community Store); no functional change.

## [0.15.0] — 2026-09-23

### Added

- Tool use hardened against LM Studio/MLX (special assignment "Koda fix tool use", findings llm-setup `6f75737` + `~/Projects/verdigado/llm-configs`):
  - A tool call counts as complete only with `finish_reason: "tool_calls"`. If the head chunk (name present) arrives with a different `finish_reason` (e.g. `"length"`, measured 9 times with LM Studio), it is NOT executed but reported as truncated — the text fallback (`parseTextToolCall`) is exempt, since it never has `finish_reason: "tool_calls"`.
  - New long idle deadline (`TOOL_CALL_IDLE_TIMEOUT_MS`, 900 s) from the tool-call head chunk on: LM Studio buffers the arguments until the end of their generation without sending a byte in between — the normal 120 s timeout tore down healthy write calls. In this phase the status line shows "Writing tool call …" instead of continuing with "thinking".
  - `reasoning` echo for multi-round tool runs: the thinking of a tool-call round goes back in the next round of the SAME run as `reasoning`+`reasoning_content` (model: llm-benchmark-harness `fade3f6`). Without this echo, multi-round runs against Open WebUI/gpt-oss silently abort after exactly two rounds (measured 2026-09-21, `verdigado-pro`). Not persisted — only relevant within one `runAgent` run.
  - `max_tokens` raised from 2048 to 8192 (provisional, the sampling spec sets budgets per mode later) — 2048 was not enough for a `write_note` with ~9 KB of text.
  - The `mode` fields of `edit_active_note`, `write_note` and `write_skill` no longer carry an `enum` in the tool schema (google/gemma-4-31b with the original template fails on it with HTTP 400 "Unknown test: sequence"); the allowed values are still in the description, and the existing validation in `vault-tools.ts` remains the instance that reports a wrong value back to the model as a tool result.
- A truncated answer (`finish_reason: "length"`) is now evaluated instead of carried along and discarded: with usable text a notice under the answer (not an error), without text an error that names the token limit — the normal reasoning case, where the thinking uses up the budget before the answer. REGISTRY pattern "Truncated LLM answer as its own error class" (n=4 with this repo).
- Koda now reports every LLM answer to `llm-lab` if installed (consumer side, `apiVersion` 4 — `turnId`, `promptTemplate`, `contextPaths`): model, endpoint, messages, latency/TTFT, one `turnId` per user action (brackets the several LLM calls of one agent-loop pass), the stable rules block as `promptTemplate`, and the paths of the notes read via `read_note` as `contextPaths`. Fire-and-forget, never throws — if llm-lab is not installed, nothing happens. `src/obsidian/lab.ts` taken over from `vault-rag/src/lab_client.ts`.

### Changed

- Seven explanatory texts now come from `obsidian-kit`'s `explain-texts.ts` (v0.38.0, vendored individually — Koda is the first consumer of this Kit design) instead of its own wording; three of them become visibly more detailed as a result (EN/DE):
  - Model hint "no model list": "Endpoint does not publish a model list — type the name yourself." → "The endpoint returns no model list — type the name."
  - API key warning: "This endpoint has an API key — requests leave your machine." → "Carries an API key — the request with your messages goes to this provider, not to a local server."
  - Endpoint-unreachable hint: "Endpoint not reachable — the stored name is kept. Fetch again once it is running." → "Endpoint unreachable — the saved value is kept. Use "Fetch models" once it is running."
  - The "only thought" placeholder changes from a parenthetical note to a full sentence with two ways out: "The model only thought and gave no answer. Turn thinking off in the settings, or pick another model."
  - The "suppress thinking" description now names the mechanism (shared token budget) instead of only the result: "Sends suppress hints for the Chat call. On by default: thinking and answer share the same token budget, and a long thinking phase can use it up before the answer even starts. Turn it off only if your model produces better structured output after thinking." Two texts (CORS block, token limit before text) are unchanged verbatim — they were the Kit template itself (origin Koda, according to the Kit header comment). No eighth text: Koda has no counterpart for "model keeps thinking despite suppress" (`reasoningIgnoresSuppress`) — that is not a behaviour change but an existing gap, outside this assignment.
- The thinking switch in the header now shows its state through at least two channels instead of colour alone (UI-STANDARD §8 "state button", binding since 2026-09-16, reason: unreadable for the maintainer's red-green colour weakness): icon change `brain` (on/locked) ↔ `brain-cog` (off) — Lucide has no `brain-off`, the UI-STANDARD example for it is invented (reported to the umbrella repo); `aria-pressed="true|false"`; the tooltip names the action in addition to the state ("Thinking: on — click switches off"); the locked state (model always on) now carries the real HTML `disabled` attribute, not only `aria-disabled`.
- Wording of Koda's four own settings/history terms aligned (UI-STANDARD §10, no technical term without explanation): "Kontext & Verdichtung" → "Verlauf kürzen"/"Shorten history" (settings group + compaction mark), "Listen-Grenze" → "Höchstzahl aufgelisteter Notizen"/"Maximum listed notes" (model: vault-rag), "Max. Tool-Runden" → "Maximale Tool-Aufrufe pro Antwort"/"Max tool calls per answer", and the incomprehensible stage-2 help text (`settings.summarize.desc`) completely reworded — without "stage 2", "stubs" or "completed rounds". README and `docs/SMOKE.md` (evergreen section) updated.
- Streaming answer area now uses `obsidian-kit`'s `buildStreamArea`/`createStableWriter` (§8 building block) instead of the hand-rolled version. Two behaviour changes: the reasoning block stays open for the duration of a stream (was collapsed by default), and scrolling now follows the stream only while the reader is already at the bottom, instead of forcing the view to the end on every token.
- Kit pin bumped `0.27.0` → `0.35.0` (code-kit `0.6.0`); the local `resolveModelChoice` duplicate is gone, `../vendor/kit/model-choice` is now the single source.

## [0.14.0] — 2026-09-06

### Added

- Context modes **Note** and **All tabs**: the active note with its linked neighbours, or every open note, go along in full text, capped by a budget.
- **Manual**: notes and folders can be added to the context through two pickers (three new commands, three buttons in the Context tab).
- **Source chips under the answer** — which notes went along in full text, clickable.
- Settings **Content budget per message** (`contextBudgetChars`, default 20,000) and **Link depth in Note mode** (`contextLinkDepth`, default 1).
- `read_note` also reads `.base` and `.canvas`. Writing stays `.md`-only.

### Changed

- The Context tab now shows sections per source and a stepper for the link depth; it renders asynchronously, because the full-text modes read notes.

## [0.13.0] — 2026-09-05

### Added

- **A Context tab next to the chat.** Koda's sidebar now has two tabs. The Context tab shows what the next message will carry — the active note, your selection, the open tabs — as chips you can click away one by one, with a line telling you how much of the model's context window it fills. What you deselect stays deselected until you press "Reset selection" or start a new chat — that is what the setting "Keep context choices" (on by default) does; turning it off reverses it, so every new message starts from the full context again.

## [0.12.0] — 2026-09-05

### Added

- **`move_note` and `delete_note`.** Koda can now finish the vault's lifecycle steps instead of stopping one hand movement short of them — moving a log into `2-erledigt/`, clearing a processed inbox file. Moving uses Obsidian's own rename, so every wikilink pointing at the note is updated; deleting goes to the vault's configured trash rather than erasing, and always asks first — even inside the Koda folder, where writing is free. The confirmation dialog names both paths and how many notes link to the one being moved, because a move looks like it touches one file while it touches several.

### Changed

- **The working context no longer lists the same note twice.** A note open in two tabs (a split, a second window) used to appear once per tab. That told the model nothing and cost a slot in the tab limit, pushing a real tab out of the list; duplicates are now folded before the limit applies. The active note stays in the list — that it is open is part of the answer to "what is open".
- **"Properties in the context" now says what it does to `get_workspace`.** A value above 0 caps the block only; the tool still returns the properties in full, the same way it does for the selection and the tab list. The 0 is not a cap but an opt-out and now applies everywhere, including `get_workspace` — only this setting can be set to 0 at all, and whoever picks it means "not", not "shorter".
- **The instruction warning names a single switched-off reading tool.** Until now it only fired when *all* reading tools were off. Switching off just `read_note` left no trace in the interface, while Koda kept trying `search_notes` with ever more desperate queries until it ran out of rounds. The warning now names the tools that are off and says what it costs. The model itself is still not told — switched off stays switched off.

## [0.11.0] — 2026-09-02

### Added

- **Working context, stage 1.** A user message can carry a short block naming the active note (with its properties and cursor line), the selection and the open tabs — pointers, no contents. Mode *Off* / *Workspace* per question via a dropdown next to Send, three commands (`Context mode: Off`, `Context mode: Workspace`, `Ask Koda about the selection`) and a right-click entry on selected text. The block is stored with the message and shown under it, collapsible. The Workspace mode is on by default after the update; set "Context mode on startup" to Off to opt out.
- **Two tools:** `get_workspace` (full selection, cursor surroundings, every tab) and `edit_active_note` (replace the selection or insert at the cursor, after approval; refuses if the selection or the active note changed since the preview).
- **Settings group "Working context":** startup mode and the three cut-offs (selection, tabs, properties). Every value that shapes what Koda sees is a setting.

### Changed

- Compaction stage 1 shortens old context blocks the way it shortens old tool results, and the status line's context-window figure now measures what is actually sent (the projection), not the raw history.
- The GUI smoke has four new checks (20–23); `gui:ask` reports the context block per message.

## [0.10.1] — 2026-09-01

### Fixed

- **"New chat" and the thinking toggle are visible again — they were unreachable since 0.9.0.** Both sat in the view header, which Obsidian hides in *every* sidebar (`.workspace-split.mod-right-split .view-header { display: none }` in its own `app.css`). They existed in the DOM and nobody could see or click them; since "New chat" had no command either, discarding a conversation was impossible from the sidebar for two releases. They now live in a header row inside the view itself, which is what `UI-STANDARD.md` §4 asks for anyway — and what every neighbouring plugin already did.
- **Two new commands, `New chat` and `Toggle thinking`**, give both actions a second route that does not depend on how the interface is drawn. If the sidebar is closed, the command opens it first rather than silently doing nothing.
- **The GUI smoke check now measures size, not existence.** Check 2 was green throughout the outage because it counted elements; it now reads `getBoundingClientRect()` and additionally asserts that the view really is in a sidebar while it measures — in the main area the header is visible, so the broken version would have passed there too.

## [0.10.0] — 2026-09-01

### Added

- **A new "Model control" settings group lets you replace Koda's instructions and turn individual tools off.** The instructions textarea starts empty — empty means "the shipped version applies", shown greyed out as a placeholder — and a reset button restores that state at any time. Because only the deviation is ever saved, a later improvement to the shipped instructions still reaches everyone who never touched the field, and reaches no one who wrote their own.
- **Every tool, including the reading ones, can be switched off**, and each can be given its own description (again: empty means the shipped one). Turning off all four tools that look into the vault (`search_notes`, `read_note`, `list_notes`, `related_notes`) shows a warning — it names the consequence and does not block it, the same stance the write rule already takes. Two more checks share that warning line: no mention of tools at all, and a missing `{{sprache}}`/`{{ordner}}` placeholder (which would silently stop following a later language or folder change).
- **"Show active instructions"** opens a preview of the exact prompt the next conversation will start with, memory and skills included. `npm run gui:ask -- --full` shows the prompt that was actually sent for the last question, and marks whether it deviated from the shipped version.

## [0.9.0] — 2026-08-30

### Added

- **A status line in the sidebar says what Koda is doing.** Between the conversation and the input box, a line now shows the current activity in plain words — thinking, writing, searching the vault for a term, reading a note, summarising earlier turns — with a spinning icon while work is under way. Until now the two long silences (before the first token, and between tool steps) were indistinguishable from a frozen window.
- **The same line shows how much of the context window is in use** when Koda is idle, and turns amber once the compaction threshold is reached — so the line explains why the history is about to be compacted instead of just doing it. The number comes from the same estimate and the same threshold that trigger compaction.
- **A thinking switch in the view header.** It toggles the same setting as the one in the settings tab, and knows three states rather than two: with a model that cannot turn reasoning off (gpt-oss/harmony) it reads "always on" and stays disabled, instead of promising something the request will not honour.

### Fixed

- **The interface language is detected once at startup, not re-detected on every settings save.** The shared i18n module asks for exactly that, and the neighbouring plugins do it that way; Koda did not, which meant the language could change mid-session. Picking a language explicitly in the settings still takes effect immediately. A failed detection no longer silently counts as "English" either — it keeps the current language and says so in the log.
- **The system prompt takes its language from the same source as the interface.** Until now the two were detected independently and could disagree, so Koda might answer in a different language than its own buttons were labelled in.

### Changed

- **Answers are formatted while they stream in, not only when they finish.** Paragraphs that are complete get rendered as Markdown right away; only the paragraph still being written stays plain text. An unfinished code block is never split mid-fence.
- **"New chat" left the button row and became a header action with a confirmation.** It sat next to "Send" and was easy to hit by accident, which discarded the conversation with no way back. Send (now the primary button) and Stop keep their places.


## [0.8.0] — 2026-08-28

### Fixed

- **Endpoint rows no longer run past the right edge of the settings window.** Below roughly 1100 px of window width the row's controls overflowed their container — the second row worse than the first, because only it carries the "move to top" button. Koda's three input fields had a fixed width and did not shrink with the window. They now behave like every other plugin's endpoint list. Measured before and after across five window widths.

### Changed

- **The endpoint list is now the shared component used by the other plugins.** Same behaviour, one visible addition per row: a role line (active / standby / unreachable) and a model dropdown that is filled from the endpoint itself, so a per-endpoint model no longer has to be typed by hand. The global model setting stays and applies to every row that carries no model of its own.
- **Opening the settings now contacts your endpoints without being asked.** Each row fetches its model list when the tab is drawn, instead of waiting for a click. For a local server this is a request to your own machine. For an endpoint with an API key it means one request to that provider every time you open the settings — it asks for the model list (`/v1/models`) and sends no vault content, but it does happen unprompted.

## [0.7.1] — 2026-08-21

### Changed

- **Settings are now validated against a closed set of keys.** Loading `data.json` produces exactly the settings Koda knows about; anything else is dropped, and the next save writes the reduced file. If you hand-edited `data.json` to carry notes or keys of your own, they will not survive — copy them out first. No Koda setting is affected, and nothing is lost for a file Koda wrote itself.

### Fixed

- **A server's reason is no longer swallowed when the error body carries an empty field.** A body like `{"error":"","message":"model not found"}` used to show only "request rejected (HTTP 400)" — the empty `error` counted as a hit and hid the message sitting right next to it. The reason is now shown, and surrounding whitespace is trimmed off it.
- **A broken endpoint list in `data.json` falls back to the default instead of being used.** A non-list value (say a bare string) used to be passed through untouched and reached the endpoint resolver as if it were a list of endpoints.
- **An unknown interface language falls back to "auto".** Any string used to be accepted and handed to the language switch; only `auto`, `de` and `en` are now. Same for a non-text model name, which falls back to empty.

## [0.7.0] — 2026-08-19

### Added

- **Two-staged conversation compaction** so a long chat no longer overflows the model's context window: past a configurable share of the window, older tool results collapse into one-line stubs first, and if that alone is not enough the model summarizes the completed turns it just dropped. Compaction is a pure projection — it changes only what goes to the model, never the stored conversation, and your own messages are never touched. Every compaction leaves a visible mark in the chat.
- **New settings group "Context & compaction"** — Context window (tokens), Compact at (% of window), Keep tool results verbatim, Summarize with the model (stage 2), Summary length (% of window).
- **Context-window prefill**: "Test" on an endpoint row now fills in the context window from the server's own reporting (LM Studio `/api/v0/models`, Ollama `POST /api/show`), best-effort, when the field is still on its default.
- GUI-Smoke checkpoints 7 (compaction marks) and 8 (the new settings group).

### Changed

- **`overflow` is now its own chat-error kind**, distinct from a plain unreachable endpoint, so a context-window overrun is reported to the user for what it is.
- **The stored conversation is now `LogEntry[]` with compaction marks**, persisted in the existing JSONL session format — backward compatible with sessions written before this change.
- **A chat request blocked by a local server without CORS is now named for what it is.** When the endpoint answers the connection test but the chat request fails on the network twice on a freshly resolved endpoint, Koda no longer says "server off, wrong address" (all of which are false in that case) but points to CORS (LM Studio "Enable CORS" / `lms server start --cors`, Ollama `OLLAMA_ORIGINS`). The probe runs through Obsidian's `requestUrl` in the main process and sends no `Origin`; the chat streams as XHR from the renderer and always does. README documents the requirement.
- **The stage-2 "Summarizing earlier turns…" hint now disappears as soon as the summary lands** (or the next tool step / token arrives) instead of lingering until the run's final redraw — measured ~100 s too long in the first live compaction run.

## [0.6.0] — 2026-08-14

### Changed

- **Semantic search is no longer gated on the number of full-text hits.** `search_notes` used to add semantic results only when full-text returned fewer than 3 — measured on 2026-08-13, three incidental literal hits in a 1,219-note vault (two of them archived) cut off the semantic path entirely, hiding a whole area folder whose notes are named "Ollama" and "Modell-Benchmark". The threshold counted hits instead of weighing them; weighing them would be retrieval, which belongs to vault-rag, so both paths now always run. Results stay labelled separately, and the cost is one embedding request per search.
- **Folder notes are marked as such.** A note named like the folder it sits in (`_Tasks/_Tasks.md`) is flagged inline and counted in the header line — it was previously indistinguishable from a content note, which made a list of 12 tasks read as 13. Structural detection, so it needs no frontmatter or vault convention.
- **Empty-folder suggestions are ordered by nearness**, not alphabetically: shared path segments first, then name similarity, alphabet last. A typo in a vault with many same-named subfolders used to suggest five *foreign* project folders.

### Fixed

- Paths and field values containing the column separator (` · `) or `=` are now quoted, so a list line cannot be misread as having extra columns.
- Folder lookup and suggestions normalise Unicode (NFC) before comparing — a correctly spelled folder with an umlaut no longer misses every note because macOS stores the name decomposed.
- Field values are clipped by code point, so a surrogate pair (emoji) is never cut in half.

## [0.5.0] — 2026-08-14

### Added

- **`list_notes` tool.** All notes in a vault folder — with the frontmatter fields you ask for — in one call, instead of opening notes one by one or inferring a list from prose read elsewhere. Frontmatter comes from Obsidian's `metadataCache`, so no note is read from disk just to list it.
  - A capped result says so in **line 1**, not as a footnote below the list: the error this tool exists to prevent is "incomplete, looks complete", and a warning at the end of a long list reproduces exactly that.
  - An empty folder is reported as an **error with suggestions**, not an empty list — "folder is empty" and "folder name is wrong" would otherwise look identical.
  - New setting **"List limit"** (`listNotesMaxRows`, default 150, range 20–1000) — a visible cap rather than a silent one, in the same spirit as the skill budget.
  - A missing `folder` argument is reported as an **error**, not silently treated as the vault root — `folder: ""` still means the root, but only when passed explicitly.

## [0.4.0] — 2026-08-13

### Changed

- **The round and skill-budget limits now fit real collections.** `maxRounds` can be set up to 50 (was 16) and `skillBudgetChars` up to 100,000 (was 20,000). Neither number ever protected anything: they were the settings sliders' upper ends, written when the settings tab was built and never justified. Against the runaway loop the round limit exists for, 50 works as well as 16 did. In practice they cut values down in silence — a `data.json` asking for 25 rounds and an 80,000-character budget quietly ran on 16 and 20,000.
- The skill budget is spent **across all loaded skills together**, not per skill. A grown collection therefore outruns a small budget quickly, and does so quietly: whatever no longer fits appears in the prompt with its description only. Worth knowing when picking a value.

### Fixed

- **`not-indexed` is no longer reported as if it were temporary when it is permanent.** A note whose body is empty — nothing outside the frontmatter — produces no chunks and will never be indexed. Koda now checks the note itself and says so, instead of pointing at a wait that never ends. This hits Koda's own writes first: a fresh `write_skill` note is frontmatter only, and so is `Memory.md` before its first entry.
- An empty note is now reported as empty **conditionally** rather than as a final verdict, since the check approximates the indexer's rule rather than reproducing it.

## [0.3.0] — 2026-08-13

### Added

- **Semantic retrieval through Vault Retrieval's plugin API** *(optional)*. If the [Vault Retrieval](https://github.com/johannes-kaindl/vault-rag) plugin (0.23.0 or newer) is installed and has indexed your vault, Koda now uses its embedding index:
  - `search_notes` adds meaning-based matches when the literal search comes up thin — fewer than three hits. Above that threshold nothing changes and no embedding request is made, so a well-worded search costs exactly what it did before.
  - Literal and semantic hits are shown as **separate, labelled blocks**, never merged into one ranking. Their scores are not comparable, and a literal hit proves a wording exists while a semantic one does not — Koda can tell the two apart when it answers.
  - A new `related_notes` tool answers "what else is about this?" straight from the index — offline, no embedding endpoint required, and available on mobile. It only appears when an index actually exists, so it never sits unusable in the prompt.
  - When the semantic side fails — no index, endpoint unreachable, note not indexed — Koda says so in plain words instead of quietly returning a thinner list.

### Notes

- **Nothing to configure, and nothing to lose.** Without Vault Retrieval, Koda behaves exactly as it did in 0.2.1: one result list, no extra tool, no message about a capability you do not have. The coupling is deliberately soft — the API is looked up fresh on every call, checked for version *and* shape, and its absence is a normal state rather than an error.

## [0.2.1] — 2026-08-08

### Fixed

- The community store scan no longer warns about control characters in a regular expression (`no-control-regex`). The skill filename sanitiser now strips the C0 range by code point instead of by regex range. Behaviour is unchanged and pinned by tests; the local ESLint override that had been hiding the warning from us — but never from the store — is gone.

## [0.2.0] — 2026-08-08

### Added

- **Markdown skill system.** Notes in `<Koda folder>/Skills/` steer Koda's behaviour. Each carries a required `description` and an optional `enabled` flag in its frontmatter; all active skills go into the system prompt when a conversation starts.
- `write_skill` tool — Koda can author its own skills. Path and frontmatter are built by the plugin, not by the model, and the write **always** asks for approval, even inside the Koda folder where every other write is free: a skill changes what the tool does in future conversations, so location alone is not enough to grant it.
- The confirmation modal now states in plain language what will change from now on, above the unchanged full preview.
- A line at the top of the conversation names the skills currently in effect, plus notices when the budget was exceeded or a file was skipped for lacking a description.
- **Skill budget** setting (default 6000 characters) bounding how much skill text enters the system prompt; anything beyond it is listed by description only.

### Fixed

- Answers in the sidebar can be selected and copied — Obsidian does not make text in view containers selectable on its own.

## [0.1.0] — 2026-08-07

### Added

- Chat sidebar with a streaming agent loop against any OpenAI-compatible endpoint.
- Four vault tools: `search_notes`, `read_note`, `write_note`, `save_memory`.
- Write policy: free inside the Koda folder, confirmation modal with diff preview elsewhere.
- Markdown memory note the assistant maintains transparently.
- Session history persisted as append-only JSONL.
- Settings tab with multiple endpoints, per-endpoint API keys, connection test, model dropdown, failover and presets.
- Idle timeout for long model answers (measures silence, not total duration).
- German and English UI strings.
