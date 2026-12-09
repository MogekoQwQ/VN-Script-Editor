import assert from "node:assert/strict"
import { buildSpeakerSuggestions, filterSpeakerSuggestions } from "../src/utils/characters"

const lines = [
  { id: "a", speaker: "作者", content: "正文" },
  { id: "m", speaker: "#menu", content: "提示" },
  { id: "o", speaker: "#option", content: "选项" }
]
const options = buildSpeakerSuggestions(lines, { 作者: { id: "writer", color: "#000000" }, stale: { id: "stale", color: "#000000" } }, "")
const names = (query: string) => filterSpeakerSuggestions(options, query).map((option) => option.displayName)
assert.deepEqual(names("#"), [])
assert.deepEqual(names("  #  "), [])
assert.deepEqual(names(""), [])
assert.deepEqual(names("#m"), ["#menu"])
assert.deepEqual(names("#o"), ["#option"])
assert.deepEqual(names("#e"), ["#endmenu"])
assert.deepEqual(names("#opt"), ["#option"])
assert.deepEqual(names("#OPTION"), ["#option"])
assert.deepEqual(names("#menux"), [])
assert.deepEqual(names("#1"), [])
assert.deepEqual(names("wri"), ["作者"])
assert.deepEqual(names("作"), ["作者"])
assert.deepEqual(names("stale"), [])
assert.deepEqual(options.map((option) => option.displayName), ["作者"], "Marker options must not enter the active role list")
console.log("Branch prefix completion and unchanged active-role ID matching passed.")
