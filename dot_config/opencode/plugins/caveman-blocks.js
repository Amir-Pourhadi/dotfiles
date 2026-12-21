// /home/amir/.local/share/caveman-blocks/bin/caveman-blocks hook --harness generic
// Caveman Blocks for OpenCode. Forwards each shell call to `caveman-blocks hook --harness generic`
// (docs/INTEGRATION.md, layer 1) and appends the one-line hint to the tool output. Never blocks,
// never rewrites, fails open: without the binary, or on any error, OpenCode runs exactly as it
// would without this file.
//
// Patched locally for OpenCode V2: the installer writes a V1 named export
// (`export const CavemanBlocks`), which the V2 loader rejects ("must export a
// default definition with an id and an effect or setup function"). This
// version uses the V2 default-export shape, mirroring caveman-native.js:
// `ctx.tool.hook("execute.before" | "execute.after", ...)`.
//
// Install: `caveman-blocks hooks install --harness opencode` writes this file with the binary path
// baked in, or copy it to ~/.config/opencode/plugins/ or .opencode/plugins/ yourself.
// A reinstall overwrites this patched version with the V1 shape until upstream ships a V2 one.
// TODO: remove this manual V2 patch and restore the installer-generated file
// once upstream caveman-blocks #17 ships the V2 default-export shape.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const INSTALLED = "/home/amir/.local/share/caveman-blocks/bin/caveman-blocks";

function binary() {
  for (const p of [INSTALLED, process.env.CAVEMAN_BLOCKS_BIN, join(homedir(), ".local/share/caveman-blocks/bin/caveman-blocks" + (process.platform === "win32" ? ".exe" : ""))]) {
    if (p && existsSync(p)) return p;
  }
  return "caveman-blocks"; // PATH; a missing binary is swallowed by hook()
}

function hook(req) {
  try {
    const r = spawnSync(binary(), ["hook", "--harness", "generic"], {
      input: JSON.stringify({ protocol: 1, harness: "opencode", ...req }),
      encoding: "utf8",
      timeout: 5000,
    });
    return r.status === 0 && r.stdout ? JSON.parse(r.stdout).hint || "" : "";
  } catch {
    return "";
  }
}

export default {
  id: "caveman-blocks",
  async setup(ctx) {
    // V2 tool-hook events carry no callID, so queue pre-hints per session and
    // deliver them, in order, from the matching execute.after.
    const hints = new Map(); // sessionID -> hint[]

    await ctx.tool.hook("execute.before", (event) => {
      if (event.tool !== "bash" && event.tool !== "shell") return;
      const command = String(event.input?.command ?? "");
      const hint = hook({
        phase: "pre",
        session: event.sessionID,
        cwd: event.input?.workdir || ctx.location?.directory,
        command,
      });
      if (hint) {
        const queue = hints.get(event.sessionID) ?? [];
        queue.push(hint);
        hints.set(event.sessionID, queue);
      }
    });

    await ctx.tool.hook("execute.after", (event) => {
      const queue = hints.get(event.sessionID);
      if (!queue?.length) return;
      const hint = queue.shift();
      if (!queue.length) hints.delete(event.sessionID);
      if (hint && typeof event.result?.content === "string") {
        event.result = { ...event.result, content: `${event.result.content}\n\n${hint}` };
      }
    });
  },
};
