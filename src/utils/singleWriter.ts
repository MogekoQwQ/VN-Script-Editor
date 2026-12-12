import { STORAGE_KEY } from "./projectStorage"

export const WRITER_LOCK_NAME = `${STORAGE_KEY}:writer`
export type WriterState = "checking" | "writer" | "readonly" | "unavailable" | "conflict" | "paused"
export type WriterLocks = Pick<LockManager, "request">

// No constructor effects: safe under React StrictMode. The request callback owns
// the lease until release resolves it; stale grants return without enabling writes.
export function createSingleWriter(options: {
  onAcquired: () => void
  onState: (state: WriterState) => void
  getLocks?: () => WriterLocks | undefined
}) {
  let state: WriterState = "checking"
  let active = false
  let epoch = 0
  let requesting = false
  let inflight: Promise<void> | null = null
  let release: (() => void) | null = null
  const publish = (next: WriterState) => { state = next; options.onState(next) }
  function revoke(next: WriterState) {
    epoch++
    requesting = false
    const finish = release
    release = null
    publish(next)
    finish?.()
  }
  function acquire() {
    if (!active || requesting || state === "writer") return
    const token = ++epoch
    requesting = true
    publish("checking")
    const predecessor = inflight
    const run = async () => {
      // Drain this instance's revoked request before retrying (StrictMode/BFCache).
      // Never wait in the browser lock queue behind another editing instance.
      if (predecessor) await predecessor
      if (!active || epoch !== token) return
      const locks = (options.getLocks ?? (() => navigator.locks))()
      if (!locks) { requesting = false; publish("unavailable"); return }
      await locks.request(WRITER_LOCK_NAME, { mode: "exclusive", ifAvailable: true }, async lock => {
        if (!active || epoch !== token) return
        requesting = false
        if (!lock) { publish("readonly"); return }
        options.onAcquired() // Synchronous reread/adoption while holding the lock.
        if (!active || epoch !== token) return
        const held = new Promise<void>(resolve => { release = resolve })
        publish("writer")
        await held
      })
    }
    try {
      inflight = run().catch(() => { if (active && epoch === token) revoke("unavailable") })
    } catch {
      if (active && epoch === token) revoke("unavailable")
    }
  }
  return {
    get state() { return state },
    get canWrite() { return active && state === "writer" },
    get epoch() { return epoch },
    isCurrent(token: number) { return active && state === "writer" && token === epoch },
    start() { active = true; acquire() },
    stop() { active = false; revoke("paused") },
    acquire,
    conflict() { revoke("conflict") },
    release() { revoke("readonly") },
    pause(clean: boolean) { revoke(state === "conflict" || !clean ? "conflict" : "paused") },
    // Ordinary readonly viewers can retry on return; conflicts retain unsaved memory.
    resume() { if (state === "paused" || state === "readonly") acquire() }
  }
}

export function bindSingleWriterLifecycle(
  writer: ReturnType<typeof createSingleWriter>,
  options: { beforePause: () => boolean; checkExternal: () => void },
  page: Pick<Document, "addEventListener" | "removeEventListener" | "visibilityState"> = document,
  host: Pick<Window, "addEventListener" | "removeEventListener"> = window
) {
  const pause = () => writer.pause(writer.canWrite ? options.beforePause() : true)
  const resume = () => writer.resume()
  const check = () => {
    if (page.visibilityState === "visible") { options.checkExternal(); writer.resume() }
  }
  const storage = (event: Event) => {
    const change = event as StorageEvent
    // sessionStorage/UI preference events do not affect the project lease.
    if ((change.key === STORAGE_KEY || change.key === null) && change.storageArea === localStorage) options.checkExternal()
  }
  host.addEventListener("storage", storage)
  host.addEventListener("focus", check)
  host.addEventListener("pagehide", pause)
  host.addEventListener("pageshow", resume)
  page.addEventListener("visibilitychange", check)
  page.addEventListener("freeze", pause)
  page.addEventListener("resume", resume)
  writer.start()
  return () => {
    host.removeEventListener("storage", storage)
    host.removeEventListener("focus", check)
    host.removeEventListener("pagehide", pause)
    host.removeEventListener("pageshow", resume)
    page.removeEventListener("visibilitychange", check)
    page.removeEventListener("freeze", pause)
    page.removeEventListener("resume", resume)
    writer.stop()
  }
}
