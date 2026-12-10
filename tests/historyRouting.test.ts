import assert from "node:assert/strict"
import { getProjectHistoryAction, captureHistoryFrame, hasHistoryChanges, MAX_HISTORY, pushHistorySnapshot } from "../src/utils/history"
import { createLongProject } from "./fixtures/longProject"

const base = { key: "z", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, isComposing: false, defaultPrevented: false }
assert.equal(getProjectHistoryAction(base, false), "undo")
assert.equal(getProjectHistoryAction({ ...base, shiftKey: true }, false), "redo")
assert.equal(getProjectHistoryAction({ ...base, key: "y" }, false), "redo")
assert.equal(getProjectHistoryAction({ ...base, ctrlKey: false, metaKey: true }, false), "undo")
for (const key of ["z", "Z", "y", "Y"]) {
  for (const shiftKey of [true, false]) assert.equal(getProjectHistoryAction({ ...base, key, shiftKey }, true), null, "Native editing never falls back to script history")
}
assert.equal(getProjectHistoryAction({ ...base, isComposing: true }, false), null)
assert.equal(getProjectHistoryAction({ ...base, defaultPrevented: true }, false), null)
assert.equal(getProjectHistoryAction({ ...base, ctrlKey: false }, false), null)
assert.equal(getProjectHistoryAction({ ...base, altKey: true }, false), null)
const project = createLongProject()
const before = captureHistoryFrame(project)
const typed = { ...project, lines: project.lines.map((line, index) => index === 5002 ? { ...line, content: line.content + "临时输入" } : line) }
assert(hasHistoryChanges(before, typed))
const locallyUndone = { ...typed, lines: typed.lines.map((line, index) => index === 5002 ? { ...line, content: project.lines[index].content } : line) }
assert(!hasHistoryChanges(before, locallyUndone), "Returning to the original text creates no completed editing transaction")
assert.equal(pushHistorySnapshot(Array(MAX_HISTORY).fill(before), captureHistoryFrame(typed)).length, MAX_HISTORY)
console.log("Native/project history routing, composition guards and 10000-row session boundaries passed.")
