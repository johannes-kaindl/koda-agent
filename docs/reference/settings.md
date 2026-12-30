---
plugin: koda-agent
bereich: reference
summary: "Settings → Koda opens one page with a jump menu and seven areas: Agent, Chat, Context, Storage, Appearance, Connection and Advanced."
---

# Settings

**Settings → Koda** opens one page with the Help row, a jump menu and seven areas: **Agent**, **Chat**, **Context**, **Storage**, **Appearance**, **Connection** and **Advanced**. **Appearance** → **Settings layout** switches to **Subpages** or **Single page**. The tables below follow those areas. A stored number outside its range is clamped to it. The interface and prompt language follow Obsidian's language.

## Agent

| Setting | Default | Range | What it does |
|---|---|---|---|
| Review changes | Before writing | Before writing / In the note | How Koda's replacements are reviewed. *Before writing*: a dialog where you accept, reject or comment on each change. *In the note*: the proposal is written into the note as change marks that you decide there; skills, tasks, the memory and the notes a task takes along as context are always reviewed before writing, and so is anything marks cannot carry (code blocks, properties, remote images). The previous state is saved in both cases. |
| Max tool calls per answer | 8 | 1–50 | How many tool calls Koda may chain for one question before it has to answer. |
| Skills | frontmatter | off / description / full | One row per skill with three positions, stored in the skill's frontmatter (`enabled: false`, nothing, `pinned: true`). A task and the Abilities tab lie over it for one conversation, see [Work in tasks](../how-to/tasks.md). |
| Replace loaded skill texts in the history with a note | on | | When a skill is on **full**, its text goes along once at the top of the prompt; a text fetched earlier with `load_skill` is replaced by a short note in what is sent to the model (and by a note that it is off when the skill is switched off). The chat still shows everything. Off: the fetched text goes along as before until compaction shortens it. |
| Maximum listed notes | 150 | 20–1000 | How many notes (and folders) `list_notes` returns at most. A capped result says so in its first line and names the `offset` for the next page. |
| Largest image Koda reads (KB) | 4096 | 256–20480 | `read_image` does not hand an image to the model above this file size. With Image to Markdown active the text is read instead; otherwise the answer says the image is too large. |
| Skill budget | 6000 characters | 1000–100000 | Upper limit for pinned skills (`pinned: true`). They always load in full; if together they exceed the budget they still load and the chat names the overshoot. Other skills are listed with their description only. |

### Model control

See [Tune Koda for a smaller model](../how-to/model-control.md).

| Setting | Default | What it does |
|---|---|---|
| Instructions for Koda | *(empty = shipped version)* | Replaces Koda's rule block. **Edit the shipped version** puts the shipped text into an empty field, the copy button copies the instructions that apply, **Restore the shipped version** empties the field, **Show active instructions** shows the full prompt (with a copy button). |
| Tools | all on | A switch and a description field for each of Koda's own tools. |

### Write permissions

On the page **Agent**. Both are off by default and apply to this vault only.

| Setting | Default | What it does |
|---|---|---|
| Whole vault | off | Koda creates, replaces and moves files anywhere without asking, **replacing without a preview**. |
| Allowed folders | empty | The same, per folder including subfolders, one folder per line. An entry that names no folder grants nothing. |

Deleting, files that steer Koda (skills, tasks, memory, the shared library) and new web addresses always ask, and so does replacing a note Koda has not read in this conversation or a selection the model has not been given. Only Koda's own steering files are protected: files that steer other plugins (for example crew definitions of Vault Crews or templates of Templater) are covered by a permission like any other note. The **Abilities** tab lists what is allowed.

## Chat

| Setting | Default | Range | What it does |
|---|---|---|---|
| Suppress thinking | on | | Asks reasoning models not to think out loud, and hides the thinking block. The thinking dropdown in the model row switches the same setting (*Off*) and also picks the level; a level you pick is sent as `reasoning_effort` to other endpoints and as the effort to Claude. On Claude *off* sends the model's default effort, because Claude cannot switch thinking off. A model profile of the LLM Endpoint Manager that sets a thinking level applies to its model; a level you then pick for that model is remembered for that model only. |
| Keep the thinking with the conversation | on | | The thinking of a reply stays as a collapsed block under the reply, saved with the conversation, with a button to copy it. It never goes to the model and is left out when you share or export. Off: the block disappears when the reply ends. |
| Input position | Bottom | Bottom / Top | Where the chat input sits; applies the next time the sidebar is opened. |
| Enter sends | on | | On: Enter sends, Shift+Enter makes a new line. Off: reversed. |

### Links and images in answers

Koda always cuts dangerous link targets out of an answer (`javascript:`, `data:`, `file:`, `app:`), in the stream and in the finished conversation alike. Two kinds of target are off by default:

| Setting | Default | What it does |
|---|---|---|
| Allow obsidian:// links | off | Answers can contain links that trigger Obsidian actions, such as opening another vault. Only turn this on if you trust the answers. |
| Show local images from the vault | off | Show images from your vault in answers. Remote images always stay blocked. |

A switch works on the next answer and when the conversation is redrawn. A cut link still looks like a link but does nothing.

## Context

### Working context

See [Choose what goes along with a question](../how-to/working-context.md).

| Setting | Default | Range | What it does |
|---|---|---|---|
| Context mode on startup | Workspace | Off, Workspace, Note, All tabs, Vault | The mode Koda starts with; the dropdown next to **Send** changes it per question. Vault falls back to Workspace without Vault Retrieval. |
| Selection in the context (characters) | 600 | 100–5000 | How much of a selection is quoted in the Workspace block. `get_workspace` returns all of it. |
| Open tabs in the context | 12 | 1–100 | How many open tabs are listed by path; the rest is counted. |
| Properties in the context (characters) | 300 | 0–2000 | How much of the active note's frontmatter goes along. 0 leaves it out everywhere, including `get_workspace`. |
| Content budget per message (characters) | 20000 | 2000–200000 | How much note text the modes Note, All tabs and Vault (and notes added by hand) may send per message. Short notes go along complete; cuts are announced. With many small notes, headers and cut notices can add up to about 50 % on top. |
| Link depth in the Note mode | 1 | 1–3 | How many levels of links and backlinks the Note mode follows. The − and + buttons in the Context tab change it for the current conversation only; this setting is the default. |
| Notes from vault-rag | 5 | 0–20 | How many notes Vault Retrieval contributes in the Vault and Note modes. 0 turns that off. The − and + buttons in the Context tab change it for the current conversation only; this setting is the default. |
| Keep context choices | on | | Whether what you deselect or add in the Context tab lasts beyond the next message. |

### Shorten history

Long conversations are compacted before they overflow the model. Compaction changes only what is sent, never the conversation you see, and your own messages are never summarized. Each compaction leaves a mark in the chat.

| Setting | Default | Range | What it does |
|---|---|---|---|
| Context window (tokens) | 8192 | 2048–1000000 | The model's context window. It applies to models without a value of their own in a model profile of the [LLM Endpoint Manager](https://github.com/johannes-kaindl/llm-endpoint-manager); a profile's value wins over this field. The endpoint check fills the field in when the server reports a size and it is still on its default. Koda never calculates with more than the server has loaded: if it has loaded less, that size applies by itself, a notice says so once, and the stored value stays. When the value in use is not the one in this field, the description names it and where it comes from. |
| Copy into model profile | | | A button that copies your own context window (if it is not the default) and a thinking level you chose into the profile of the current model in the LLM Endpoint Manager. It only fills what the profile leaves open, and the profile then applies to every plugin that uses the model. Shown only with a manager version that offers model profiles and only when there is a value of your own to copy. |
| Compact at (% of window) | 75 | 40–95 | Koda compacts before a model call once the estimate (characters ÷ 4) exceeds this share. |
| Keep tool results verbatim | 3 | 0–20 | How many recent tool results stay in full; older ones shrink to a one-line stub. |
| Summarize older replies | on | | If shortening is not enough, the model summarizes older replies (an extra model call). |
| Summary length (% of window) | 10 | 3–30 | Upper bound for that summary. |

## Storage

| Setting | Default | Range | What it does |
|---|---|---|---|
| Koda folder | `Koda` | | The folder Koda writes to without asking (memory, drafts). Skills in its `Skills/` subfolder still ask, and so does replacing the text of `Memory.md` or moving or renaming it (adding a line does not). |

### Past chats

Koda files finished conversations in the vault, so you can open them again ([how-to](../how-to/past-chats.md)). The files hold your questions and the answers. A value already stored in `data.json` stays, and one that cannot be read counts as 0.

| Setting | Default | Range | What it does |
|---|---|---|---|
| Folder for past chats | `Koda/Chats` | any folder in the vault | Where the conversations go, one `.json` file each. Empty means the default. An invalid folder (absolute, with `..`, hidden, the Obsidian config folder) is not saved and the row says so. |
| Chats to keep | 50 | 0–500 | How many conversations are kept. **0 turns the history off:** *New chat* then asks first and the discarded conversation is gone. Chats already saved stay where they are. Lowering the number deletes the surplus at the next save, without asking. |

## Appearance

| Setting | Default | What it does |
|---|---|---|
| Open sidebar on startup | off | Koda never opens itself without this. |

## Connection

The entry shows a warning (**Not set up**) while there is neither an endpoint nor the LLM Endpoint Manager as a source.

| Setting | Default | Range | What it does |
|---|---|---|---|
| Take endpoints from the LLM Endpoint Manager | off | | Only shown when the [LLM Endpoint Manager](https://github.com/johannes-kaindl/llm-endpoint-manager) plugin is installed. Off: Koda uses the **Endpoints** list, as before. On: the endpoint, its API key and the model come from the manager, including **Claude** (Anthropic API); the list is not used. Settings then show **Endpoint** (**Automatic** or one of the manager's) and **Model**, and **Add Koda's endpoints to the manager**. The model row above the conversation then lists the models of **all** the manager's endpoints, one group per endpoint, with **Automatic** on top and **Manage endpoints …** at the end; picking a model under another endpoint sets that endpoint and that model for Koda only (it changes nothing for other plugins). An endpoint that does not answer keeps its group with a greyed-out *not reachable* entry. With Claude, **Suppress thinking** lowers the effort instead of switching thinking off (Claude cannot), and Koda sends no sampling values (the API refuses them). |
| Endpoints | `http://127.0.0.1:1234` | | OpenAI-compatible servers, each with URL, optional API key and the model sent to that endpoint (**Fetch models** fills a list to pick from, with **— (server picks)** to clear the choice; a row without a model sends none). There is no global model setting; the model row above the conversation switches the model of the endpoint in use and writes it here. API keys are kept in Obsidian's secret storage, not in `data.json`: a saved key shows as **saved** with **Change key** and **Remove key**. A key from an older version moves there the first time Koda uses the endpoint. **The first reachable entry wins**: Koda tries them top to bottom once per session and remembers the winner; if a request fails, it looks again once. Reorder with **Move to top**. Every row is checked when the settings open: a check mark, or a cross whose tooltip names the cause; below the row its role (**Active**, **Unreachable**, **Standby — position N**) and, when the server reports it for the row's model, the context length (`Context: loaded 8,192 · max 32,768 tokens`; **Fetch models** asks again). **Test** checks all rows again; **+ LM Studio** and **+ Ollama** add their default addresses. |
| Timeout | 300 seconds | 30–900 | How long Koda waits for the endpoint to say anything once the answer has started. The clock restarts with every piece received, so only silence runs into it, not a long answer. Before the first piece arrives Koda waits at least 10 minutes (more if you set more), so a model that loads on demand has time to start. |

## Advanced

| Setting | Default | What it does |
|---|---|---|
| Text tool-call fallback | off | Accepts JSON tool calls written in plain text, for models without native tool calling. |

Not in the settings tab: which sections of the Context tab are collapsed (remembered automatically), the stored lists `toolsDisabled` / `toolDescriptions` in `data.json`, which the tool list in the settings edits, and `thinkingByModel`, the thinking level picked for a single model whose profile sets one (see **Suppress thinking**).
