import assert from "node:assert/strict"
import { createProjectStorage as createGuardedStorage, readLocalProject, STORAGE_KEY } from "../src/utils/projectStorage"
import { validateProjectLike } from "../src/utils/projectValidation"
import { migrateProject } from "../src/utils/projectMigration"
import { createLongProject } from "./fixtures/longProject"
import { downloadRecoveryBackup } from "../src/utils/recoveryBackup"

const createProjectStorage = (initial: Parameters<typeof createGuardedStorage>[0], storage: Parameters<typeof createGuardedStorage>[1]) =>
  createGuardedStorage(initial, storage, { canWrite: () => true, onConflict() {} })
const project = createLongProject(3)
const normalize = (value: unknown) => validateProjectLike(value) ? migrateProject(value as typeof project) : null
function mockStorage(raw: string | null) {
  let value = raw
  let reads = 0, writes = 0, removes = 0
  let failRead = false, failWrite = false
  const provider = () => ({
    getItem(key: string) { assert.equal(key, STORAGE_KEY); reads++; if (failRead) throw Error("read denied"); return value },
    setItem(key: string, next: string) { assert.equal(key, STORAGE_KEY); if (failWrite) throw Error("quota"); writes++; value = next },
    removeItem(key: string) { assert.equal(key, STORAGE_KEY); removes++; value = null }
  })
  return { provider, get value() { return value }, get writes() { return writes }, get removes() { return removes }, get reads() { return reads },
    readFailure(value: boolean) { failRead = value }, writeFailure(value: boolean) { failWrite = value } }
}

for (const raw of [null, JSON.stringify(project)]) {
  const mock = mockStorage(raw)
  const result = readLocalProject(normalize, mock.provider)
  assert.equal(result.kind, raw === null ? "missing" : "valid")
  const session = createProjectStorage(result, mock.provider)
  assert.equal(session.blocked, false)
  assert.equal(session.save(project), true)
  assert.equal(mock.value, JSON.stringify(project))
  mock.writeFailure(true)
  assert.equal(session.save(project), false)
}

for (const raw of ["", "{损坏 JSON\n", "null", "[]", '{"lines":"bad"}', '{"lines":[null]}',
  JSON.stringify({ ...project, version: 2 }), JSON.stringify({ ...project, version: "future" })]) {
  const mock = mockStorage(raw)
  const result = readLocalProject(normalize, mock.provider)
  assert.equal(result.kind, "invalid", raw)
  if (result.kind === "invalid") assert.equal(result.raw, raw)
  const session = createProjectStorage(result, mock.provider)
  // Repeated autosave attempts, including a stale callback, cannot bypass protection.
  const scheduledSave = () => session.save(project)
  for (let i = 0; i < 4; i++) assert.equal(scheduledSave(), false)
  assert.equal("clear" in session, false, "No unused slot-deletion API is exposed")
  assert.equal(mock.value, raw)
  assert.equal(mock.writes, 0)
  assert.equal(mock.removes, 0)
  // Cancel means not invoking replacement; a write failure must not open the gate.
  assert.equal(session.blocked, true)
  mock.writeFailure(true)
  assert.equal(session.replaceAfterConfirmation(project), false)
  assert.equal(session.blocked, true)
  assert.equal(mock.value, raw)
  mock.writeFailure(false)
  assert.equal(session.replaceAfterConfirmation(project), true)
  assert.equal(session.blocked, false)
  assert.equal(mock.value, JSON.stringify(project))
  assert.equal(session.save({ ...project, title: "继续编辑" }), true)
}

const unavailable = mockStorage("unreadable original")
unavailable.readFailure(true)
const failedRead = readLocalProject(normalize, unavailable.provider)
assert.deepEqual(failedRead, { kind: "unavailable" })
const blocked = createProjectStorage(failedRead, unavailable.provider)
assert.equal(blocked.save(project), false)
assert.equal(blocked.replaceAfterConfirmation(project), false)
assert.equal(unavailable.value, "unreadable original")
assert.equal(blocked.blocked, true)
unavailable.readFailure(false)
assert.equal(blocked.replaceAfterConfirmation(project), true)
assert.equal(blocked.blocked, false)
assert.equal(readLocalProject(normalize, () => { throw Error("getter denied") }).kind, "unavailable")
assert.equal(readLocalProject(() => { throw Error("migration failed") }, mockStorage(JSON.stringify(project)).provider).kind, "invalid")
assert.equal(readLocalProject(normalize, mockStorage(JSON.stringify({ lines: [] })).provider).kind, "valid", "legacy missing version")

const raw = " \uFEFF{\"损坏\":\n😀\\n\"x\" "
let downloaded = ""
assert.equal(downloadRecoveryBackup(raw, content => { downloaded = content }), true)
assert.equal(downloaded, raw)
assert.equal(downloadRecoveryBackup(raw, () => { throw Error("download denied") }), false)
console.log("Project recovery/storage protection tests passed")
