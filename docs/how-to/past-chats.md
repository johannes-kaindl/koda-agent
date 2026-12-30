---
plugin: koda-agent
bereich: how-to
summary: "Koda files every conversation in your vault, so you can open it again later."
---

# Keep and reopen conversations

Koda files every conversation in your vault, so you can open it again later. It keeps the last **50** unless you change the number. The files hold what you asked and what Koda answered, so the content of your conversations is written to your vault.

## How many, and where

1. **Settings → Koda → Storage → Past chats.**
2. **Chats to keep** is the number of conversations to keep (default 50, up to 500). **0** turns past chats off: a conversation you discard with *New chat* is then gone. Optionally change **Folder for past chats** (default `Koda/Chats`).

A number already stored on your vault stays as it is, also 0. While past chats are on, the clock icon next to *New chat* appears under the input.

## What happens

- **Each answer files the conversation** as it ends, also a stopped one or an error. The conversation is one `.json` file in the folder; it holds your questions, the answers, the thinking and the task and overlay that belonged to it.
- **New chat** files the conversation, clears the window and says *Conversation saved to past chats*, without asking. If the file cannot be written, it asks first.
- **Open past chats…** (the clock icon, or the command) lists the conversations by title, newest first. Type to search. **Enter** opens one, **Shift+Enter** saves it as a note (a copy in Markdown, never read back), **Alt+Enter** deletes it. Deleting is final; there is no trash.
- An opened conversation continues in its own file. The one you had open is filed first.
- Lowering **Chats to keep** deletes the oldest conversations above the number at the next save, without asking. **0** turns past chats off and never deletes anything.

## Copy or rework your own message

Under each message of yours are two buttons: **copy** and the pencil, **Edit and send again**. Editing ends the chat before that message and puts its text back into the input; Koda asks first when answers would be removed or other text in the input would be replaced. With **Past chats** on, the chat as it was stays filed and the shortened one starts a new file; with it off, the removed answers are gone. **Edit and send again** saves the question as a draft before it takes it out of the conversation. A question waiting in the input comes back after a restart, with its context choices.

## Good to know

- The files are ordinary files in your vault, so Obsidian Sync and git see them. Whether Sync carries `.json` files is not measured.
- Older versions appended discarded conversations to `.obsidian/plugins/koda-agent/sessions/archive.jsonl`. That file is not written any more and is not imported (it has no separators); delete it if you do not need it.
- Koda's memory and skills are not part of a conversation file; they stay notes.
