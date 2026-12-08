import assert from "node:assert/strict"
import { performance } from "node:perf_hooks"
import { calculateStats, getStatisticsRange, ProjectStatsIndex } from "../src/utils/stats"
import { parseScriptStructure } from "../src/utils/scriptStructure"
import { createLongProject } from "./fixtures/longProject"

const project = createLongProject()
const index = new ProjectStatsIndex()
let start = performance.now()
const first = index.update(project.lines)
const initialMs = performance.now() - start
assert.equal(index.lastRecountedLines, 10000)
assert.deepEqual(first.total, calculateStats(project))
assert.equal(first.total.totalLines, 10000)
assert.equal(index.update(project.lines), first, "Selection and scroll do not rebuild document statistics")
assert.equal(index.lastRecountedLines, 0)

const edited = project.lines.map((line, position) => position === 5002 ? { ...line, content: line.content + "新增" } : line)
const afterEdit = index.update(edited)
assert.equal(index.lastRecountedLines, 1, "Only edited content is recounted")
assert.equal(afterEdit.total.totalChars, first.total.totalChars + 2)
assert.equal(afterEdit.characters.get("作者")!.chars, first.characters.get("作者")!.chars + 2)
assert.deepEqual(afterEdit.total, calculateStats({ ...project, lines: edited }))

const renamed = edited.map((line, position) => position === 5002 ? { ...line, speaker: "新角色" } : line)
const afterRename = index.update(renamed)
assert.equal(index.lastRecountedLines, 0, "Speaker-only edits reuse content counts")
assert.equal(afterRename.characters.get("新角色")?.lines, 1)
assert.equal(afterRename.characters.get("作者")!.lines, first.characters.get("作者")!.lines - 1)
assert(!first.characters.has("新角色"), "Published role statistics remain immutable")
const beforeRange = afterRename.characters
for (const [from, to] of [[0, 9999], [9900, 9999], [450, 6000], [5002, 5002]]) {
  assert.deepEqual(index.range(from, to), calculateStats({ ...project, lines: renamed.slice(from, to + 1) }))
}
assert.equal(index.update(renamed).characters, beforeRange, "Range queries never change role totals")

const structure = parseScriptStructure(renamed)
assert.deepEqual(getStatisticsRange(renamed, { anchorLineId: "stress_100", focusLineId: "stress_100" }, structure.blocks), { start: 100, end: 199, label: "章节统计" })
assert.deepEqual(getStatisticsRange(renamed, { anchorLineId: "stress_9999", focusLineId: "stress_400" }, structure.blocks), { start: 400, end: 9999, label: "选区统计" })
assert.equal(getStatisticsRange(renamed, { anchorLineId: "stress_1", focusLineId: "stress_1" }, structure.blocks), null)
assert.equal(getStatisticsRange(renamed, { anchorLineId: "missing", focusLineId: "stress_1" }, structure.blocks), null)
const nested = ["#1", "#2", "#3", "#4", "", "#3", "", "#2", "", "#1"].map((speaker, position) => ({ id: `heading_${position}`, speaker, content: "测试" }))
const nestedBlocks = parseScriptStructure(nested).blocks
for (const [from, to] of [[0, 8], [1, 6], [2, 4], [3, 4], [9, 9]]) {
  assert.deepEqual(getStatisticsRange(nested, { anchorLineId: `heading_${from}`, focusLineId: `heading_${from}` }, nestedBlocks), { start: from, end: to, label: "章节统计" })
}
const manualBreaks = new ProjectStatsIndex().update([{ id: "manual", speaker: "作者", content: "甲\n乙 \t" }])
assert.equal(manualBreaks.total.totalChars, 2)
assert.equal(manualBreaks.total.totalLines, 1)
assert.deepEqual(manualBreaks.characters.get("作者"), { chars: 2, lines: 1 })

const removed = renamed.filter((_, position) => position < 700 || position > 9000)
assert.deepEqual(index.update(removed).total, calculateStats({ ...project, lines: removed }))
assert.equal(index.lastRecountedLines, 0, "Deleting rows reuses all remaining content counts")
assert.deepEqual(index.update(project.lines).total, first.total, "Undo restores full and role totals")
assert.equal(index.lastRecountedLines, 0)
assert.deepEqual(index.update([]).total, { totalChars: 0, bodyChars: 0, totalLines: 0, bodyLines: 0 })

index.update(project.lines)
let working = project.lines
start = performance.now()
for (let edit = 0; edit < 100; edit++) {
  working = working.map((line, position) => position === 5002 ? { ...line, content: line.content + "字" } : line)
  index.update(working)
  assert.equal(index.lastRecountedLines, 1)
}
const typingMs = performance.now() - start
start = performance.now()
for (let query = 0; query < 10000; query++) index.range(query % 5000, 9999)
const queryMs = performance.now() - start
console.log(`10000-row statistics passed: initial ${initialMs.toFixed(1)}ms; 100 edits ${typingMs.toFixed(1)}ms; 10000 range queries ${queryMs.toFixed(1)}ms.`)
