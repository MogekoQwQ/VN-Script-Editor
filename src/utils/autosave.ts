export const AUTOSAVE_DELAY_MS = 700
export const AUTOSAVE_MAX_WAIT_MS = 3000

export type AutosaveStatus = {
  phase: "idle" | "pending" | "saving" | "saved" | "error" | "blocked"
  hasFailure: boolean
}
type TimerApi = {
  setTimeout: (callback: () => void, delay: number) => number
  clearTimeout: (id: number) => void
}

// Immutable values are tracked by reference/revision; no serialization on update.
// Timers bound the wait for an attempt, not the duration or success of storage I/O.
export function createAutosave<T>(options: {
  initial: T
  persisted: boolean
  canWrite: () => boolean
  write: (value: T) => boolean
  onStatus: (status: AutosaveStatus) => void
  timers?: TimerApi
}) {
  const timers = options.timers ?? {
    setTimeout: (callback, delay) => window.setTimeout(callback, delay),
    clearTimeout: id => window.clearTimeout(id)
  }
  let latest = options.initial
  let revision = 0
  let persistedRevision: number | null = options.persisted ? 0 : null
  let active = false
  let suspended = false
  let trailing: number | null = null
  let deadline: number | null = null
  let status: AutosaveStatus = {
    phase: !options.canWrite() ? "blocked" : options.persisted ? "saved" : "pending",
    hasFailure: false
  }
  const dirty = () => persistedRevision !== revision && !suspended
  function publish(phase: AutosaveStatus["phase"], hasFailure = status.hasFailure) {
    if (status.phase === phase && status.hasFailure === hasFailure) return
    status = { phase, hasFailure }
    options.onStatus(status)
  }
  function cancelTimers() {
    if (trailing !== null) timers.clearTimeout(trailing)
    if (deadline !== null) timers.clearTimeout(deadline)
    trailing = deadline = null
  }
  function schedule() {
    if (!options.canWrite()) { cancelTimers(); publish("blocked"); return }
    if (!active || !dirty()) return
    if (trailing !== null) timers.clearTimeout(trailing)
    trailing = timers.setTimeout(flush, AUTOSAVE_DELAY_MS)
    if (deadline === null) deadline = timers.setTimeout(flush, AUTOSAVE_MAX_WAIT_MS)
  }
  function flush(): boolean {
    cancelTimers()
    if (!options.canWrite()) { publish("blocked"); return false }
    if (!dirty()) return true
    const savingRevision = revision
    const value = latest
    publish("saving")
    let success = false
    try { success = options.write(value) } catch { /* Keep unsaved data pending. */ }
    if (success) {
      persistedRevision = savingRevision
      publish(dirty() ? "pending" : "saved", false)
    } else publish("error", true)
    // A synchronous subscriber may have queued a newer revision during write.
    if (revision !== savingRevision) schedule()
    return success
  }
  return {
    get status() { return status },
    get revision() { return revision },
    get persistedRevision() { return persistedRevision },
    get pending() { return dirty() },
    start() {
      active = true
      publish(!options.canWrite() ? "blocked" : suspended ? "idle" : dirty() ? status.hasFailure ? "error" : "pending" : "saved")
      schedule()
    },
    stop() { active = false; cancelTimers() },
    update(value: T) {
      if (value === latest) return
      latest = value
      revision++
      suspended = false
      publish(options.canWrite() ? "pending" : "blocked")
      schedule()
    },
    replace(value: T, persisted: boolean) {
      cancelTimers()
      latest = value
      revision++
      persistedRevision = persisted ? revision : null
      suspended = false
      publish(!options.canWrite() ? "blocked" : persisted ? "saved" : "pending", false)
      schedule()
    },
    suspend() { cancelTimers(); suspended = true; persistedRevision = null; publish("idle", false) },
    flush
  }
}

export function autosaveStatusText(status: AutosaveStatus): string {
  switch (status.phase) {
    case "pending": return status.hasFailure ? "上次本地保存失败，等待重试" : "等待自动保存"
    case "saving": return status.hasFailure ? "正在重试本地保存" : "正在保存到本地"
    case "saved": return "已保存到本地"
    case "error": return "本地保存失败，请重试或导出项目备份"
    case "blocked": return "本地写入已暂停"
    case "idle": return "未保存"
  }
}

export function bindAutosaveLifecycle(
  autosave: { start: () => void; stop: () => void; flush: () => boolean },
  page: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener"> = document,
  host: Pick<Window, "addEventListener" | "removeEventListener"> = window
) {
  const visibility = () => { if (page.visibilityState === "hidden") autosave.flush() }
  const pagehide = () => { autosave.flush() }
  autosave.start()
  page.addEventListener("visibilitychange", visibility)
  host.addEventListener("pagehide", pagehide)
  visibility()
  return () => {
    page.removeEventListener("visibilitychange", visibility)
    host.removeEventListener("pagehide", pagehide)
    // No flush here: React StrictMode cleanup is not a page-exit signal.
    autosave.stop()
  }
}
