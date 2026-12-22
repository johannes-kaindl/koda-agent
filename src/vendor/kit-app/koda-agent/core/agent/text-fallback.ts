// vendored from obsidian-kit@0.161.0, src/apps/koda-agent/core/agent/text-fallback.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Fallback für Modelle ohne natives Tool-Calling: findet ein {"tool": …, "arguments": …}-Objekt im Antworttext. Liegt im Kit (code-kit `agent-loop`, gehoben aus dieser Datei, W48 E24). */
export { parseTextToolCall } from "../../../../kit/agent-loop";
