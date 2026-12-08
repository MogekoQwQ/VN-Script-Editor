import assert from "node:assert/strict"
import { DEFAULT_PLAIN_TEXT_OPTIONS, parsePlainTextToLines } from "../src/utils/importPlainText"

const text = '#menu 提示\n#option 选项\n#endmenu\n#menux 普通文本\n#1 标题\n# 备注'
const parse = (options = {}) => parsePlainTextToLines(text, { ...DEFAULT_PLAIN_TEXT_OPTIONS, ...options }).lines
assert.deepEqual(parse().map((line) => line.speaker), ["#menu", "#option", "#endmenu", "#", "#1", "#"])
assert.deepEqual(parse({ internalBranchMarkers: false }).slice(0, 3).map((line) => line.speaker), ["#", "#", "#"])
assert.deepEqual(parse({ hashMatch: "none" }).slice(0, 3).map((line) => line.speaker), ["#menu", "#option", "#endmenu"])
assert.deepEqual(parse({ internalBranchMarkers: false, hashMatch: "none", speakerMatch: "none" }).map((line) => line.speaker), Array(6).fill(""))
assert.deepEqual(parse({ hashMatch: "markdown-heading" }).slice(0, 3).map((line) => line.speaker), ["#menu", "#option", "#endmenu"])
assert.equal(parsePlainTextToLines("#endmenu").lines[0].content, "")
console.log("Internal branch marker defaults, exact matching and opt-out fallback passed.")
