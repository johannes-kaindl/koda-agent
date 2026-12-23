# Capture contract — README images

This folder holds the images that `README.md` and `README.de.md` embed. This file is the contract for them: which images exist, what each must show, which class it has, and how to reproduce it. `readme_lint.py` (workspace tool, `npm run shots:check`) matches contract ↔ files ↔ README embeds in every direction.

## Images

| File | Class | Referenced by | Must show |
|---|---|---|---|
| `hero-clip.webp` | hero-video | README.md, README.de.md | The README clip from clipwerk (`plugins/koda-agent`, built with `bin/plugin-stueck koda-agent`) from the recording `checkliste/` (§ Store listing): the request for a watering checklist, Enter, the tool steps, the dialog before `Tasks/This week.md` is created, the click on **Write**, the new note. Each action is announced next to its place before it happens; the shortened wait is named below the image. 11.5 s, 1280 px wide, animated WebP. Not captured by `npm run shots`. |
| `confirm-write.png` | feature | README.md, README.de.md | The confirmation dialog for a write outside the Koda folder: action and path in the title, the full text, **Cancel** / **Write** |
| `context-tab.png` | feature | README.md, README.de.md | The tab bar Chat / Context / Abilities and the Context tab in mode Note: mode dropdown, usage summary, link depth, the active note plus its linked notes as chips, the Manual section with its three add buttons |
| `settings.png` | detail | README.md, README.de.md | Settings → Koda → Connection: the page title with its back arrow, an endpoint row with its model, checked (green mark, **Active**), **+ LM Studio** / **+ Ollama** / **Test**, the timeout |

Captured at 1200 px, device pixel ratio 2, English interface. The sidebar images are embedded at their real on-screen width (not stretched to the class width).

## What is real and what is scripted

The model's **words are scripted**: `scripts/shots.ts` starts a stub endpoint (OpenAI-compatible, streaming) that answers each scene with a fixed sequence of tool calls and then a fixed text. Everything else is Koda itself: it runs the tool calls against the staging vault for real, renders its own tool steps, context line and status, and opens its real confirmation dialog. A real model would word the answer differently; the interface would be the same.

## Reproduce

Images are captured in a **second Obsidian instance** on its own port (profile, `.asar`, Restricted Mode and vault entry as in the umbrella `AGENTS.md`, § Staging-Vaults), never in the regular instance. The interface must be English (`obsidian.json` `language` and `localStorage.language` set to `en`, then restart); the driver checks this.

```bash
npm run build && npm run shots -- --setup        # staging vault from docs/images/fixture/ (deploys main.js)
# start the second instance on e.g. port 9329 with that vault, take the CDP lock for the port
npm run shots -- --port 9329 --vault koda-agent  # all images
npm run shots -- --port 9329 --vault koda-agent --only confirm-write.png
npm run shots:check                              # contract, files, embeds, budgets
```

The scenery is `docs/images/fixture/` (shared with the GUI smoke; its `README.md` lists what the smoke needs from it). The `Garden/` notes exist for these images.

## Status

**2026-12-23: the clip replaces `hero.png`** (clipwerk, Koda 0.48.2, Obsidian 1.15.1, a real local model); `hero.png` and its scene in `shots.ts` are gone. The entries below about `hero.png` are history.

**2026-09-26: all four images captured** (Obsidian 1.14.2, second instance, Koda 0.17.0 + docs commit). Every image was looked at, not just measured.

**2026-10-25 (wave 27): `hero.png` captured again** (Obsidian 1.14.5, second instance, Koda 0.30.0 + model row): the sidebar now shows the model row above the conversation. `context-tab.png`, `confirm-write.png` and `settings.png` do not show it and stay. Needs a fresh profile prepared first (trust dialog, plugin enabled) — `shots.ts` does not do that itself.

**2026-11-01 (wave 29, kit 0.74.0): `hero.png` captured again** (Obsidian 1.15.0, second instance, Koda 0.33.0 + chat row): the header with the plus button is gone, the model row sits under the conversation in the input block, with the *New chat* icon, the mode dropdown and **Send** below the input. The first attempt stopped at *Seitenleiste erreicht die Zielbreite nicht* (a fresh profile's window was too small); a second fresh start with the same steps worked. The other three images do not show the chat row and stay.

**2026-10-25 (wave 27, kit 0.70.1): `hero.png` captured again** (Obsidian 1.14.5, second instance, Koda 0.31.0 + the thinking button in the model row): the row above the conversation now also carries the thinking button ("Thinking: off"), which wraps to a second line in this narrow sidebar. The other three images do not show it and stay.

**2026-12-08 (wave 43, kit 0.137.1): `settings.png` captured again** (Obsidian 1.15.1, second instance): the settings are split into pages, the image shows the **Connection** page. The first start of a fresh profile stopped at *Seitenleiste erreicht die Zielbreite nicht*, the second worked. The other three images do not show the settings and stay.

Findings from the capture, kept here because they will bite again:

- **`newChat()` does nothing while Koda is busy.** A confirmation dialog left open by the previous scene keeps the run alive, and the next scene showed the old conversation and the dialog. The driver now cancels dialogs by their **Cancel** button (the close ✕ via `click()` left Koda's dialog standing), calls `stopRun()` and waits for idle before every scene.
- **The sidebar width applies one layout pass late.** The first image took the narrow default sidebar; the driver now waits until the width has arrived.
- **The endpoint row is checked automatically; Test sits below the list.** The first draft of the user docs said "press Test on the row"; the capture showed otherwise, and the docs were corrected (reason in the tooltip of the status icon).

## Store listing

The pictures for the Obsidian store and the README clip are composed in clipwerk from recordings of this repo, made by `scripts/listing.ts` (`npm run listing`). It never touches the images above. The output (`out/listing/`) is not tracked; next to each picture lies a JSON file with its size, the font size of the main spot, commit, versions and date.

**The answers are real.** Unlike `shots.ts`, no stub is involved: Koda talks to a model in LM Studio, `qwen/qwen4-35b-a3b` (another one with `KODA_MODELL`). The driver loads the model, unloads only what it loaded, and aborts if another language model is loaded. A small pass-through on localhost adds the CORS headers (LM Studio's CORS stays as it is); requests and answers are not changed. No answer is edited: if one misses its check, the driver asks again and records the number of attempts in `out/listing/modell.json`.

On the phone the request asks for lines under 20 characters and the question for under five words (`ergebnis-mobil`, `bedienung-mobil`, `nachher-mobil`): the enlarged inset over the phone holds only about 250 px of width.

State: default theme in dark, zoom 1, four image pixels per CSS pixel, no ribbon, no status bar, no notices. Koda sits as the only leaf in a narrow window (a user can drag it there); the Context picture leaves it in the right sidebar. Phone recordings use Obsidian's mobile emulation at 440 × 956; the model runs on the same Mac, so they say nothing about a model on a phone. The vault holds the short notes from `fixture/listing/` and is put back afterwards.

| Recording | Must show |
|---|---|
| `ergebnis` | The question about water, at least one note read, a one-sentence answer, question and answer both fully in view and close enough for a 360 × 480 crop. |
| `vorher` | `Watering schedule` as a note. |
| `nachher` | `Tasks/This week.md`, created by Koda after **Write** and opened by it. |
| `bedienung` | The dialog that asks before `Tasks/This week.md` is created: path, full list, **Cancel** and **Write**, inside the window. |
| `kontext` | The Context tab with at least three chips: mode Note on desktop; mode Workspace with three open notes on the phone, where mode Note finds no active note while Koda is the open tab. |
| `aenderungen` | **Review changes** for a replacement in `Tasks/This week.md`, including the dialog heading. |
| `laeufe` | Three or four saved runs (create, replace, remembered line) with nothing truncated on desktop. The driver empties the snapshot folder of the throwaway vault first. |
| `skill` | A skill note (desktop only). |
| `checkliste/` | The clip: the typed request, Enter, the tool step, the dialog, the click on **Write**, the new note open. `sequenz.json` records the waiting times (`wartezeit_ms`, `wartezeit_oeffnen_ms`), model, prompt and attempt. |

Every recording but `skill` also exists as `<name>-mobil`.

`--only messung-kurz` (three attempts) and `--only messung` (ten) record no picture: they send the clip request, count the outcomes and time them; the first attempt also reports how far the dialog title reaches under the close button at 340 and 438 px. A dialog the driver does not understand is a driver fault, not a model miss: the run stops at once and writes `dialog-unbekannt.html` to `LISTING_DIAGNOSE`.
