import assert from "node:assert/strict"
import { createRangeDrag, edgeScrollSpeed } from "../src/utils/rangeDrag"
import { containsLine, hiddenBlocksInBounds, resolveLineBounds } from "../src/utils/lineRange"
import { getStatisticsRange } from "../src/utils/stats"
import { parseScriptStructure } from "../src/utils/scriptStructure"

const indexes = new Map(Array.from({ length: 10000 }, (_, i) => [`r${i}`, i]))
let gets = 0
const get = indexes.get.bind(indexes)
indexes.get = id => { gets++; return get(id) }
const selection = { anchorLineId: "r9999", focusLineId: "r0" }
const range = resolveLineBounds(indexes, selection)!
assert.deepEqual(range, { start: 0, end: 9999, count: 10000 })
assert.equal(gets, 2, "Range resolution only looks up endpoints")
assert(containsLine(range, 5000)); assert(!containsLine(range, 10000))
assert.equal(resolveLineBounds(indexes, { ...selection, focusLineId: "missing" }), null)
assert.equal(resolveLineBounds(indexes, null), null)
const inaccessibleLines = new Proxy([], { get() { throw Error("Must not scan document") } })
assert.deepEqual(getStatisticsRange(inaccessibleLines, selection, indexes), { start: 0, end: 9999, label: "选区统计" })
const lines = ["#1", "Lane", "#menu", "#option", "Lane", "#endmenu"].map((speaker, i) => ({ id: `r${i}`, speaker, content: "文本" }))
const blocks = parseScriptStructure(lines).blocks
assert.equal(hiddenBlocksInBounds(blocks, new Set(["r0", "r2"]), { start: 4, end: 4, count: 1 }).length, 2)
assert.equal(hiddenBlocksInBounds(blocks, new Set(["r0"]), { start: 0, end: 0, count: 1 }).length, 0)
assert.equal(hiddenBlocksInBounds([{ ...blocks[0], end: 0 }], new Set(["r0"]), range).length, 0)
assert.equal(hiddenBlocksInBounds([{ ...blocks[0], complete: false }], new Set(["r0"]), range).length, 0)

assert.equal(edgeScrollSpeed(300, 100, 500), 0)
assert(edgeScrollSpeed(102, 100, 500) < 0)
assert(edgeScrollSpeed(498, 100, 500) > 0)
assert.equal(edgeScrollSpeed(900, 100, 500), 1200)
const frames = new Map<number, (time: number) => void>()
let serial = 0, top = 0
const changes: boolean[] = [], extended: string[] = []
const controller = createRangeDrag({
  requestFrame(callback) { frames.set(++serial, callback); return serial }, cancelFrame(id) { frames.delete(id) },
  bounds: () => ({ left: 100, right: 500, top: 100, bottom: 500, windowWidth: 800, windowHeight: 600 }),
  scrollBy(delta) { const old = top; top = Math.max(0, Math.min(2000, top + delta)); return old !== top },
  hit: () => `r${Math.floor(top / 20)}`,
  extend: id => extended.push(id), changed: active => changes.push(active)
})
function tick(time: number) { const pending = [...frames]; frames.clear(); pending.forEach(([, cb]) => cb(time)) }
controller.start("r0", { x: 150, y: 300 }, 7)
for (let i = 0; i < 100; i++) controller.move({ x: 150, y: 498 }, 7, 1)
assert.equal(frames.size, 1)
tick(16); assert(top > 0); assert.equal(frames.size, 1)
tick(32); assert(extended.length > 0)
const before = top; tick(10000); assert(top - before <= 38.4 + 1e-9, "Long frame gaps cannot cause giant jumps")
controller.stop(8); assert(controller.active)
controller.move({ x: 150, y: 300 }, 8, 0); assert(controller.active)
controller.stop(7); assert.equal(frames.size, 0); assert(!controller.active)
const stopped = top; tick(10016); assert.equal(top, stopped)
controller.start("r10", { x: 150, y: 102 }, 7); tick(11000); assert(top < stopped)
controller.move({ x: -1, y: 300 }, 7, 1); tick(11016); assert(!controller.active)
controller.start("r0", { x: 150, y: 300 }, 7); controller.move({ x: 150, y: 300 }, 7, 0); assert(!controller.active)
top = 2000
controller.start("r100", { x: 150, y: 498 }, 7); tick(12000); assert.equal(frames.size, 0, "At the document end there is no busy frame loop")
controller.stop()
assert.deepEqual(changes, [true, false, true, false, true, false, true, false])
const released: string[] = []
const quick = createRangeDrag({
  requestFrame(callback) { frames.set(++serial, callback); return serial }, cancelFrame(id) { frames.delete(id) },
  bounds: () => ({ left: 100, right: 500, top: 100, bottom: 500, windowWidth: 800, windowHeight: 600 }),
  scrollBy: () => false, hit: point => String(point.y), extend: id => released.push(id), changed() {}
})
quick.start("200", { x: 150, y: 200 }, 8)
quick.move({ x: 150, y: 400 }, 8, 1)
quick.finish({ x: 150, y: 401 }, 8)
assert.deepEqual(released, ["401"])
assert.equal(frames.size, 0)
assert(!quick.active)
console.log("Endpoint-only selection, folded guards, frame coalescing, edge limits and drag cancellation passed.")
