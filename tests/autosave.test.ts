import assert from "node:assert/strict"
import { createAutosave, bindAutosaveLifecycle, autosaveStatusText, type AutosaveStatus } from "../src/utils/autosave"
import { createProjectStorage } from "../src/utils/projectStorage"
import { createProjectSaveSnapshot } from "../src/utils/projectSaveSnapshot"
import { createRepresentativeLongProject } from "./fixtures/longProject"

function clock() {
  let now = 0, id = 0
  const tasks = new Map<number, { at: number; callback: () => void }>()
  return {
    get now() { return now }, get count() { return tasks.size },
    setTimeout(callback: () => void, delay: number) { tasks.set(++id, { at: now + delay, callback }); return id },
    clearTimeout(id: number) { tasks.delete(id) },
    advance(ms: number) {
      const target = now + ms
      while (true) {
        const next = [...tasks].sort((a, b) => a[1].at - b[1].at).find(([, task]) => task.at <= target)
        if (!next) break
        now = next[1].at; tasks.delete(next[0]); next[1].callback()
      }
      now = target
    }
  }
}
function fixture(persisted = true) {
  const timers = clock()
  const writes: { at: number; text: string }[] = []
  const states: AutosaveStatus[] = []
  let allowed = true, fail = false
  const initial = { text: "initial" }
  const autosave = createAutosave({ initial, persisted, timers, canWrite: () => allowed,
    write: value => { writes.push({ at: timers.now, text: value.text }); return !fail }, onStatus: value => states.push(value) })
  autosave.start()
  return { autosave, initial, timers, writes, states, allow(value: boolean) { allowed = value }, fail(value: boolean) { fail = value } }
}

const unchanged = fixture()
unchanged.autosave.update(unchanged.initial)
unchanged.timers.advance(10000)
assert.equal(unchanged.writes.length, 0)
assert.equal(unchanged.autosave.pending, false)
const initial = fixture(false)
initial.timers.advance(699); assert.equal(initial.writes.length, 0)
initial.timers.advance(1); assert.deepEqual(initial.writes, [{ at: 700, text: "initial" }])

const burst = fixture()
burst.autosave.update({ text: "a" }); burst.timers.advance(500)
burst.autosave.update({ text: "ab" }); burst.timers.advance(699)
assert.equal(burst.writes.length, 0)
burst.timers.advance(1)
assert.deepEqual(burst.writes, [{ at: 1200, text: "ab" }])
assert.equal(burst.autosave.persistedRevision, burst.autosave.revision)
assert.equal(burst.timers.count, 0)

const continuous = fixture()
for (let index = 0; index < 25; index++) {
  continuous.autosave.update({ text: `${index}` })
  continuous.timers.advance(250)
}
assert.deepEqual(continuous.writes, [{ at: 3000, text: "11" }, { at: 6000, text: "23" }])
continuous.timers.advance(450)
assert.deepEqual(continuous.writes[2], { at: 6700, text: "24" })

const failure = fixture()
failure.fail(true); failure.autosave.update({ text: "unsaved" }); failure.timers.advance(700)
assert.equal(failure.autosave.status.phase, "error")
assert.equal(failure.autosave.pending, true)
assert.equal(failure.autosave.persistedRevision, 0)
assert.equal(failure.timers.count, 0, "do not spin retry timers while idle")
failure.autosave.update({ text: "latest" })
assert.ok(autosaveStatusText(failure.autosave.status).includes("失败"))
failure.fail(false); assert.equal(failure.autosave.flush(), true)
assert.equal(failure.writes.at(-1)?.text, "latest")
assert.deepEqual(failure.autosave.status, { phase: "saved", hasFailure: false })
failure.autosave.flush(); assert.equal(failure.writes.length, 2, "duplicate lifecycle flush is a no-op")

const switching = fixture()
switching.autosave.update({ text: "old pending" }); switching.timers.advance(500)
switching.autosave.replace({ text: "new project" }, false)
switching.timers.advance(699); assert.equal(switching.writes.length, 0)
switching.timers.advance(1); assert.equal(switching.writes[0].text, "new project")
switching.autosave.replace({ text: "already explicitly saved" }, true)
switching.timers.advance(4000); assert.equal(switching.writes.length, 1)
switching.autosave.suspend(); switching.autosave.flush()
switching.timers.advance(4000); assert.equal(switching.writes.length, 1)
switching.autosave.update({ text: "edit after clear" }); switching.timers.advance(700)
assert.equal(switching.writes.at(-1)?.text, "edit after clear")

const stopped = fixture()
stopped.autosave.update({ text: "StrictMode remount" }); stopped.autosave.stop()
stopped.timers.advance(4000); assert.equal(stopped.writes.length, 0)
stopped.autosave.start(); stopped.timers.advance(700)
assert.equal(stopped.writes.length, 1)

const forbidden = fixture()
forbidden.autosave.update({ text: "pending" }); forbidden.allow(false)
forbidden.timers.advance(700); forbidden.autosave.flush()
assert.equal(forbidden.writes.length, 0)
assert.equal(forbidden.autosave.status.phase, "blocked")

// Real S1 guard + serializer integration on a representative 10k project.
const project = createRepresentativeLongProject()
const timers = clock()
let serialized = JSON.stringify(project), serializations = 0, storedWrites = 0
const storage = createProjectStorage({ kind: "valid", project, raw: serialized }, () => ({
  getItem: () => serialized,
  setItem: (_key, text) => { storedWrites++; serialized = text }, removeItem() {}
}), { canWrite: () => true, onConflict() { throw Error("unexpected conflict") } })
const auto = createAutosave({ initial: project, persisted: true, timers, canWrite: () => !storage.blocked,
  write: latest => storage.save(createProjectSaveSnapshot(latest)), onStatus() {} })
const nativeStringify = JSON.stringify
JSON.stringify = ((value, replacer, space) => {
  if (value && Array.isArray(value.lines) && value.settings) serializations++
  return nativeStringify(value, replacer, space)
}) as typeof JSON.stringify
let latest = project
try {
  auto.start()
  for (let i = 0; i < 100; i++) {
    latest = { ...latest, lines: latest.lines.map((line, index) => index === 4 ? { ...line, content: `输入 ${i}` } : line) }
    auto.update(latest); timers.advance(10)
  }
  assert.equal(serializations, 0, "100 live updates perform no autosave serialization")
  assert.equal(storedWrites, 0)
  auto.flush(); assert.equal(serializations, 1); assert.equal(storedWrites, 1)
} finally {
  JSON.stringify = nativeStringify
}
assert.equal(JSON.parse(serialized).lines[4].content, "输入 99")
const protectedStorage = createProjectStorage({ kind: "invalid", raw: "broken", reason: "json" }, () => ({
  getItem: () => "broken", setItem() { throw Error("must never write") }, removeItem() { throw Error("must never remove") }
}), { canWrite: () => true, onConflict() {} })
let attempts = 0
const protectedAuto = createAutosave({ initial: project, persisted: false, timers, canWrite: () => !protectedStorage.blocked,
  write: value => { attempts++; return protectedStorage.save(value) }, onStatus() {} })
protectedAuto.start(); protectedAuto.update(latest); timers.advance(5000); protectedAuto.flush()
assert.equal(attempts, 0)

// Lifecycle listener routing/cleanup with real EventTargets; not a real page exit test.
const page = Object.assign(new EventTarget(), { visibilityState: "visible" })
const host = new EventTarget()
const life = fixture()
const cleanup = bindAutosaveLifecycle(life.autosave, page as unknown as Document, host as unknown as Window)
life.autosave.update({ text: "hidden latest" })
page.dispatchEvent(new Event("visibilitychange")); assert.equal(life.writes.length, 0)
page.visibilityState = "hidden"; page.dispatchEvent(new Event("visibilitychange"))
assert.equal(life.writes.at(-1)?.text, "hidden latest")
host.dispatchEvent(new Event("pagehide")); assert.equal(life.writes.length, 1)
life.autosave.update({ text: "pagehide latest" }); host.dispatchEvent(new Event("pagehide"))
assert.equal(life.writes.at(-1)?.text, "pagehide latest")
cleanup(); life.autosave.update({ text: "after cleanup" }); host.dispatchEvent(new Event("pagehide")); life.timers.advance(5000)
assert.equal(life.writes.length, 2)
const throwing = createAutosave({ initial: 1, persisted: false, canWrite: () => true, onStatus() {}, write() { throw Error("snapshot failed") } })
assert.equal(throwing.flush(), false); assert.equal(throwing.persistedRevision, null)
assert.equal(throwing.status.phase, "error")
console.log("Bounded autosave, lifecycle routing, recovery guard and 10k serialization tests passed")
