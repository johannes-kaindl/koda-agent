---
plugin: koda-agent
bereich: explanation
summary: "How Koda's agent loop, tools and working context fit together."
---

# How Koda works

## The agent loop

A question starts a loop. Koda sends your message, the working context and a system prompt to the model. The model either answers, or calls one of Koda's tools. Koda runs the tool against the vault, puts the result into the conversation and gives the model another turn, until it answers or reaches **Max tool calls per answer**. The limit is what stops a confused model from wandering through your vault forever; after it, Koda tells you it stopped and you can say *continue*.

## What steers Koda is readable

The system prompt is rebuilt for every conversation from three parts: Koda's rule block (replaceable under **Model control**), your memory note `<Koda folder>/Memory.md`, and your skills in `<Koda folder>/Skills/` (pinned ones in full, all others as a name and description that Koda expands with `load_skill`). All of it is plain text you can open. **Show active instructions** in the settings shows the exact result. There is no hidden state: conversations are stored as JSONL in the plugin folder and restored after a restart.

Only what you have accepted counts. A note with open change marks, such as a proposal waiting for your decision, is read as if the changes were rejected, wherever its text goes to the model; see [Change marks Koda reads](../reference/tools.md#change-marks-koda-reads).

## The write rule

Koda writes freely in one place: the **Koda folder**. That is where its memory and its drafts live, so writing there cannot change anything you wrote. Outside it, Koda's own tools ask first (a tool of another plugin decides itself when to ask, see [Tools from other plugins](../reference/tools.md#tools-from-other-plugins)): a dialog shows the new text (create, append) or a line diff (replace), and only the confirming button lets it through. If you cancel, the file stays untouched and Koda is told the write was declined, so it does not pretend otherwise.

You can widen that: **Write and allow folder** (the folder with its subfolders) or **Whole vault for this conversation** in the dialog lets Koda create, replace and move there without asking, until you revoke it in the Abilities tab or start another conversation. The settings can do the same permanently (**Write permissions**). Deleting, files that steer Koda and new web addresses always ask.

Bases and Canvas files follow the same rule, with two additions: Koda checks their structure before it asks and writes nothing that is broken, and some files are shown to you even in the Koda folder: one that would bring in a new web address or newly load images from a property, because a card or a view loads them as soon as you open the file; one Koda replaces without having read it; and a base with a **Koda context** view, because it decides what a task reads.

Three things ask first even inside the Koda folder. Deleting a note, because it breaks links. Writing a skill, because a skill is not a draft: it changes what Koda does from then on. And replacing the text of your memory note `Memory.md`, or moving or renaming it, because that throws away what Koda has learned about you (a note that has left its place is no longer read into the prompt); adding a line to it stays free, which is how Koda remembers. That check sits in the write rule itself, not in the skill tool, so it cannot be sidestepped by writing a skill file with the ordinary write tool.

One limit to know: a symlink inside the Koda folder that points out of the vault counts as part of the Koda folder. Koda writes through it without asking, because the rule reads the path as it stands, and Koda cannot create such a link itself, only you can.

Koda's own tools never run programs and never touch anything outside your vault (apart from the symlink case above). A tool that another plugin lends Koda can reach further; the approval dialog says when a write leaves the vault. There is no terminal access, and Koda's agent only works on a question you sent.

## Compaction: shortening without forgetting what you said

Every model has a context window, and a long conversation eventually overflows it. Before each model call, Koda estimates the conversation's size. Past **Compact at**, it shortens in two stages. First, older tool results shrink to a one-line stub that names the tool, so the model can fetch the material again. If that is not enough and **Summarize older replies** is on, the model summarizes the older completed turns.

Compaction is a projection: it changes what goes to the model, never the conversation stored and shown in the sidebar. Your own messages are never summarized, and every compaction leaves a visible mark in the chat.

## Why Koda borrows instead of building

Koda is one of several plugins by the same author, and each owns one job. Koda owns the conversation. Searching by meaning belongs to [Vault Retrieval](https://github.com/johannes-kaindl/vault-rag), so Koda asks that plugin through its interface instead of keeping a second index. If it is missing, Koda works exactly as without it: no dead tool, no setting to fill in.

Its results stay labelled apart from the literal search, never merged into one ranking. A literal hit proves a wording exists in a note; a match by meaning does not, and the scores of the two cannot be compared.

The same idea runs the other way: plugins can lend Koda their own tools. Koda keeps its own tools when names collide and supplies the confirmation dialog for writes, so a borrowed tool is held to the same rule as Koda's own.

## Why a local model

Koda talks to any OpenAI-compatible endpoint, and it is built for one running on your own machine: your notes then never leave it. Nothing in Koda needs a hosted provider. If you want one, add its URL and API key as an endpoint; then your notes go to that provider, and the settings say so next to the key field.

Before a message leaves Obsidian, Koda replaces secrets in it (private-key blocks, `Bearer …` tokens, common API-key shapes) with placeholders such as `[redacted-token-1]`; the model never sees the original. What Koda writes into your notes and what you read in the chat has the originals put back. Because a reply can repeat such a placeholder, Koda also renders replies defensively: images in a reply appear as text, and code is shown as plain text instead of being run by other plugins (Dataview and the like), so inline code and code fences in a reply lose their code formatting.
