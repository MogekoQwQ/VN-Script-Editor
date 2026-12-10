import assert from "node:assert/strict"
import { captureHistoryFrame, hasHistoryChanges, restoreHistoryFrame, visibleHistoryTarget } from "../src/utils/history"
import { migrateProject } from "../src/utils/projectMigration"
import { renameProjectCharacter } from "../src/utils/characterSync"

const initial = migrateProject({ title: "旧名", lines: [{ id: "a", speaker: "兰", content: "旧文" }, { id: "b", speaker: "兰恩", content: "B" }], characters: { 兰: "lan", 兰恩: "lane" } })
const before = captureHistoryFrame(initial, { anchorLineId: "a", focusLineId: "a" })
assert.deepEqual(Object.keys(before).sort(), ["focus", "lines"])
const edited = { ...initial, lines: initial.lines.map(row => row.id === "a" ? { ...row, content: "新文" } : row) }
assert.equal(hasHistoryChanges(before, edited), true)
const current = { ...edited, title: "新名", settings: { ...edited.settings, editorFontSize: 18, readingWrapChars: 40, exportHeadings: false },
  characters: { ...edited.characters, 兰: { id: "latest", color: "#123456" } } }
assert.equal(hasHistoryChanges(captureHistoryFrame(edited), current), false)
const restored = restoreHistoryFrame(current, before)
assert.equal(restored.lines[0].content, "旧文")
assert.equal(restored.title, "新名")
assert.equal(restored.settings, current.settings)
assert.equal(restored.characters.兰, current.characters.兰)
const redo = captureHistoryFrame(current)
assert.equal(restoreHistoryFrame({ ...restored, title: "再次改名" }, redo).title, "再次改名")
assert.equal(restoreHistoryFrame(restored, redo).lines[0].content, "新文")
const renamed = renameProjectCharacter(initial, "兰", "新角色").project
const undoRename = restoreHistoryFrame(renamed, before)
assert.equal(undoRename.characters.兰.id, "")
assert.equal(restoreHistoryFrame(undoRename, captureHistoryFrame(renamed)).characters.新角色.id, "")
const hidden = new Set(["a", "b"])
const lines = [{ id: "h", speaker: "#1", content: "章节" }, ...initial.lines]
assert.equal(visibleHistoryTarget(lines, hidden, "b"), "h")
assert.deepEqual([...hidden], ["a", "b"], "resolving history context never mutates collapse state")
assert.equal(visibleHistoryTarget(lines, hidden, "missing"), undefined)
console.log("Line-only history, current settings/profiles, role lifecycle and collapsed context passed.")
