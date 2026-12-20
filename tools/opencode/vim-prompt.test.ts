import { expect, test } from "bun:test"
import type { TextareaRenderable } from "@opentui/core"
import { AdmissionTracker } from "../../dot_config/opencode/plugins/vim-prompt/admissions"
import { restoreDraft, snapshotDraft } from "../../dot_config/opencode/plugins/vim-prompt/draft"
import { parseEditorCommand, withCloseOnSave } from "../../dot_config/opencode/plugins/vim-prompt/editor"
import {
  formatKey, shortcuts, shortcutSearchText, unavailableShortcut,
} from "../../dot_config/opencode/plugins/vim-prompt/shortcuts"

test("Normal shortcuts have unique bindings and commands", () => {
  const bindings = shortcuts.flatMap(({ bind }) => bind.split(","))
  expect(new Set(bindings).size).toBe(bindings.length)
  expect(new Set(shortcuts.map(({ command }) => command)).size).toBe(shortcuts.length)
  const commands = Object.fromEntries(shortcuts.map(({ bind, command }) => [bind, command]))
  expect(commands).toMatchObject({
    a: "agent.cycle",
    "shift+a": "agent.list",
    gg: "session.first",
    "shift+t": "session.messages_last_user",
    "shift+backspace": "session.parent",
    z: "session.verbosity.cycle",
    "shift+z": "session.toggle.thinking",
  })
  expect(bindings).not.toContain("`")
  expect(shortcuts.some(({ command }) => command.startsWith("terminal."))).toBe(false)
})

test("the guide searches displayed and explicit key names", () => {
  expect(shortcutSearchText("t")).toBe("/t")
  expect(shortcutSearchText("shift+t")).toContain("/T")
  expect(shortcutSearchText("ctrl+j")).toContain("/ctrl+j")
  expect(shortcutSearchText("shift+h")).toBe("/shift+h /H")
  expect(shortcutSearchText("shift+l")).toBe("/shift+l /L")
  expect(formatKey("ctrl+j")).toBe("Ctrl+J")
  expect(unavailableShortcut("session.queued_prompts")).toBe("No queued messages.")
})

test("editor commands preserve quoted and escaped arguments", () => {
  expect(parseEditorCommand("nvim -u NONE")).toEqual(["nvim", "-u", "NONE"])
  expect(parseEditorCommand("code --wait")).toEqual(["code", "--wait"])
  expect(parseEditorCommand('"my editor" --flag="a b"')).toEqual(["my editor", "--flag=a b"])
  expect(parseEditorCommand("a\\ b c")).toEqual(["a b", "c"])
  expect(() => parseEditorCommand('"unterminated')).toThrow("Unclosed quote")
})

test("Neovim and Vim open in Insert at the end and quit on save; other editors are unchanged", () => {
  expect(withCloseOnSave(["nvim", "--clean"], "/tmp/opencode-draft-x/prompt.md")).toEqual([
    "nvim", "--clean", "--cmd",
    "autocmd BufWritePost /tmp/opencode-draft-x/prompt.md call writefile([], '/tmp/opencode-draft-x/prompt.md.saved') | quit",
    "+call cursor(line('$'), col('$'))", "+startinsert!",
  ])
  expect(withCloseOnSave(["/usr/bin/vim"], "/tmp/my dir/prompt.md")).toEqual([
    "/usr/bin/vim", "--cmd",
    "autocmd BufWritePost /tmp/my\\ dir/prompt.md call writefile([], '/tmp/my dir/prompt.md.saved') | quit",
    "+call cursor(line('$'), col('$'))", "+startinsert!",
  ])
  expect(withCloseOnSave(["code", "--wait"], "/tmp/opencode-draft-x/prompt.md")).toEqual(["code", "--wait"])
})

test("an early event does not consume the local admission; a remote event stays ignored", async () => {
  const input = {} as TextareaRenderable
  const tracker = new AdmissionTracker()
  tracker.observe("s", [], false, input)
  tracker.observe("s", [{ id: "1", type: "user" }], true, input)
  expect(tracker.take("s", "1")).toBeUndefined()
  await Promise.resolve()
  expect(tracker.take("s", "1")?.input).toBe(input)
  expect(tracker.take("s", "1")).toBeUndefined()

  tracker.observe("other", [{ id: "9", type: "user" }], false, input)
  expect(tracker.take("other", "9")).toBeUndefined()
})

test("a same-turn echo only confirms a pre-existing optimistic row", async () => {
  const input = {} as TextareaRenderable
  const tracker = new AdmissionTracker()
  const local = { id: "local", type: "user" }
  const remote = { id: "remote", type: "user" }
  tracker.observe("s", [], false, input)
  tracker.observe("s", [local], true, input)
  expect(tracker.take("s", local.id, { ...local })?.input).toBe(input)

  tracker.observe("s", [local, remote], true, input)
  expect(tracker.take("s", remote.id, remote)).toBeUndefined()
  await Promise.resolve()
  expect(tracker.take("s", remote.id, remote)).toBeUndefined()
})

test("the split editor expands pasted text and restores tracked mentions", () => {
  const created: Array<Parameters<TextareaRenderable["extmarks"]["create"]>[0]> = []
  let synced = false
  const input = {
    plainText: "hi @file.txt [Pasted]",
    editBuffer: { stringIndexToCellOffset: (index: number) => index },
    getTextRange: (start: number, end: number) => input.plainText.slice(start, end),
    extmarks: {
      getTypeId: () => 7,
      getAllForTypeId: () => [
        { id: 1, start: 3, end: 12, data: { file: { uri: "file:///file.txt" } }, styleId: 42 },
        { id: 2, start: 13, end: 21, data: { pasted: "payload text", label: "[Pasted]" }, styleId: 43 },
      ],
      create: (options: (typeof created)[number]) => created.push(options),
    },
    replaceText(text: string) { input.plainText = text },
    gotoBufferEnd() {},
    insertText() { synced = true },
    deleteCharBackward() {},
  }
  const editor = input as unknown as TextareaRenderable
  const snapshot = snapshotDraft(editor)
  expect(snapshot.expanded).toBe("hi @file.txt payload text")
  expect(snapshot.mentions.map(({ label }) => label)).toEqual(["@file.txt"])
  restoreDraft(editor, "hi @file.txt changed", snapshot.mentions)
  expect(input.plainText).toBe("hi @file.txt changed")
  expect(created).toMatchObject([{ start: 3, end: 12, data: { file: { uri: "file:///file.txt" } } }])
  expect(synced).toBe(true)
})
