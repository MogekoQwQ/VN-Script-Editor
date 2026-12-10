import assert from "node:assert/strict"
import { DocumentIndex } from "../src/utils/documentIndex"
import { parseScriptStructure } from "../src/utils/scriptStructure"
import { buildOutlineTree } from "../src/utils/outline"
import { RowHeightCache, measureScriptRow } from "../src/utils/rowHeight"
import { observeEditorWork } from "../src/utils/editorWork"
import { createRepresentativeLongProject } from "./fixtures/longProject"

const lines = createRepresentativeLongProject().lines
const index = new DocumentIndex()
let current = lines
let view = index.update(current)
function check(next: typeof lines) {
  current = next
  const actual = index.update(next)
  assert.deepEqual(actual.structure, parseScriptStructure(next))
  assert.deepEqual(actual.outline, buildOutlineTree(next, actual.structure))
  assert.deepEqual(actual.order.ids, next.map(row => row.id))
  next.forEach((row, i) => assert.equal(actual.order.indexById.get(row.id), i))
  return actual
}
const counts: Record<string, number> = {}
const stop = observeEditorWork(key => { counts[key] = (counts[key] ?? 0) + 1 })
const edited = current.map((row, i) => i === 4 ? { ...row, content: row.content + "字符" } : row)
const next = index.update(edited)
assert.equal(next.order, view.order)
assert.equal(next.structure, view.structure)
assert.equal(next.outline, view.outline)
assert.equal(counts.structureParse ?? 0, 0)
assert.equal(counts.outlineBuild ?? 0, 0)
const cache = new RowHeightCache()
for (const row of lines) cache.get(row, 16, 32, 500)
counts.rowEstimate = 0
for (const row of edited) cache.get(row, 16, 32, 500)
assert.equal(counts.rowEstimate, 1)
for (const row of lines) cache.get(row, 16, 32, 500)
assert.equal(counts.rowEstimate, 1, "Restored immutable rows reuse their previous estimate")
cache.get(lines[0], 22, 32, 500)
cache.get(lines[0], 22, 20, 500)
cache.get(lines[0], 22, 20, 200)
assert.equal(counts.rowEstimate, 4, "Each layout input invalidates estimates")
stop()
view = check(edited)
const titleEdit = current.map((row, i) => i === 0 ? { ...row, content: "改标题" } : row)
const title = check(titleEdit)
assert.equal(title.order, view.order)
assert.equal(title.structure, view.structure)
assert.notEqual(title.outline, view.outline)
// Same-size reorder, inserts/deletes, marker changes, diagnostic emptiness and history restoration.
check([current[1], current[0], ...current.slice(2)])
check([...current.slice(0, 5), { id: "new", speaker: "#option", content: "" }, ...current.slice(5)])
check(current.filter(row => row.id !== "new"))
check(current.map((row, i) => i === 2 ? { ...row, speaker: "#menu" } : row))
check(current.map((row, i) => i === 4 ? { ...row, content: "" } : row))
check(lines)
const diagnostic = new DocumentIndex()
const menu = ["#menu", "#option", "", "#endmenu"].map((speaker, i) => ({ id: String(i), speaker, content: i === 1 ? "选项" : "" }))
const empty = diagnostic.update(menu)
assert(empty.structure.issues.some(issue => issue.warning))
const filled = diagnostic.update(menu.map((row, i) => i === 2 ? { ...row, content: "剧情" } : row))
assert.equal(filled.structure.blocks, empty.structure.blocks)
assert(!filled.structure.issues.some(issue => issue.warning))
assert.equal(filled.outline, empty.outline)
const fractional = { getBoundingClientRect: () => ({ height: 31.625 }) } as HTMLElement
assert.equal(measureScriptRow(fractional), 31.625)
assert.equal(measureScriptRow(fractional, { borderBoxSize: [{ blockSize: 48.375 }] } as unknown as ResizeObserverEntry), 48.375)
console.log("Shared document projections, diagnostic correctness, 10k estimate invalidation and fractional measurement passed.")

// Repeated partial edits compare the incremental projection to the full parser, including invalid structures.
let seed = 12345
const random = (n: number) => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % n }
const fuzz = new DocumentIndex()
let sample = lines.slice(0, 32)
const markers = ["", "Lane", "#", "#1", "#4", "#menu", "#option", "#endmenu"]
for (let step = 0; step < 180; step++) {
  const position = random(sample.length)
  sample = sample.map((row, i) => i === position ? { ...row, speaker: markers[random(markers.length)], content: ["", " ", "文本", "\n", "多行\n正文"][random(5)] } : row)
  if (step % 7 === 0) sample = [...sample.slice(1), sample[0]]
  const actual = fuzz.update(sample)
  assert.deepEqual(actual.structure, parseScriptStructure(sample))
  assert.deepEqual(actual.outline, buildOutlineTree(sample, actual.structure))
}

const orphan = new DocumentIndex()
const orphanRows = [{ id: "orphan", speaker: "#option", content: "" }]
assert.equal(orphan.update(orphanRows).structure.issues.length, 2)
const namedOrphan = orphanRows.map(row => ({ ...row, content: "选项名" }))
assert.deepEqual(orphan.update(namedOrphan).structure, parseScriptStructure(namedOrphan), "Orphan Option diagnostics also follow content emptiness")
assert.equal(orphan.update(namedOrphan).structure.issues.length, 1)
