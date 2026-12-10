import assert from "node:assert/strict"
import { performance } from "node:perf_hooks"
import { captureHistoryFrame, hasHistoryChanges, restoreHistoryFrame, pushHistorySnapshot, type HistoryFrame, MAX_HISTORY } from "../src/utils/history"
import { createRepresentativeLongProject } from "./fixtures/longProject"

const original = createRepresentativeLongProject()
const baseline = captureHistoryFrame(original)
assert.equal(baseline.lines, original.lines)
Object.freeze(original.lines)
original.lines.forEach(Object.freeze)
const nativeStringify = JSON.stringify
JSON.stringify = () => { throw Error("history must not serialize documents") }
try {
  assert.equal(hasHistoryChanges(captureHistoryFrame(original), original), false)
  const edited = { ...original, lines: original.lines.map((line, i) => i === 4 ? { ...line, content: line.content + "X" } : line) }
  assert.equal(hasHistoryChanges(baseline, edited), true)
  assert.equal(edited.lines[5], baseline.lines[5])
  const reverted = { ...edited, lines: edited.lines.map((line, i) => i === 4 ? { ...line, content: original.lines[4].content } : line) }
  assert.equal(hasHistoryChanges(baseline, reverted), false, "native revert to original text creates no transaction")
  const moved = { ...original, lines: [...original.lines] }
  ;[moved.lines[4], moved.lines[5]] = [moved.lines[5], moved.lines[4]]
  assert.equal(hasHistoryChanges(baseline, moved), true)
  const bulk = { ...original, lines: original.lines.map(line => ({ ...line, content: line.content + "批量" })) }
  assert.equal(hasHistoryChanges(baseline, bulk), true)
  const longSession = { ...original, lines: original.lines.map((line, i) => i === 5000 ? { ...line, content: line.content + "长会话".repeat(1000) } : line) }
  assert.equal(hasHistoryChanges(baseline, longSession), true)
  const restored = restoreHistoryFrame(edited, baseline)
  assert.equal(restored.lines, original.lines)
  assert.equal(original.lines[4].content, baseline.lines[4].content)
} finally { JSON.stringify = nativeStringify }

// Reference graph and timing are pure Node measurements, not browser input latency.
const gc = (globalThis as typeof globalThis & { gc?: () => void }).gc
gc?.()
const heapBefore = process.memoryUsage().heapUsed
let current = original
let frames: HistoryFrame[] = []
const captureTimes: number[] = [], compareTimes: number[] = []
for (let i = 0; i < 110; i++) {
  const start = performance.now()
  const frame = captureHistoryFrame(current)
  captureTimes.push(performance.now() - start)
  const index = 100 + i
  const next = { ...current, lines: current.lines.map((line, j) => j === index ? { ...line, content: line.content + `edit${i}` } : line) }
  const compare = performance.now()
  assert.equal(hasHistoryChanges(frame, next), true)
  compareTimes.push(performance.now() - compare)
  frames = pushHistorySnapshot(frames, frame)
  current = next
}
assert.equal(frames.length, MAX_HISTORY)
gc?.()
const heapAfter = process.memoryUsage().heapUsed
const arrays = new Set(frames.map(frame => frame.lines))
const rows = new Set(frames.flatMap(frame => frame.lines))
assert.equal(arrays.size, 100)
assert.equal(rows.size, 10099, "100 full reference arrays retain only 99 extra changed rows")
const max = (values: number[]) => Math.max(...values)
console.log(JSON.stringify({ environment: `${process.platform} ${process.arch} ${process.version}`, lines: 10000,
 frames: frames.length, retainedArrays: arrays.size, retainedRowObjects: rows.size, referenceSlots: 1000000,
 captureMaxMs: max(captureTimes), compareMaxMs: max(compareTimes),
 gcAvailable: Boolean(gc), heapDeltaBytes: heapAfter - heapBefore,
 note: "Node-only history sample; heap delta includes test bookkeeping; GC delta is meaningful only with --expose-gc." }))
