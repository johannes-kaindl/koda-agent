// vendored from obsidian-kit@0.161.0, src/apps/koda-agent/obsidian/prompt-modal.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { App } from "obsidian";
import { t } from "../../../kit/i18n";
import { showText } from "../../../kit-obsidian/show-text";

/** Zeigt den fertig zusammengesetzten Prompt (Kit `showText`). Er kommt aus `previewSystemPrompt()` und
 *  damit aus DERSELBEN `buildSystemPrompt`, die auch `ask()` ruft — ein Nachbau waere eine
 *  zweite Wahrheit, und genau die hat am 2026-08-30 den Sprach-Befund erzeugt (Spec E6). */
export async function openPromptPreview(app: App, plugin: { previewSystemPrompt(): Promise<string> }): Promise<void> {
  await showText(app, {
    title: t("prompt.modal.title"),
    message: t("prompt.modal.subtitle"),
    text: await plugin.previewSystemPrompt(),
    copyLabel: t("prompt.modal.copy"),
    copiedMessage: t("prompt.modal.copied"),
    closeLabel: t("prompt.modal.close"),
  });
}
