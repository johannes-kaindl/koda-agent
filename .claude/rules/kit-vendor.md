---
paths:
  - "src/vendor/**"
  - "tools/kit-sync.json"
  - "tools/sync-kit.sh"
  - "tests/vendor/**"
---

# Vendorter Kit — Gotchas

`src/vendor/kit/` (reine Module, code-kit und obsidian-kit), `src/vendor/kit-obsidian/` (Obsidian-Module), `src/vendor/kit-app/koda-agent/` (die App, also fast der ganze Code) und `tests/vendor/kit/` (Obsidian-Mock) sind verbatim vendort. Werkzeug und Optionen: `tools/kit-sync/README.md` im Dach.

- **Nie von Hand editieren.** Pins stehen in `tools/kit-sync.json` (eine feste Ref je Quelle, nie der Arbeitsstand eines Nachbar-Repos), vendort wird mit `sh tools/sync-kit.sh`; maßgeblich ist `VENDOR.json` im Ordner. Ein zweiter Lauf mit denselben Refs ändert keine Datei.
- **Ein neues Kit-Modul braucht einen Eintrag in `modules`.** Fehlt eine transitive Abhängigkeit, bricht das Werkzeug vor dem Schreiben mit „Hülle“ ab und nennt die Datei; Importe zwischen den Quellen (obsidian-kit → code-kit) brauchen ein `rewrite` am Ziel.
- **Bei jeder Pin-Hebung die CHANGELOG-Einträge jedes übersprungenen Kit-Releases lesen** und je nutzersichtbare Folge eine Zeile in `[Unreleased]` schreiben; Kit-CSS-Konstanten (`*_CSS`) in `styles.css` neu kopieren (`tests/kit_css.test.ts` meldet die fehlenden).
- **Ein Fix an der App geschieht im Kit** (`src/apps/koda-agent/`, Tests `tests/apps/koda-agent/`), danach Pin heben, `sh tools/sync-kit.sh --prune` und `npm run styles`. Ein neuer Ordner in der App braucht in `tools/kit-sync.json` ein eigenes Ziel.
- **`SEAM` in `src/vendor/kit-app/koda-agent/index.ts` hält die Naht für die Treiber** (GUI-Smoke, `gui:ask`, README-Aufnahme, Messrahmen): ein neues Feld, das ein Treiber am Plugin liest, gehört dort hinein; `settingTab` nie (Obsidian 1.15.1 setzt den Namen selbst).
