import assert from "node:assert/strict"
import { defaultProject } from "../src/data/defaultProject"
import { commitLineSpeaker } from "../src/utils/speakerCommit"
import { serializeLinesForPlainText } from "../src/utils/clipboard"
import { pushHistorySnapshot } from "../src/utils/history"
import { buildOutlineTree, getOutlineTopology, reconcileOutlineCollapsed } from "../src/utils/outline"
import { parseScriptStructure } from "../src/utils/scriptStructure"
import type { ScriptLine } from "../src/types"

const before = { ...defaultProject, lines: [{ id: "a", speaker: "作者", content: "需要保留用于撤销的内容" }] }
const snapshot = structuredClone(before)
const typed = { ...before, lines: [{ ...before.lines[0], speaker: " #endmenu " }] }
assert.equal(typed.lines[0].content, before.lines[0].content, "Typing must not clear content before commit")
const committed = commitLineSpeaker(typed, "a")
assert.equal(committed.lines[0].speaker, "#endmenu")
assert.equal(committed.lines[0].content, before.lines[0].content, "E1 preserves content when changing row type")
assert.deepEqual(Object.keys(committed.characters), [], "R1 cleans profiles after the last role becomes a marker")
assert.equal(commitLineSpeaker(committed, "a"), committed, "Blur/Enter duplicate commits must be idempotent")
assert.equal(commitLineSpeaker(committed, "missing"), committed)
const history = pushHistorySnapshot([], snapshot)
assert.equal(history.length, 1)
assert.deepEqual(history[0].lines, before.lines, "One snapshot restores both speaker and content")
assert.equal(commitLineSpeaker({ ...committed, lines: [{ ...committed.lines[0], speaker: "作者", content: "正常内容" }] }, "a").lines[0].content, "正常内容")

const line = (id: string, speaker: string, content = ""): ScriptLine => ({ id, speaker, content })
assert.equal(serializeLinesForPlainText([
  line("m", "#menu", "提示"), line("o", "#option", "选项"), line("e", "#endmenu"),
  line("h", "#1", "标题"), line("n", "#", "备注"), line("r", "作者", "台词"), line("b", "", "旁白")
]), "#menu 提示\n#option 选项\n#endmenu\n#1 标题\n# 备注\n作者：台词\n旁白")

const topology = (lines: ScriptLine[]) => getOutlineTopology(buildOutlineTree(lines, parseScriptStructure(lines)))
const headings = [line("h1", "#1", "章节"), line("h2", "#2", "小节")]
const original = topology(headings)
const withMenu = topology([...headings, line("m", "#menu")])
let collapsed = reconcileOutlineCollapsed(original, withMenu, new Set())
assert.deepEqual([...collapsed].sort(), ["h2", "m"], "Existing expanded parent stays expanded; newly expandable heading collapses")
const withOption = topology([...headings, line("m", "#menu"), line("o", "#option", "选项"), line("e", "#endmenu")])
collapsed = reconcileOutlineCollapsed(withMenu, withOption, collapsed)
assert(collapsed.has("m"))
assert(!collapsed.has("h1"))
const manuallyOpened = new Set<string>()
const secondMenu = topology([...headings, line("m", "#menu"), line("o", "#option", "选项"), line("e", "#endmenu"), line("m2", "#menu")])
const afterSecondMenu = reconcileOutlineCollapsed(withOption, secondMenu, manuallyOpened)
assert.deepEqual([...afterSecondMenu], ["m2"], "Adding another Menu does not close already expandable headings or an opened Menu")
const alreadyClosed = reconcileOutlineCollapsed(withOption, secondMenu, new Set(["h1", "h2", "m"]))
assert.deepEqual([...alreadyClosed].sort(), ["h1", "h2", "m", "m2"])
assert.equal(reconcileOutlineCollapsed(secondMenu, secondMenu, afterSecondMenu), afterSecondMenu, "Ordinary content edits preserve state identity")
assert.equal(reconcileOutlineCollapsed(secondMenu, original, afterSecondMenu).size, 0, "Deleted markers leave no stale state")
console.log("Endmenu commit snapshots, branch clipboard and new outline arrow defaults passed.")
