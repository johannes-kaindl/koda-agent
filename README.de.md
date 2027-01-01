# Koda

> 🇩🇪 Deutsch · [🇬🇧 English](https://github.com/johannes-kaindl/koda-agent/blob/main/README.md)

**Ein Begleiter in deinem Obsidian-Vault: eine Chat-Seitenleiste, die deine Notizen durchsucht, liest und schreibt, und fragt, bevor sie etwas von dir anfasst.**

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](https://github.com/johannes-kaindl/koda-agent/blob/main/LICENSE) [![Release](https://img.shields.io/github/v/release/johannes-kaindl/koda-agent)](https://github.com/johannes-kaindl/koda-agent/releases/latest) ![Obsidian](https://img.shields.io/badge/obsidian-1.16.2%2B%20%C2%B7%20desktop%20%26%20mobile-7c3aed)

Koda arbeitet mit einem OpenAI-kompatiblen Modell deiner Wahl, typischerweise einem auf deinem eigenen Rechner ([LM Studio](https://lmstudio.ai), Ollama) — deine Notizen müssen ihn dann nicht verlassen. Alles, was Koda steuert — seine Anweisung, sein Gedächtnis, seine Skills —, ist eine Markdown-Notiz, die du lesen und ändern kannst.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/hero-clip.webp" width="800" alt="Das Koda-Blatt (englische Oberfläche): Enter schickt die Bitte um eine Gießliste aus den Garten-Notizen, Koda durchsucht die Notizen, ein Dialog zeigt Pfad und Text der neuen Notiz, ein Klick auf „Write“ legt sie an, und die Notiz öffnet sich mit der Liste"></p>

Nach einer Checkliste fragen, den Dialog lesen, **Write** drücken. Aufgenommen mit einem lokalen Modell (`qwen/qwen4-35b-a3b` in LM Studio). Der Clip kürzt die Wartezeit: In der Aufnahme erschien der Dialog 16 s nach Enter.

## Features

- **Mit dem Vault sprechen.** Koda schlägt selbst nach: Volltextsuche, Notizen lesen (auch Bases- und Canvas-Dateien), Ordner auflisten, mit Frontmatter oder als Ordnerbaum. Jeder Werkzeugaufruf erscheint im Chat, du siehst also, auf welchen Notizen eine Antwort beruht.
- **Schreibt mit deiner Zustimmung.** Frei schreibt Koda nur in seinem eigenen Ordner. Alles andere — schreiben, verschieben, die gerade offene Notiz bearbeiten — fragt zuerst; ersetzten Text prüfst du Änderung für Änderung, im Dialog oder als Marken in der Notiz. Mehrere neue oder ergänzte Notizen kommen als eine Liste, die du einmal bestätigst, mit Häkchen je Notiz, und du kannst einen Ordner (samt Unterordnern) oder den ganzen Vault freigeben, für den Rest des Gesprächs oder dauerhaft in den Einstellungen. Auch Bases- und Canvas-Dateien legt Koda an, ersetzt, verschiebt und löscht sie: eine Datei mit kaputtem Aufbau wird nicht geschrieben, und neue Netzadressen darin nennt der Dialog, auch im Koda-Ordner. Filter- und Formelausdrücke einer Base werden nicht geprüft. Eine Notiz, die sich seit dem Lesen geändert hat, ersetzt Koda nicht. Löschen und Skills schreiben fragen immer, ebenso das Ersetzen von Text in der Memory-Notiz (eine Zeile anhängen nicht). Vor jedem Schreiben mit seinen eigenen Notiz-Werkzeugen sichert Koda den vorherigen Stand, den du zurückholen kannst. Ein nicht angenommener Vorschlag steuert Koda nicht: Notizen mit offenen Änderungsmarken liest Koda, als wären die Änderungen abgelehnt.
- **Arbeitskontext.** Jede Frage kann mitnehmen, was du gerade vor dir hast: Zeiger auf die offene Notiz und die Markierung, oder ganze Notizen samt verlinkter Nachbarn, alle offenen Tabs oder die Notizen, die inhaltlich zu deiner Frage passen. Der Tab **Kontext** zeigt, was mitgeht, und du kannst jedes Stück herausnehmen, auch frühere Runden des Gesprächs.
- **Schreibfreigaben, wenn du sie willst.** Wo du nur experimentierst oder dein Vault versioniert ist, kannst du Koda ohne Rückfrage schreiben lassen. Das heißt aber auch: An einem freigegebenen Ort **ersetzt** Koda Notizen **ohne Vorschau** und verschiebt sie. Vor dem Löschen, vor Änderungen an Dateien, die Koda steuern (Skills, Arbeitsprofile, Gedächtnis, gemeinsame Sammlung), vor neuen Netzadressen und vor dem Ersetzen einer in diesem Gespräch nicht gelesenen Notiz fragt Koda weiter. Ab Werk ist nichts freigegeben.
- **Sieht Bilder und erzeugt welche.** `read_image` öffnet ein Bild aus deinem Vault: ein Modell, das Bilder sieht, bekommt das Bild selbst, jedes andere den Text, den [Image to Markdown](https://github.com/johannes-kaindl/image-to-markdown) erkennt. `generate_image` bittet [Local Image Generator](https://github.com/johannes-kaindl/local-image-generator) um ein Bild und zeigt es im Chat, außerhalb des Koda-Ordners nach deiner Bestätigung.
- **Arbeitsprofile für ein Gespräch.** Wähle vor dem Start, welche Skills, Werkzeuge und welchen Kontext eine Aufgabe braucht: Ein Arbeitsprofil ist eine Notiz, der Tab „Fähigkeiten“ und `/` im Eingabefeld schalten nur für dieses Gespräch, einzeln oder eine ganze Gruppe auf einmal, mit **Rückgängig**.
- **Gedächtnis und Skills als Notizen.** *„Merk dir, dass …"* hängt eine datierte Zeile an `Koda/Memory.md`. Skills sind Markdown-Notizen mit dauerhaften Anweisungen; Koda kann sie für dich schreiben, mit Bestätigung. Ein Skill mit `pinned: true` im Frontmatter (etwa deine Start-Routine) wird immer vollständig geladen; alle anderen kennt Koda mit Name und Beschreibung und liest sie bei Bedarf mit `load_skill`.
- **Lange Gespräche.** Bevor ein Gespräch das Modell überläuft, verdichtet Koda es: erst alte Werkzeug-Ergebnisse, dann eine Zusammenfassung älterer Antworten. Was du im Chat siehst und deine eigenen Nachrichten bleiben unangetastet.
- **Vergangene Chats.** Koda behält deine letzten 50 Gespräche als Dateien im Vault (`Koda/Chats`), zum Suchen und Wiederöffnen. **Gespräche aufbewahren** ändert die Zahl; 0 schaltet das ab.
- **Einstellbar für kleine Modelle.** Anweisung ersetzen, einzelne Werkzeuge abschalten und die genaue Anweisung ansehen, die das Modell bekommt.
- **Modellprofile.** Mit dem [LLM Endpoint Manager](https://github.com/johannes-kaindl/llm-endpoint-manager) gelten Werte, die dort je Modell stehen (Sampling, Denkstufe, Kontextfenster, Antwortlänge), auch in Koda, und **Ins Modellprofil übernehmen** gibt dein eigenes Kontextfenster oder deine Denkstufe dorthin.
- **Arbeitet mit Nachbarn, braucht keine.** Mit [Vault Retrieval](https://github.com/johannes-kaindl/vault-rag) sucht Koda zusätzlich nach Bedeutung; andere Plugins können Koda ihre Werkzeuge leihen: sie stehen in den Einstellungen in einer eigenen Gruppe, jedes mit Schalter, und ein Schreibvorgang, der über den Vault hinausreicht, sagt das im Bestätigungsdialog. Ohne sie fehlt nichts.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/context-tab.png" width="470" alt="Die Tabs Chat, Kontext und Fähigkeiten, offen der Kontext im Modus Notiz: die aktive Notiz und ihre zwei verlinkten Notizen als Chips mit Größe, Link-Tiefe 1, Knöpfe, um Notizen oder Ordner von Hand hinzuzufügen, und der Abschnitt Bases (Aufnahme in englischer Oberfläche)"> <img src="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/confirm-write.png" width="600" alt="Koda fragt, bevor es Tasks/Watering this week.md anlegt, und zeigt die ganze Checkliste, die es schreiben will, mit Cancel und Write"></p>

## Voraussetzungen

- **Obsidian 1.16.2** oder neuer, Desktop oder Mobil.
- **Ein OpenAI-kompatibler Chat-Endpunkt mit einem Modell, das Werkzeuge aufrufen kann**: ein lokaler Server (LM Studio, Ollama, …) oder ein gehosteter Anbieter mit API-Schlüssel. Modelle ohne natives Tool-Calling gehen über einen Text-Fallback, weniger zuverlässig.
- **Sensible Daten:** Die Grenze ist der Vault. Koda schickt, was eine Anfrage braucht, an den Endpunkt, den du wählst; richte deshalb in einem Vault mit sensiblen Daten keine Cloud-Endpunkte ein. Wenn du doch einen brauchst, hilft der [Pseudonymizer](https://github.com/johannes-kaindl/pseudonymizer): Er ersetzt Namen und ähnliche Angaben in deinen Notizen durch Platzhalter.
- **Ein lokaler Server braucht eingeschaltetes CORS** (LM Studio: *Enable CORS* oder `lms server start --cors`; Ollama: `OLLAMA_ORIGINS`). Der Verbindungstest geht auch ohne, der Chat nicht; Koda benennt diesen Fall, wenn er eintritt.
- *Optional:* [Vault Retrieval](https://github.com/johannes-kaindl/vault-rag) mit indiziertem Vault — für die Suche nach Bedeutung, den Kontext-Modus **Vault** und das Werkzeug `related_notes`.
- *Optional:* [Image to Markdown](https://github.com/johannes-kaindl/image-to-markdown), um Bilder mit einem Modell zu lesen, das keine sieht, und [Local Image Generator](https://github.com/johannes-kaindl/local-image-generator) für das Werkzeug `generate_image`.

## Installation

### Community-Plugins (empfohlen)

1. **Einstellungen → Community-Plugins → Durchsuchen** öffnen.
2. Nach **Koda** suchen, **Installieren**, dann **Aktivieren**.

### AnySource Sideloader

Mit [AnySource Sideloader](https://github.com/johannes-kaindl/anysource-sideloader) `https://github.com/johannes-kaindl/koda-agent` als Quelle eintragen und Koda von dort installieren. Updates kommen dann wie bei jedem anderen Plugin.

### Von Hand

`main.js`, `manifest.json` und `styles.css` aus dem [neuesten Release](https://github.com/johannes-kaindl/koda-agent/releases/latest) nach `<dein Vault>/.obsidian/plugins/koda-agent/` legen, dann unter **Einstellungen → Community-Plugins** aktivieren. Jedes Release enthält zusätzlich `checksums.sha256` (`shasum -a 256 -c checksums.sha256`).

## Verwendung

1. Modell-Server starten, **Einstellungen → Koda → Verbindung** öffnen, prüfen, dass die Endpunkt-Zeile (Standard `http://127.0.0.1:1234`) ein grünes Häkchen zeigt, und in der Endpunkt-Zeile (**Modelle abrufen**) das Modell wählen.
2. Die Seitenleiste über das **Hunde-Symbol** in der Menüleiste oder den Befehl **Chat öffnen** öffnen.
3. Eine Frage zu deinem Vault stellen. Die Statuszeile sagt, was Koda gerade tut; jeder Werkzeugaufruf erscheint im Chat.
4. Im Tab **Kontext** oder über das Dropdown neben **Senden** prüfen und ändern, was mitgeht.
5. Schreibvorgänge im Dialog erlauben oder abbrechen, der sich vor jeder Änderung außerhalb des Koda-Ordners öffnet.

Die Anleitung [Getting started](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/getting-started.md) geht das Schritt für Schritt durch (auf Englisch).

## Kommandozeile

Koda ergänzt Obsidians Kommandozeile um einige Befehle (sie muss in Obsidians allgemeinen Einstellungen eingeschaltet sein; es gibt sie seit Obsidian 1.12.2, Koda braucht ohnehin 1.16.2). Sie laufen als `obsidian <befehl>`, arbeiten mit der laufenden Desktop-App und antworten auf Englisch. **Kein Befehl schreibt in deinen Vault**: Was Koda dich vor dem Schreiben fragt, gibt es hier nicht, und eine Frage ans Modell auch nicht.

Ein Plugin-Befehl in einem Vault, der nicht der Standard-Vault ist, wird nur mit `vault=<Name>` **vor** dem Befehl erreicht; ohne antwortet das CLI `Error: Command … not found`. Der Exit-Code des CLI ist auch bei Fehlern 0: Lies `ok` in der Antwort mit `format=json`. [`obsidian-shell run`](https://github.com/johannes-kaindl/obsidian-shell) macht aus einem gescheiterten Aufruf den Exit-Code 20.

| Befehl | Parameter | Wirkung |
|---|---|---|
| `koda-agent:status` | | Nennt die Befehle und die geltenden Schalter und Wahlen: Kontext-Modus, Arbeitsprofil, Modellname, Koda-Ordner und Ähnliches. Keine Endpunkt-Adresse, kein Schlüssel |
| `koda-agent:prompt` | | Liest: die Anweisung, die Koda mit der nächsten Frage senden würde, **samt deiner Memory-Notiz** und deinen Skills. Kein Modell wird gerufen |
| `koda-agent:list` | `folder=` oder `all`; `fields=`, `where=`, `direct`, `offset=` | Liest: die Notizen eines Ordners samt Unterordnern mit den verlangten Frontmatter-Feldern (der Text von Kodas Werkzeug `list_notes`) |
| `koda-agent:read` | `path=` oder `file=` | Liest: eine Notiz, `.base`- oder `.canvas`-Datei (Kodas Werkzeug `read_note`; lange Dateien werden gekappt) |
| `koda-agent:skill-read` | `name=` | Liest: die Anleitung eines Skills |
| `koda-agent:workspace` | `around=` (0–200, Vorgabe 20) | Liest: aktive Notiz, Markierung, Zeilen um den Cursor und offene Tabs (Kodas Werkzeug `get_workspace`) |
| `koda-agent:datetime` | | Liest: Datum und Uhrzeit, wie Koda sie sieht |
| `koda-agent:context-mode` | `mode=off`, `workspace`, `note`, `tabs` oder `vault`; `dry-run` | Setzt, welcher Kontext mit der nächsten Frage des laufenden Gesprächs mitgeht |
| `koda-agent:context-add` | `path=` oder `file=`; `dry-run` | Fügt eine Notiz der Kontextliste des laufenden Gesprächs hinzu |
| `koda-agent:search` | `query=` | Liest: das Suchwerkzeug von Koda, Namen, Text und Bedeutung |
| `koda-agent:context-remove` | `path=` oder `file=`; `dry-run` | Nimmt eine Notiz aus der Kontextliste |
| `koda-agent:context-folder` | `folder=`; `dry-run` | Fügt die Notizen eines Ordners der Kontextliste hinzu |
| `koda-agent:context-reset` | `dry-run` | Verwirft alles von Hand Gewählte im Kontext |
| `koda-agent:context-depth` | `depth=`; `dry-run` | Setzt die Verlinkungstiefe des Gesprächs |
| `koda-agent:task-choose` | `name=`; `dry-run` | Wählt die Aufgabe des Gesprächs; ohne `name` keine |

`folder=` nennt einen Ordner ab der Vault-Wurzel (`folder=/` oder `all` ist der ganze Vault). `direct` listet nur die Notizen direkt im Ordner. `where=` nimmt JSON wie `[{"field":"status","op":"=","value":"done"}]`; `op` ist `=`, `!=`, `contains`, `exists` oder `missing`. `path=` ist ein genauer Pfad ab der Vault-Wurzel, `file=` wird wie ein Wikilink aufgelöst.

```text
$ obsidian koda-agent:list folder=shelf
Listed folder shelf with its subfolders.
3 von 3 Notizen in "shelf" (rekursiv)
shelf/Garden.md
shelf/Shed.md
shelf/deep/Seeds.md
```

Den Kontext-Modus umschalten, geplant und ausgeführt (Antworten auf die tragenden Felder gekürzt):

```text
$ obsidian koda-agent:context-mode mode=tabs dry-run format=json
{"ok":true,"effect":"none","dry_run":true,"planned":{"effect":"changed","paths":[]},"state_only":true,"data":{"mode":"tabs","previous":"workspace"}, …}

$ obsidian koda-agent:context-mode mode=off
Switched the context mode of this conversation from tabs to off.
```

Eine Notiz hinzufügen, und ein Name, der auf zwei Dateien passt:

```text
$ obsidian koda-agent:context-add file=Garden format=json
{"ok":true,"effect":"changed","state_only":true,"data":{"note":"shelf/Garden.md","notes_in_list":1,"context_mode":"off","mode_sends_note_text":false}, …}

$ obsidian koda-agent:context-add file=Twin format=json
{"ok":false,"error":{"code":"usage","message":"\"Twin\" fits 2 files","hint":"A writing action needs exactly one: give it with path= (twin/a/Twin.md, twin/b/Twin.md)."}, …}
```

- `context-mode` und `context-add` ändern nur Kodas Zustand. Gesendet wird erst, wenn du in Obsidian eine Frage stellst; der Text hinzugefügter Notizen geht in den Modi `note`, `tabs` und `vault` mit.
- `context-mode mode=vault` wird abgelehnt, solange Vault Retrieval nicht verfügbar ist.
- `read`, `skill-read`, `workspace`, `datetime` und `list` werden abgelehnt, solange ihr Werkzeug für Koda abgeschaltet ist. Die Zeilengrenze der Einstellungen gilt; die erste Zeile der Liste sagt, wenn sie kappt.

## Konfiguration

Alles liegt unter **Einstellungen → Koda**, auf einer Seite mit Sprungmenü für sieben Bereiche (**Darstellung** → **Aufbau der Einstellungen** stellt auf Unterseiten um): **Agent** (Werkzeugaufrufe je Antwort, Skills, Modell-Steuerung), **Chat**, **Kontext** (Arbeitskontext, Verdichtung), **Ablage** (der Koda-Ordner, Standard `Koda`, und vergangene Chats), **Darstellung**, **Verbindung** (Endpunkte, jeder mit seinem Modell) und **Erweitert**. Die [Einstellungs-Referenz](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/reference/settings.md) führt jede Einstellung mit Standard und Wertebereich (auf Englisch).

<a href="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/settings.png"><img src="https://raw.githubusercontent.com/johannes-kaindl/koda-agent/main/docs/images/thumbs/settings.png" width="380" alt="Einstellungen → Koda → Verbindung: eine geprüfte Endpunkt-Zeile mit ihrem Modell und Active, die Knöpfe + LM Studio, + Ollama und Test und das Zeitlimit"></a><br><sub>Ein Klick auf die Vorschau zeigt die Einstellungsseite in voller Größe.</sub>

## Funktionsweise

Eine Frage startet eine Agenten-Schleife: das Modell antwortet oder ruft ein Werkzeug auf, Koda führt es gegen den Vault aus und gibt das Ergebnis zurück, bis zu einer Grenze, die du einstellst. Geschrieben wird über eine einzige Regel — frei im Koda-Ordner (Skills, Löschen und das Ersetzen der Memory-Notiz ausgenommen), überall sonst ein Dialog —, die kein Werkzeug umgehen kann. Die Anweisung an das Modell entsteht für jedes Gespräch neu aus Kodas Regeln, deiner Memory-Notiz und deinen Skills. Mehr in [How Koda works](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/explanation/how-koda-works.md).

## Dokumentation

Die Nutzer-Dokumentation ist auf Englisch.

- **[Dokumentation](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/README.md)** — Einstieg, nach Diátaxis gegliedert: Anleitung, How-tos, Referenz, Erklärung.
- **[Erste Schritte](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/getting-started.md)** — von der Installation bis zur ersten Antwort und zum ersten bestätigten Schreibvorgang.
- **[Fehlerbehebung](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/how-to/troubleshooting.md)** — eine Meldung oder ein Symptom, die Ursache und was zu tun ist.
- **[Koda Bilder ansehen und erzeugen lassen](https://github.com/johannes-kaindl/koda-agent/blob/main/docs/how-to/images.md)** — was ein Modell mit und eines ohne Bildsicht bekommt und wie ein erzeugtes Bild bestätigt wird (englisch).

## Mitmachen

Das kanonische Repository ist [git.jkaindl.de/jkaindl/koda-agent](https://git.jkaindl.de/jkaindl/koda-agent); GitHub ist sein Spiegel. Issues gern auf [GitHub](https://github.com/johannes-kaindl/koda-agent/issues). Entwicklungsnotizen (Befehle, Konventionen) stehen in `AGENTS.md` im Repository, der Aufbau und seine Gründe unter `docs/internal/`, die Smoke-Checkliste in `docs/SMOKE.md`.

## Lizenz

[AGPL-3.0-or-later](https://github.com/johannes-kaindl/koda-agent/blob/main/LICENSE) — © 2026 Johannes Kaindl.
