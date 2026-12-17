import type { TextareaRenderable } from "@opentui/core"

type PendingItem = { readonly id: string; readonly type: string }
type Admission = { input: TextareaRenderable; ready: boolean }

/**
 * Recognizes this client's optimistic prompt admission so a successful send
 * can return to Normal mode. The TUI adds its own pending item first, then
 * receives the server's durable echo; only locally pending IDs survive to
 * the next microtask, which is how remote sends are excluded.
 */
export class AdmissionTracker {
  private observedSession: string | undefined
  private previousIDs = new Set<string>()
  private pending = new Map<string, Admission>()

  clearPending() {
    this.pending.clear()
  }

  observe(
    sessionID: string | undefined,
    items: readonly PendingItem[],
    eligible: boolean,
    input: TextareaRenderable | undefined,
  ) {
    const nextIDs = new Set(items.map((item) => item.id))
    for (const id of this.pending.keys()) {
      if (!nextIDs.has(id)) this.pending.delete(id)
    }

    if (sessionID && sessionID === this.observedSession && eligible && input) {
      const item = items.findLast((entry) => entry.type === "user" && !this.previousIDs.has(entry.id))
      if (item) {
        const candidate: Admission = { input, ready: false }
        this.pending.set(item.id, candidate)
        queueMicrotask(() => {
          candidate.ready = true
        })
      }
    }
    this.observedSession = sessionID
    this.previousIDs = nextIDs
  }

  take(sessionID: string, id: string) {
    if (sessionID !== this.observedSession) return
    const admission = this.pending.get(id)
    if (!admission) return
    this.pending.delete(id)
    return admission
  }
}
