import assert from "node:assert/strict"
import { createSingleWriter, bindSingleWriterLifecycle, WRITER_LOCK_NAME, type WriterLocks } from "../src/utils/singleWriter"
import { createProjectStorage, readLocalProject, STORAGE_KEY } from "../src/utils/projectStorage"
import { createLongProject } from "./fixtures/longProject"
import type { VNProject } from "../src/types"

const tick = () => new Promise<void>(resolve => setImmediate(resolve))
class Locks {
  held = false
  calls = 0
  maxHolders = 0
  api = { request: async (name: string, options: LockOptions, callback: (lock: Lock | null) => Promise<void>) => {
    assert.equal(name, WRITER_LOCK_NAME)
    assert.deepEqual(options, { mode: "exclusive", ifAvailable: true })
    this.calls++
    await Promise.resolve()
    if (this.held) return callback(null)
    this.held = true; this.maxHolders = Math.max(this.maxHolders, 1)
    try { await callback({ name, mode: "exclusive" } as Lock) } finally { this.held = false }
  } } as unknown as WriterLocks
}

async function main() {
  const locks = new Locks()
  let raw = JSON.stringify(createLongProject(2)), writes = 0
  const provider = () => ({ getItem: () => raw, setItem: (_key: string, value: string) => { writes++; raw = value }, removeItem: () => { raw = "" } })
  const normalize = (value: unknown) => value as VNProject
  function instance() {
    let loaded = readLocalProject(normalize, provider)
    let adoptions = 0
    const writer = createSingleWriter({ getLocks: () => locks.api, onState() {}, onAcquired() {
      loaded = readLocalProject(normalize, provider); storage.reset(loaded); adoptions++
    } })
    const storage = createProjectStorage(loaded, provider, { canWrite: () => writer.canWrite, onConflict: () => writer.conflict() })
    return { writer, storage, get loaded() { return loaded }, get adoptions() { return adoptions } }
  }
  const a = instance(), b = instance()
  a.writer.start(); b.writer.start()
  assert.equal(a.writer.canWrite, false, "no write before the async grant and fresh read")
  assert.equal(a.storage.save(createLongProject(2)), false)
  await tick()
  assert.equal(a.writer.state, "writer"); assert.equal(b.writer.state, "readonly")
  assert.equal(a.adoptions, 1); assert.equal(b.adoptions, 0)
  assert.equal("clear" in b.storage, false, "No project deletion API is exposed")
  assert.equal(b.storage.replaceAfterConfirmation(createLongProject(3)), false)
  assert.equal(b.storage.save(createLongProject(3)), false)
  assert.equal(writes, 0)
  const changed = { ...createLongProject(2), title: "fresh winner" }
  assert.equal(a.storage.save(changed), true)
  const oldPermission = a.writer.epoch
  a.writer.release(); await tick()
  assert.equal(a.writer.isCurrent(oldPermission), false)
  b.writer.acquire(); await tick()
  assert.equal(b.writer.state, "writer")
  assert.equal(b.loaded.kind === "valid" && b.loaded.project.title, "fresh winner")
  assert.equal(b.storage.save({ ...changed, title: "second writer" }), true)
  assert.equal(a.storage.save(changed), false)
  assert.equal(locks.maxHolders, 1)

  // Ignore stale storage event payloads: always compare current actual storage.
  assert.equal(b.storage.checkExternal(), "same")
  raw = JSON.stringify({ ...changed, title: "external legacy writer" })
  assert.equal(b.storage.save(changed), false, "detect a change even before storage event delivery")
  assert.equal(b.writer.state, "conflict")
  assert.equal(JSON.parse(raw).title, "external legacy writer")
  assert.equal("clear" in b.storage, false, "No project deletion API is exposed")
  assert.equal(b.storage.replaceAfterConfirmation(changed), false)
  await tick()
  b.writer.acquire(); await tick()
  assert.equal(b.writer.state, "writer")
  assert.equal(b.loaded.kind === "valid" && b.loaded.project.title, "external legacy writer")
  const permission = b.writer.epoch
  b.writer.pause(true); assert.equal(b.writer.isCurrent(permission), false)
  await tick(); b.writer.resume(); await tick()
  assert.equal(b.writer.state, "writer")
  b.writer.pause(false); await tick(); b.writer.resume(); await tick()
  assert.equal(b.writer.state, "conflict", "do not discard unsaved memory on failed page-exit save")
  b.writer.stop(); a.writer.stop(); await tick()

  const strictLocks = new Locks()
  let count = 0
  const strict = createSingleWriter({ getLocks: () => strictLocks.api, onAcquired() { count++ }, onState() {} })
  strict.start(); strict.stop(); strict.start(); await tick()
  assert.equal(strict.state, "writer", "drain the stale self-request, then acquire")
  assert.equal(count, 1)
  const staleToken = strict.epoch
  strict.stop(); await tick()
  assert.equal(strict.isCurrent(staleToken), false)
  assert.equal(strictLocks.held, false)

  for (const getLocks of [() => undefined, () => { throw Error("denied") }, () => ({ request: () => Promise.reject(Error("lock failure")) } as unknown as WriterLocks)]) {
    const unsupported = createSingleWriter({ getLocks, onAcquired() { throw Error("must not load") }, onState() {} })
    unsupported.start(); await tick()
    assert.equal(unsupported.state, "unavailable")
    assert.equal(unsupported.canWrite, false)
    unsupported.stop()
  }
  const noAuthority = createProjectStorage({ kind: "missing" }, provider)
  assert.equal(noAuthority.save(changed), false, "storage boundary defaults to readonly")

  const page = Object.assign(new EventTarget(), { visibilityState: "visible" })
  const host = new EventTarget()
  let flushes = 0, checks = 0, loads = 0
  const lifecycleWriter = createSingleWriter({ getLocks: () => newLocks.api, onAcquired() { loads++ }, onState() {} })
  const newLocks = new Locks()
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: provider() })
  const clean = bindSingleWriterLifecycle(lifecycleWriter, { beforePause: () => { flushes++; return true }, checkExternal: () => { checks++ } }, page as unknown as Document, host as unknown as Window)
  await tick(); assert.equal(lifecycleWriter.canWrite, true)
  page.visibilityState = "hidden"; page.dispatchEvent(new Event("visibilitychange"))
  assert.equal(lifecycleWriter.canWrite, true, "hidden alone does not give away the lease")
  host.dispatchEvent(Object.assign(new Event("storage"), { key: "ui", storageArea: localStorage }))
  assert.equal(checks, 0)
  host.dispatchEvent(Object.assign(new Event("storage"), { key: STORAGE_KEY, storageArea: localStorage }))
  assert.equal(checks, 1)
  host.dispatchEvent(new Event("pagehide")); await tick()
  assert.equal(flushes, 1); assert.equal(lifecycleWriter.state, "paused")
  host.dispatchEvent(new Event("pageshow")); await tick()
  assert.equal(loads, 2); assert.equal(lifecycleWriter.canWrite, true)
  page.dispatchEvent(new Event("freeze")); await tick()
  page.dispatchEvent(new Event("resume")); await tick()
  assert.equal(loads, 3)
  clean(); await tick()
  host.dispatchEvent(new Event("pageshow")); host.dispatchEvent(new Event("focus"))
  assert.equal(lifecycleWriter.canWrite, false)
  assert.equal(newLocks.held, false)

  // Closing the owner needs no permission-management UI. Returning to an ordinary
  // readonly viewer retries once, adopts latest data, and never revives conflicts.
  const returnLocks = new Locks()
  let latest = "before owner save", adopted = ""
  const owner = createSingleWriter({ getLocks: () => returnLocks.api, onState() {}, onAcquired() {} })
  const viewer = createSingleWriter({ getLocks: () => returnLocks.api, onState() {}, onAcquired() { adopted = latest } })
  const viewPage = Object.assign(new EventTarget(), { visibilityState: "visible" })
  const viewHost = new EventTarget()
  owner.start()
  const closeViewer = bindSingleWriterLifecycle(viewer, { beforePause: () => true, checkExternal() {} }, viewPage as unknown as Document, viewHost as unknown as Window)
  await tick()
  assert.equal(viewer.state, "readonly")
  viewHost.dispatchEvent(new Event("focus")); await tick()
  assert.equal(viewer.state, "readonly", "returning cannot steal an active owner's lock")
  latest = "owner's latest saved text"
  owner.stop(); await tick()
  viewPage.visibilityState = "hidden"; viewPage.dispatchEvent(new Event("visibilitychange")); await tick()
  assert.equal(viewer.state, "readonly", "hidden viewers do not attempt acquisition")
  viewPage.visibilityState = "visible"; viewPage.dispatchEvent(new Event("visibilitychange")); await tick()
  assert.equal(viewer.state, "writer")
  assert.equal(adopted, latest, "latest data is adopted before enabling edits")
  viewer.conflict(); await tick()
  viewHost.dispatchEvent(new Event("focus")); viewHost.dispatchEvent(new Event("pageshow")); await tick()
  assert.equal(viewer.state, "conflict", "returning must never discard a conflicting unsaved copy")
  closeViewer(); await tick()
  delete (globalThis as { localStorage?: unknown }).localStorage
  console.log("Single-writer lease, fresh adoption, external-write guard and lifecycle tests passed")
}
main().catch(error => { console.error(error); process.exitCode = 1 })
