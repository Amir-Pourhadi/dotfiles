import { execFile } from "node:child_process"
import { homedir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

const exec = promisify(execFile)
const helper = join(homedir(), ".local/bin/opencode-notification-focus")
const options = { timeout: 8000 }
export const paneSessions = "@opencode-notification-sessions"

export async function canFocusSession(sessionID: string) {
  try {
    await exec(helper, ["--check", sessionID], options)
    return true
  } catch {
    return false
  }
}

export async function focusSession(sessionID: string) {
  await exec(helper, [sessionID], options)
}
