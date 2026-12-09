import assert from "node:assert/strict"
import { applySpeakerConfirmation, DEFAULT_PLAIN_TEXT_OPTIONS, parsePlainTextToLines } from "../src/utils/importPlainText"

const text = '#menu 提示\n#option 选项\n#endmenu\n#menux 普通文本\n#1 标题\n# 备注'
const parse = (options = {}) => parsePlainTextToLines(text, { ...DEFAULT_PLAIN_TEXT_OPTIONS, ...options }).lines
assert.deepEqual(parse().map((line) => line.speaker), ["#menu", "#option", "#endmenu", "#", "#1", "#"])
assert.deepEqual(parse({ hashMatch: "none", speakerMatch: "none" }).map((line) => line.speaker), Array(6).fill(""))
assert.deepEqual(parse({ hashMatch: "markdown-heading" }).slice(0, 3).map((line) => line.speaker), ["", "", ""])
assert.equal(parsePlainTextToLines("#endmenu").lines[0].content, "")
const confirmed = parsePlainTextToLines('#menu 提示\n#option 选项\n我：你好\n时间是13：10\n#endmenu')
assert.deepEqual(confirmed.speakerCandidates.map((candidate) => candidate.speaker), ["我", "时间是13"])
const rejected = applySpeakerConfirmation(confirmed, new Set(["时间是13"]))
assert.equal(rejected.lines[3].speaker, "")
assert.equal(rejected.lines[3].content, "时间是13：10")
assert.equal(rejected.stats.dialogueLines, 1)
assert.equal(rejected.stats.narrationLines, 1)
assert.equal(rejected.stats.speakerCount, 1)
const renpy = parsePlainTextToLines('sib "你好"\n"客户" "您好"\n"旁白"\nsib"不匹配"', { ...DEFAULT_PLAIN_TEXT_OPTIONS, speakerMatch: "renpy" })
assert.deepEqual(renpy.lines.map(({ speaker, content }) => [speaker, content]), [["sib", "你好"], ["客户", "您好"], ["", "旁白"], ["", 'sib"不匹配"']])
assert.deepEqual(parsePlainTextToLines("#1 标题\n# 备注\n## 备注").lines.map(({ speaker, content }) => [speaker, content]), [["#1", "标题"], ["#", "备注"], ["#", "# 备注"]])
console.log("Unified internal markers, exclusive hash modes and speaker confirmation passed.")
