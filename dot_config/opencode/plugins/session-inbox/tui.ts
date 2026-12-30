import { execFile } from "node:child_process"
import { mkdtempSync, rmdirSync, rmSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { promisify } from "node:util"
import { Plugin } from "@opencode/plugin/tui"
import { createEffect, createSignal, onCleanup } from "solid-js"

const exec = promisify(execFile)
const paneSessions = "@opencode-notification-sessions"

export default Plugin.define({
  id: "dotfiles.session-inbox",
  setup(context) {
    const pane = process.env.TMUX_PANE
    if (!pane) return

    context.ui.slot({
      append: "app",
      render() {
        const directory = mkdtempSync(join(process.env.XDG_RUNTIME_DIR || tmpdir(), "opencode-focus-"))
        const socket = join(directory, "tab.sock")
        const [endpoint, setEndpoint] = createSignal("")
        let openSessions = new Set<string>()
        let disposed = false
        const server = createServer((request, response) => {
          if (!disposed && request.method === "GET" && request.url === "/inbox") {
            const tabs = new Map(context.ui.tabs.list().map((tab) => [tab.sessionID, tab]))
            const entries = [...openSessions].flatMap((id) => {
              const family = context.data.session.family(id)
              const session = context.data.session.get(id)
              const tab = tabs.get(id)
              let status: string | undefined
              if (family.some((member) => context.data.session.permission.list(member)?.length)) status = "approval"
              else if (family.some((member) => context.data.session.form.list(member)?.length)) status = "question"
              else if (tab?.unread === "error") status = "error"
              else if (tab?.unread === "activity") {
                status = session?.outcome === "succeeded" && !tab.busy ? "ready" : "unread"
              }
              return [{
                id,
                status: status ?? null,
                title: tab?.title || session?.title || "Untitled session",
                project: basename(session?.location.directory ?? context.location?.directory ?? ""),
              }]
            })
            response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(entries))
            return
          }
          const sessionID = request.url?.slice(1) ?? ""
          // The session menu can select an existing tab, but cannot open a new session here.
          if (disposed || request.method !== "POST" || !openSessions.has(sessionID)) {
            response.writeHead(404).end()
            return
          }
          if (!context.ui.tabs.focus(sessionID)) {
            context.ui.router.navigate({ type: "session", sessionID })
          }
          response.writeHead(204).end()
        })
        server.setTimeout(1000)
        server.on("error", () => setEndpoint(""))
        server.listen(socket, () => {
          if (!disposed) setEndpoint(socket)
        })
        server.unref()

        let previous: string | undefined
        let update = Promise.resolve()
        const setSessions = (sessions: string) => {
          const args = sessions ? ["set-option", "-p", "-t", pane, paneSessions, sessions]
            : ["set-option", "-pu", "-t", pane, paneSessions]
          update = update.then(async () => {
            await exec("tmux", args, { timeout: 1500 })
          }).catch(() => {
            // The tmux pane can disappear before this write reaches it.
          })
        }

        createEffect(() => {
          const ids = new Set(context.ui.tabs.list().map((tab) => tab.sessionID))
          const route = context.ui.router.current()
          if (route.type === "session") ids.add(context.data.session.root(route.sessionID))
          openSessions = ids
          const address = endpoint()
          const sessions = [...ids].sort().join(" ")
          const registration = sessions && address ? `${sessions}\t${address}` : sessions
          if (registration === previous) return
          previous = registration
          setSessions(registration)
        })
        onCleanup(() => {
          disposed = true
          setSessions("")
          server.close(() => {
            rmSync(socket, { force: true })
            rmdirSync(directory)
          })
        })
        return null
      },
    })
  },
})
