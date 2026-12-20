import { execFile, spawn } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

const exec = promisify(execFile)

export type EditResult =
  | { status: "unchanged"; saved: boolean }
  | { status: "imported"; saved: boolean }
  | { status: "kept"; path: string }

/** Split an editor command into argv tokens, honoring single/double quotes and backslash escapes. */
export function parseEditorCommand(command: string): string[] {
  const tokens: string[] = []
  let current = ""
  let hasToken = false
  let quote: "'" | '"' | undefined

  const push = () => {
    if (hasToken) tokens.push(current)
    current = ""
    hasToken = false
  }

  for (let index = 0; index < command.length; index++) {
    const char = command[index]
    if (quote === "'") {
      if (char === "'") quote = undefined
      else current += char
      continue
    }
    if (quote === '"') {
      if (char === '"') quote = undefined
      else if (char === "\\" && index + 1 < command.length && '$`"\\\n'.includes(command[index + 1])) {
        current += command[++index]
      } else current += char
      continue
    }
    if (char === "'" || char === '"') {
      quote = char
      hasToken = true
    } else if (char === "\\" && index + 1 < command.length) {
      current += command[++index]
      hasToken = true
    } else if (/\s/.test(char)) {
      push()
    } else {
      current += char
      hasToken = true
    }
  }
  if (quote) throw new Error(`Unclosed quote in editor command: ${command}`)
  push()
  return tokens
}

function editorCommand() {
  const raw = process.env.VISUAL?.trim() || process.env.EDITOR?.trim() || "nvim"
  const tokens = parseEditorCommand(raw)
  if (!tokens.length) throw new Error("Editor command is empty.")
  return tokens
}

/**
 * Neovim/Vim open in Insert at the end of the draft; saving writes a marker
 * next to the draft and closes the split pane, so the caller can send it.
 */
export function withCloseOnSave(editor: string[], file: string): string[] {
  const program = (editor[0] ?? "").split(/[\\/]/).pop() ?? ""
  if (!/^(?:n?vim|view)(?:\.exe)?$/.test(program)) return editor
  const pattern = file.replace(/([\\*?,[\] ])/g, "\\$1")
  const marker = `'${file.replace(/'/g, "''")}.saved'`
  return [
    ...editor,
    "--cmd", `autocmd BufWritePost ${pattern} call writefile([], ${marker}) | quit`,
    "+call cursor(line('$'), col('$'))",
    "+startinsert!",
  ]
}

function runSplit(args: string[], onPane: (paneID: string) => void) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn("tmux", args, { stdio: ["ignore", "pipe", "pipe"] })
    let buffer = ""
    let stderr = ""
    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString()
      const lines = buffer.split("\n")
      buffer = lines.pop() ?? ""
      for (const line of lines) {
        const paneID = line.trim()
        if (paneID.startsWith("%")) onPane(paneID)
      }
    })
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk })
    child.on("error", reject)
    child.on("close", (code, signal) => {
      if (code === 0) resolve()
      else reject(new Error(`tmux split-window failed (${signal ?? code})${stderr.trim() ? `: ${stderr.trim()}` : ""}`))
    })
  })
}

export async function editInSplit(
  pane: string,
  cwd: string,
  original: string,
  accept: (draft: string) => boolean,
  options?: { sizePercent?: number; onSize?: (percent: number) => Promise<void> },
): Promise<EditResult> {
  const editor = editorCommand()
  const size = Math.min(60, Math.max(15, Math.round(options?.sizePercent ?? 33)))
  const directory = await mkdtemp(join(tmpdir(), "opencode-draft-"))
  const file = join(directory, "prompt.md")
  let keep = false
  let poll: ReturnType<typeof setInterval> | undefined
  let initialSize: number | undefined
  let lastSize: number | undefined
  let measuring = false
  try {
    await writeFile(file, original, { mode: 0o600 })
    try {
      await runSplit(
        ["split-window", "-v", "-l", `${size}%`, "-W", "-P", "-F", "#{pane_id}", "-t", pane, "-c", cwd, ...withCloseOnSave(editor, file), file],
        (editorPane) => {
          if (!options?.onSize) return
          const track = async () => {
            if (measuring) return
            measuring = true
            try {
              const { stdout } = await exec("tmux", [
                "display-message", "-p", "-t", editorPane, "#{pane_height} #{window_height}",
              ])
              const [height, windowHeight] = stdout.trim().split(/\s+/).map(Number)
              if (poll && height > 0 && windowHeight > 0) {
                lastSize = Math.min(60, Math.max(15, Math.round(height / windowHeight * 100)))
                initialSize ??= lastSize
              }
            } catch {
              // The pane may already be closing; the last reported size stands.
            } finally {
              measuring = false
            }
          }
          poll = setInterval(() => void track(), 250)
          void track()
        },
      )
    } catch (error) {
      if (await readFile(file, "utf8").catch(() => original) === original) throw error
      keep = true
      throw new Error(`${error instanceof Error ? error.message : String(error)}. Edited copy saved at ${file}`, {
        cause: error,
      })
    } finally {
      if (poll) clearInterval(poll)
      poll = undefined
      // Do not save rounding from tmux's initial layout or intermediate sizes.
      if (lastSize !== undefined && lastSize !== initialSize) await options?.onSize?.(lastSize)
    }
    const didSave = await readFile(`${file}.saved`, "utf8").then(() => true, () => false)
    const saved = await readFile(file, "utf8")
    if (saved === original) return { status: "unchanged", saved: didSave }

    // Neovim adds a final newline when writing a file that didn't have one.
    const draft = original.endsWith("\n") ? saved : saved.replace(/\r?\n$/, "")
    if (draft === original) return { status: "unchanged", saved: didSave }
    if (!accept(draft)) {
      keep = true
      return { status: "kept", path: file }
    }
    return { status: "imported", saved: didSave }
  } finally {
    if (!keep) await rm(directory, { recursive: true, force: true }).catch(() => undefined)
  }
}
