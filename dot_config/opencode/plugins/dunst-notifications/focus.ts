import { execFile } from "node:child_process"
import { access, constants } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

const exec = promisify(execFile)
const helper = join(homedir(), ".local/bin/opencode-notification-focus")
const options = { timeout: 8000 }
export async function canFocusSession(sessionID: string) {
  try {
    await access(helper, constants.X_OK)
    await exec(helper, ["--check", sessionID], options)
    return true
  } catch {
    return false
  }
}

export async function focusSession(sessionID: string) {
  await exec(helper, [sessionID], options)
}
