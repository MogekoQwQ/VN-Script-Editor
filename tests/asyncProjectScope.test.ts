import assert from "node:assert/strict"
import { createAsyncProjectScope } from "../src/utils/asyncProjectScope"

async function main() {
  const scope = createAsyncProjectScope()
  const oldRenderSession = scope.session
  const oldPaste = scope.begin("paste")
  const oldImport = scope.begin("import")
  scope.reset()
  assert.equal(scope.isSession(oldRenderSession), false, "old blur/change/end-edit closures must be rejected before touching new history")
  assert.equal(scope.finish(oldPaste), false)
  assert.equal(scope.finish(oldImport), false)
  assert.equal(scope.isTargetCurrent(oldPaste), false)

  const first = scope.begin("paste"), second = scope.begin("paste")
  assert.equal(scope.isCurrent(first), false, "later requests supersede unresolved requests of the same kind")
  assert.equal(scope.finish(first), false, "late failure cannot consume the new request or publish its error")
  assert.equal(scope.isCurrent(second), true)
  const imported = scope.begin("import")
  assert.equal(scope.isCurrent(second), true, "independent channels remain valid until project installation")
  assert.equal(scope.finish(imported), true)
  assert.equal(scope.finish(imported), false, "completion is consumed once")

  scope.changeTarget()
  assert.equal(scope.isCurrent(second), true)
  assert.equal(scope.isTargetCurrent(second), false, "navigation/editing cancels insertion, without retargeting")
  assert.equal(scope.finish(second), true)
  const current = scope.begin("paste")
  assert.equal(scope.isTargetCurrent(current), true)

  // Actual unresolved promises return out of order. Same-session races and project
  // replacement must never publish old success/error, even if IDs are reused.
  let resolveA!: () => void, rejectB!: (reason: Error) => void
  const applied: string[] = []
  const wait = async (promise: Promise<void>, name: string) => {
    const token = scope.begin("import")
    try { await promise; if (scope.finish(token)) applied.push(name) }
    catch { if (scope.finish(token)) applied.push(`${name} failed`) }
  }
  const a = wait(new Promise<void>(resolve => { resolveA = resolve }), "A")
  const b = wait(new Promise<void>((_resolve, reject) => { rejectB = reject }), "B")
  resolveA(); await a
  assert.deepEqual(applied, [])
  scope.reset()
  rejectB(Error("file read failed")); await b
  assert.deepEqual(applied, [])
  assert.equal(scope.isCurrent(current), false)
  const next = scope.begin("import")
  assert.equal(scope.isCurrent(next), true)
  assert.equal(scope.isSession(scope.session), true)
  console.log("Async project sessions, request ordering, target invalidation and stale errors passed.")
}
void main().catch(error => { console.error(error); process.exitCode = 1 })
