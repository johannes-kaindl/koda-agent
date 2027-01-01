# Koda

> 🇬🇧 English · [🇩🇪 Deutsch](https://github.com/johannes-kaindl/koda-agent/blob/main/README.de.md)

**A companion in your Obsidian vault: a chat sidebar that searches, reads and writes your notes, and asks before it touches anything of yours.**

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](https://github.com/johannes-kaindl/koda-agent/blob/main/LICENSE) [![Release](https://img.shields.io/github/v/release/johannes-kaindl/koda-agent)](https://github.com/johannes-kaindl/koda-agent/releases/latest) ![Obsidian](https://img.shields.io/badge/obsidian-1.16.2%2B%20%C2%B7%20desktop%20%26%20mobile-7c3aed)

Koda runs against an OpenAI-compatible model you choose, typically one on your own machine ([LM Studio](https://lmstudio.ai), Ollama), so your notes do not have to leave it. Everything that steers Koda — its instructions, its memory, its skills — is a Markdown note you can read and edit.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/hero-clip.webp" width="800" alt="The Koda pane: Enter sends a request for a watering checklist from the garden notes, Koda searches the notes, a dialog shows the path and text of the new note, a click on Write creates it, and the note opens with the checklist"></p>

Ask for a checklist, read the dialog, press **Write**. Recorded with a local model (`qwen/qwen4-35b-a3b` in LM Studio). The clip shortens the wait: in the recording the dialog appeared 16 s after Enter.

## Features

- **Chat with your vault.** Koda looks things up itself: full-text search, reading notes (including Bases and Canvas files), listing folders with their frontmatter or as a folder tree. Every tool call shows up in the chat, so you see which notes an answer rests on.
- **Writes with your approval.** Koda writes freely only in its own folder. Anything else — writing, moving, editing the note you are in — asks first; replaced text you review change by change, in a dialog or as marks in the note. Several new or extended notes come in one list that you approve once, with a checkbox per note, and you can allow a folder (with its subfolders) or the whole vault, for the rest of the conversation or permanently in the settings. Koda also creates, replaces, moves and deletes Bases and Canvas files: a file whose structure is broken is not written, and new web addresses in it are named in the dialog, even in Koda's own folder. Filter and formula expressions of a base are not checked. Koda does not replace a note that changed since it read it. Deleting and writing skills always ask, and so does replacing the text of the memory note (adding a line to it does not). Before every write with its own note tools Koda saves the previous state, so you can restore it. A proposal you have not accepted does not steer Koda: notes with open change marks are read as if the changes were rejected.
- **Working context.** Each question can carry what you are looking at: pointers to the open note and selection, or whole notes with their linked neighbours, all open tabs, or the notes that match your question by meaning. The **Context** tab shows what will go along, and you can leave anything out, including earlier turns of the conversation.
- **Write permissions, if you want them.** Where you experiment or keep your vault under version control, you can let Koda write without asking. Be aware what that means: in an allowed place Koda also **replaces** notes **without a preview** and moves them. It still asks before deleting, before changing files that steer Koda (skills, tasks, memory, the shared library) and before new web addresses, and before replacing a note it has not read in this conversation. Everything is off by default.
- **Looks at images and makes them.** `read_image` opens an image from your vault: a model that sees images gets the picture, any other model gets the text recognised by [Image to Markdown](https://github.com/johannes-kaindl/image-to-markdown). `generate_image` asks [Local Image Generator](https://github.com/johannes-kaindl/local-image-generator) for a picture and shows it in the chat, after your approval outside the Koda folder.
- **Bases as context.** A view of the type *Koda context* hands the rows of a base to the conversation as a table, as notes or both; a task can open and take over a base by itself.
- **Tasks for one conversation.** Pick the skills, tools and context a job needs before you start: a task is a note, the Abilities tab and `/` in the input field switch things for this conversation only, one by one or a whole group at once with **Undo**.
- **Memory and skills as notes.** *"Remember that …"* appends a dated line to `Koda/Memory.md`. Skills are Markdown notes with standing instructions; Koda can write them for you, with confirmation. A skill with `pinned: true` in its frontmatter (for example your start routine) is always loaded in full; all others Koda sees by name and description and reads with `load_skill` when a task matches.
- **Long conversations.** Before a conversation overflows the model, Koda compacts it: old tool results first, then a summary of older replies. What you see in the chat and your own messages stay untouched.
- **Past chats.** Koda keeps your last 50 conversations as files in your vault (`Koda/Chats`), to be searched and opened again. **Chats to keep** changes the number; 0 turns it off.
- **Tunable for small models.** Replace the instructions, switch single tools off, and see the exact prompt the model gets.
- **Model profiles.** With the [LLM Endpoint Manager](https://github.com/johannes-kaindl/llm-endpoint-manager), values set per model there (sampling, thinking level, context window, answer length) apply in Koda, and **Copy into model profile** hands your own context window or thinking level over to it.
- **Works with neighbours, needs none.** With [Vault Retrieval](https://github.com/johannes-kaindl/vault-rag) installed, Koda adds search by meaning; other plugins can lend Koda their tools: they appear in the settings in their own group, each with a switch, and a write that reaches outside the vault says so in the approval dialog. Without them, nothing is missing.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/context-tab.png" width="470" alt="The sidebar tabs Chat, Context and Abilities, with Context in mode Note: the active note and its two linked notes as chips with their sizes, link depth 1, buttons to add notes or folders by hand, and the Bases section"> <img src="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/confirm-write.png" width="600" alt="Koda asking before it creates Tasks/Watering this week.md, showing the full checklist it wants to write, with Cancel and Write"></p>

## Requirements

- **Obsidian 1.16.2** or newer, desktop or mobile.
- **An OpenAI-compatible chat endpoint with a tool-calling model**: a local server (LM Studio, Ollama, …) or a hosted provider with an API key. Models without native tool calling work through a text fallback, less reliably.
- **Sensitive data:** the limit is the vault. Koda sends what a request needs to the endpoint you choose, so set up no cloud endpoints in a vault that holds sensitive data. Where you need one, [Pseudonymizer](https://github.com/johannes-kaindl/pseudonymizer) can help: it replaces names and similar values in your notes with placeholders.
- **Claude (Anthropic API)** works through the [LLM Endpoint Manager](https://github.com/johannes-kaindl/llm-endpoint-manager): install it, add a Claude endpoint there, and switch on **Take endpoints from the LLM Endpoint Manager** in Koda's settings. Off by default; without the manager nothing changes.
- **A local server needs CORS switched on** (LM Studio: *Enable CORS*, or `lms server start --cors`; Ollama: `OLLAMA_ORIGINS`). The connection test passes without it, the chat does not; Koda names this case when it happens.
- *Optional:* [Vault Retrieval](https://github.com/johannes-kaindl/vault-rag) with an indexed vault, for search by meaning, the **Vault** context mode and the `related_notes` tool.
- *Optional:* [Image to Markdown](https://github.com/johannes-kaindl/image-to-markdown) for reading images with a model that cannot see them, and [Local Image Generator](https://github.com/johannes-kaindl/local-image-generator) for the `generate_image` tool.

## Install

### Community plugins (recommended)

1. Open **Settings → Community plugins → Browse**.
2. Search for **Koda**, select **Install**, then **Enable**.

### AnySource Sideloader

With [AnySource Sideloader](https://github.com/johannes-kaindl/anysource-sideloader), add `https://github.com/johannes-kaindl/koda-agent` as a source and install Koda from there. Updates then arrive like any other plugin update.

### Manual

Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/johannes-kaindl/koda-agent/releases/latest) into `<your vault>/.obsidian/plugins/koda-agent/`, then enable Koda under **Settings → Community plugins**. Each release also ships `checksums.sha256` (`shasum -a 256 -c checksums.sha256`).

## Usage

1. Start your model server, open **Settings → Koda → Connection**, check that the endpoint row (default `http://127.0.0.1:1234`) shows a green check mark, and pick the model in the endpoint row (**Fetch models**).
2. Open the sidebar with the **dog icon** in the ribbon or the command **Open chat**.
3. Ask a question about your vault. The status line says what Koda is doing; each tool call appears in the chat.
4. Check or change what goes along in the **Context** tab, or with the dropdown next to **Send**.
5. Approve or cancel writes in the dialog that opens before any change outside the Koda folder.

The [Getting started](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/getting-started.md) guide walks through this in detail.

## Command line

Koda adds a few commands to Obsidian's command line interface (it has to be switched on in Obsidian's general settings; the interface exists since Obsidian 1.12.2, and Koda needs 1.16.2 anyway). They run as `obsidian <command>`, work against the running desktop app and answer in English. **No command writes into your vault**: what Koda asks you about before writing is not offered here, and neither is asking the model a question.

A plugin command in a vault that is not the default vault is only reached with `vault=<name>` **in front of** the command; without it the CLI answers `Error: Command … not found`. The CLI's exit code is 0 even for an error: read `ok` in the `format=json` answer. [`obsidian-shell run`](https://github.com/johannes-kaindl/obsidian-shell) turns a failed call into exit code 20.

| Command | Parameters | What it does |
|---|---|---|
| `koda-agent:status` | | Lists the commands and the switches and choices that apply: context mode, task, model name, Koda folder and the like. No endpoint address, no key |
| `koda-agent:prompt` | | Reads: the instructions Koda would send with the next question, **including your memory note** and your skills. No model is called |
| `koda-agent:list` | `folder=` or `all`; `fields=`, `where=`, `direct`, `offset=` | Reads: the notes of a folder and its subfolders with the frontmatter fields you ask for (the text of Koda's `list_notes` tool, which is German) |
| `koda-agent:read` | `path=` or `file=` | Reads: one note, `.base` or `.canvas` file (Koda's `read_note` tool; long files are cut) |
| `koda-agent:skill-read` | `name=` | Reads: the instructions of one skill |
| `koda-agent:workspace` | `around=` (0–200, default 20) | Reads: active note, selection, lines around the cursor and open tabs (Koda's `get_workspace` tool, which is German) |
| `koda-agent:datetime` | | Reads: date and time as Koda sees them |
| `koda-agent:context-mode` | `mode=off`, `workspace`, `note`, `tabs` or `vault`; `dry-run` | Sets which context goes along with the next question of the current conversation |
| `koda-agent:context-add` | `path=` or `file=`; `dry-run` | Adds one note to the context list of the current conversation |
| `koda-agent:search` | `query=` | Reads: the search tool of Koda, names, text and meaning |
| `koda-agent:context-remove` | `path=` or `file=`; `dry-run` | Takes one note off the context list |
| `koda-agent:context-folder` | `folder=`; `dry-run` | Adds the notes of a folder to the context list |
| `koda-agent:context-reset` | `dry-run` | Drops everything chosen by hand in the context |
| `koda-agent:context-depth` | `depth=`; `dry-run` | Sets the link depth of the conversation |
| `koda-agent:task-choose` | `name=`; `dry-run` | Chooses the task of the conversation; without `name` none |

`folder=` names a folder from the vault root (`folder=/` or `all` is the whole vault). `direct` lists only the notes directly in the folder. `where=` takes JSON such as `[{"field":"status","op":"=","value":"done"}]`; `op` is `=`, `!=`, `contains`, `exists` or `missing`. `path=` is an exact path from the vault root, `file=` is resolved like a wikilink.

```text
$ obsidian koda-agent:list folder=shelf
Listed folder shelf with its subfolders.
3 von 3 Notizen in "shelf" (rekursiv)
shelf/Garden.md
shelf/Shed.md
shelf/deep/Seeds.md
```

Switching the context mode, planned and done (answers shortened to the fields that carry the result):

```text
$ obsidian koda-agent:context-mode mode=tabs dry-run format=json
{"ok":true,"effect":"none","dry_run":true,"planned":{"effect":"changed","paths":[]},"state_only":true,"data":{"mode":"tabs","previous":"workspace"}, …}

$ obsidian koda-agent:context-mode mode=off
Switched the context mode of this conversation from tabs to off.
```

Adding a note, and a name that fits two files:

```text
$ obsidian koda-agent:context-add file=Garden format=json
{"ok":true,"effect":"changed","state_only":true,"data":{"note":"shelf/Garden.md","notes_in_list":1,"context_mode":"off","mode_sends_note_text":false}, …}

$ obsidian koda-agent:context-add file=Twin format=json
{"ok":false,"error":{"code":"usage","message":"\"Twin\" fits 2 files","hint":"A writing action needs exactly one: give it with path= (twin/a/Twin.md, twin/b/Twin.md)."}, …}
```

- `context-mode` and `context-add` change Koda's state only. Nothing is sent until you ask a question in Obsidian; the text of added notes goes along in the modes `note`, `tabs` and `vault`.
- `context-mode mode=vault` is refused while Vault Retrieval is not available.
- `read`, `skill-read`, `workspace`, `datetime` and `list` are refused while their tool is switched off for Koda. The row limit of the settings applies; the first line of the listing says so when it cuts.

## Configuration

Everything is under **Settings → Koda**, on one page with a jump menu for its seven areas (**Appearance** → **Settings layout** switches to subpages): **Agent** (tool calls per answer, skills, model control), **Chat**, **Context** (working context, compaction), **Storage** (the Koda folder, default `Koda`, and past chats), **Appearance**, **Connection** (endpoints, each with its model) and **Advanced**. The [settings reference](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/reference/settings.md) lists every setting with its default and range.

<a href="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/settings.png"><img src="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/thumbs/settings.png" width="380" alt="Settings → Koda → Connection: an endpoint row with its model, checked and marked Active, the buttons + LM Studio, + Ollama and Test, and the timeout"></a><br><sub>Click the preview for the full-size settings page.</sub>

## How it works

A question starts an agent loop: the model answers or calls a tool, Koda runs the tool against the vault and hands the result back, up to a limit you set. Writes go through a single rule — free in the Koda folder, a dialog everywhere else — that no tool can bypass. The system prompt is rebuilt for each conversation from Koda's rules, your memory note and your skills. More in [How Koda works](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/explanation/how-koda-works.md).

## Documentation

- **[Documentation index](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/README.md)** — tutorial, how-to guides, reference and explanation.
- **[Getting started](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/getting-started.md)** — from installing Koda to its first answer and first approved write.
- **[Troubleshooting](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/how-to/troubleshooting.md)** — a message or symptom, its cause, and what to do.
- **[Let Koda look at images and make them](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/how-to/images.md)** — what a model that sees images and one that does not get, and how a generated image is approved.

## Contributing

The canonical repository is [git.jkaindl.de/jkaindl/koda-agent](https://git.jkaindl.de/jkaindl/koda-agent); GitHub is its mirror. Issues are welcome on [GitHub](https://github.com/johannes-kaindl/koda-agent/issues). Development notes (commands, conventions) are in `AGENTS.md` in the repository, the structure and the reasons behind it in `docs/internal/`, the smoke checklist in `docs/SMOKE.md`.

## License

[AGPL-3.0-or-later](https://github.com/johannes-kaindl/koda-agent/blob/main/LICENSE) — © 2026 Johannes Kaindl.
