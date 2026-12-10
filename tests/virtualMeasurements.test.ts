import assert from "node:assert/strict"
import { Virtualizer } from "@tanstack/virtual-core"
import { RowHeightCache } from "../src/utils/rowHeight"

let rows = [
  { id: "a", speaker: "", content: "短句" },
  { id: "b", speaker: "Lane", content: "长文".repeat(40) },
  { id: "c", speaker: "#1", content: "标题" }
]
const cache = new RowHeightCache()
const virtual = new Virtualizer<Element, Element>({
  count: rows.length, getItemKey: index => rows[index].id,
  estimateSize: index => cache.get(rows[index], 16, 32, 300),
  getScrollElement: () => null, initialRect: { width: 500, height: 1000 },
  scrollToFn() {}, observeElementOffset() {}, observeElementRect() {}
})
virtual.getTotalSize()
virtual.resizeItem(0, 31.625)
virtual.resizeItem(1, 150.375)
virtual.resizeItem(2, 88.125)
assert.equal(virtual.getTotalSize(), 270.125)
// Same count, new ID order: measured sizes follow IDs rather than stale positions.
rows = [rows[2], rows[0], rows[1]]
virtual.setOptions({ ...virtual.options, getItemKey: index => rows[index].id })
const reordered = virtual.getVirtualItems()
assert.deepEqual(reordered.map(row => [row.key, row.size]), [["c", 88.125], ["a", 31.625], ["b", 150.375]])
assert.equal(reordered[2].start, 119.75)
// Offscreen/batch/history invalidation uses public resizeItem, never private caches.
const before = rows[2]
rows = rows.map((row, i) => i === 2 ? { ...row, content: "恢复后的短文" } : row)
virtual.resizeItem(2, cache.get(rows[2], 16, 32, 300))
assert(virtual.getTotalSize() < 270.125)
rows = [rows[0], rows[1], before]
virtual.resizeItem(2, cache.get(before, 16, 32, 300))
assert(virtual.getVirtualItems()[2].size > 100)
virtual.measure()
assert.equal(virtual.getTotalSize(), rows.reduce((total, row) => total + cache.get(row, 16, 32, 300), 0))
console.log("Public virtualizer keyed reorder, fractional sizes, invalidation and reset passed.")
