import type { TextareaRenderable } from "@opentui/core"

type MarkData = {
  file?: unknown
  agent?: unknown
  skill?: unknown
  pasted?: unknown
  label?: unknown
}

export type MentionSnapshot = {
  label: string
  data: MarkData
  styleId?: number
}

export type DraftSnapshot = {
  plainText: string
  expanded: string
  markIds: string
  mentions: MentionSnapshot[]
}

function clone<T>(value: T): T {
  try {
    return JSON.parse(JSON.stringify(value)) as T
  } catch {
    return value
  }
}

function promptMarks(input: TextareaRenderable) {
  const typeId = input.extmarks.getTypeId("prompt-part")
  const marks = typeId !== null ? input.extmarks.getAllForTypeId(typeId) : input.extmarks.getAll()
  return marks.filter((mark) => mark.end > mark.start)
}

/** Expand pasted-text chips to their payloads, like the built-in editor, and snapshot mention chips. */
export function snapshotDraft(input: TextareaRenderable): DraftSnapshot {
  const plainText = input.plainText
  const marks = promptMarks(input)
  const mentions: MentionSnapshot[] = []
  let expanded = ""
  let cursor = 0

  for (const mark of marks) {
    if (mark.start < cursor) continue
    expanded += input.getTextRange(cursor, mark.start)
    const text = input.getTextRange(mark.start, mark.end)
    const data = (mark.data ?? {}) as MarkData
    if (typeof data.pasted === "string") {
      expanded += data.pasted
    } else {
      expanded += text
      if (data.file || data.agent || data.skill) {
        mentions.push({ label: text, data: clone(data), styleId: mark.styleId })
      }
    }
    cursor = mark.end
  }
  expanded += input.getTextRange(cursor, input.editBuffer.stringIndexToCellOffset(plainText.length))

  return { plainText, expanded, markIds: marks.map((mark) => mark.id).join(","), mentions }
}

/** Replace the composer text and recreate mention chips whose labels survived the edit. */
export function restoreDraft(input: TextareaRenderable, draft: string, mentions: readonly MentionSnapshot[]) {
  input.replaceText(draft)
  if (!mentions.length) return

  const typeId = input.extmarks.getTypeId("prompt-part")
  if (typeId === null) return

  let searchFrom = 0
  let created = false
  for (const mention of mentions) {
    const at = draft.indexOf(mention.label, searchFrom)
    if (at < 0) continue
    const id = input.extmarks.create({
      start: input.editBuffer.stringIndexToCellOffset(at),
      end: input.editBuffer.stringIndexToCellOffset(at + mention.label.length),
      virtual: true,
      styleId: mention.styleId,
      typeId,
      data: clone(mention.data),
    })
    if (id) created = true
    searchFrom = at + mention.label.length
  }

  // Force the host to rebind the recreated chips to prompt parts before the
  // user can send: a no-op edit at the end leaves the marks untouched.
  if (created) {
    input.gotoBufferEnd()
    input.insertText(" ")
    input.deleteCharBackward()
  }
}
