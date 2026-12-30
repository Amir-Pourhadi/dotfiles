import { execFile } from "node:child_process"
import { homedir } from "node:os"
import { join } from "node:path"
import { Plugin } from "@opencode/plugin"
import { canFocusSession, focusSession } from "./focus"

const notificationTypes = [
  "permission.asked", "form.created", "session.execution.succeeded", "session.execution.failed",
] as const
const notifications = {
  "permission.asked": { body: "Waiting for your approval", icon: "opencode-notif-approval.svg" },
  "form.created": { body: "Waiting for your answer", icon: "opencode-notif-question.svg" },
  "session.execution.succeeded": { body: "Response ready", icon: "opencode-notif-ready.svg" },
  "session.execution.failed": { body: "The last request failed", icon: "opencode-notif-failed.svg" },
} satisfies Record<(typeof notificationTypes)[number], { body: string; icon: string }>

export default Plugin.define({
  id: "dotfiles.dunst-notifications",
  setup(context) {
    if (process.platform !== "linux") return

    const iconDir = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "icons")
    const controller = new AbortController()
    const { signal } = controller
    const runningChildren = new Map<string, string>()
    const events = context.event.subscribe({
      signal,
      types: [
        ...notificationTypes, "session.execution.started", "session.execution.interrupted", "session.deleted",
      ],
    })

    const listen = async () => {
      for await (const event of events) {
        const sessionID = event.type === "form.created" ? event.data.form.sessionID : event.data.sessionID
        if (!sessionID) continue

        if (event.type === "session.execution.interrupted" || event.type === "session.deleted") {
          runningChildren.delete(sessionID)
          continue
        }
        const completed = event.type === "session.execution.succeeded"
        if (completed || event.type === "session.execution.failed") runningChildren.delete(sessionID)

        try {
          // Each location loads its own plugin instance, but the event stream is shared.
          const session = await context.session.get({ sessionID }, { signal })
          if (session.location.directory !== context.location.directory) continue

          if (event.type === "session.execution.started") {
            if (session.parentID) runningChildren.set(sessionID, session.parentID)
            continue
          }
          if (completed) {
            // A direct child's result wakes its parent for another turn.
            if (session.parentID || [...runningChildren.values()].includes(sessionID)) continue
          }

          const { body, icon } = notifications[event.type]
          let root = session
          while (root.parentID) root = await context.session.get({ sessionID: root.parentID }, { signal })

          // Use the same name as the OpenCode tab; don't include prompt or tool text.
          const title = root.title
            ?.replace(/\s+/g, " ")
            .replaceAll("\0", "")
            .trim()
            .slice(0, 100)
          const action = await canFocusSession(root.id)
          if (signal.aborted) return

          execFile(
            "notify-send",
            [
              "--app-name=OpenCode",
              `--category=opencode.focus.${root.id}`,
              `--hint=string:x-dunst-stack-tag:opencode.${sessionID}.${event.type}`,
              `--icon=${join(iconDir, icon)}`,
              `--expire-time=${completed ? 5000 : 15000}`,
              ...(action ? ["--action=default=Focus OpenCode"] : []),
              "--", title || "OpenCode", body,
            ],
            { signal, timeout: action ? 300_000 : 5000 },
            (error, stdout) => {
              if (!signal.aborted && !error && stdout.trim() === "default") {
                void focusSession(root.id).catch((error) => console.warn("OpenCode could not focus its terminal", error))
              } else if (error && !signal.aborted && !error.killed) {
                console.warn("OpenCode could not send a desktop notification", error.code)
              }
            },
          )
        } catch (error) {
          if (!signal.aborted) console.warn("OpenCode could not look up a notification's session", sessionID, error)
        }
      }
    }

    void listen().catch((error) => {
      if (!signal.aborted) console.warn("OpenCode desktop notification stream stopped", error)
    })
    return () => controller.abort()
  },
})
