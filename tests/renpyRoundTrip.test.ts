import assert from "node:assert/strict"
import { exportRenpy } from "../src/utils/exportRenpy"
import { migrateProject } from "../src/utils/projectMigration"
import { DEFAULT_PLAIN_TEXT_OPTIONS, parsePlainTextToLines } from "../src/utils/importPlainText"

const options = { ...DEFAULT_PLAIN_TEXT_OPTIONS, speakerMatch: "renpy" as const }
const parse = (text: string) => parsePlainTextToLines(text, options)
const contents = ['  引号 " 与反斜杠 \\  ', "第一行\n第二行\n", String.raw`字面\n和\\n以及\q`, '[变量]{标签}中文 😀 İ', '"', '\\', "\n非空\n"]
const speakers = ["", "兰", '带"引号\\的名字', "超过三十个字的角色名称".repeat(5)]
for (const speaker of speakers) for (const content of contents) {
  const project = migrateProject({ lines: [{ id: "a", speaker, content }], characters: {} })
  const output = exportRenpy(project, { exportHeadings: true, includeBlankLinesAroundHeadings: false })
  const result = parse(output)
  assert.equal(result.lines.length, 1)
  assert.equal(result.lines[0].speaker, speaker)
  assert.equal(result.lines[0].content, content)
  // Re-exporting a supported string does not decode escapes a second time.
  assert.equal(exportRenpy(migrateProject({ lines: result.lines, characters: {} }), { exportHeadings: true, includeBlankLinesAroundHeadings: false }), output)
}
assert.equal(parse(String.raw`"a\q\t\u0041"`).lines[0].content, String.raw`a\q\t\u0041`)
assert.equal(parse(String.raw`lane "\n\\n\"\\"`).lines[0].content, '\n\\n"\\')
assert.equal(parse('lane "text"').lines[0].speaker, "lane", "IDs cannot reconstruct display names")
for (const source of ['"unterminated', 'lane "text" trailing', '$ value = 1', 'menu:', '"speaker" "broken']) {
  assert.deepEqual(parse(source).lines.map(({ speaker, content }) => [speaker, content]), [["", source]])
}
assert.equal(parse('"  interior whitespace  "').lines[0].content, "  interior whitespace  ")
assert.equal(parse('"line\\nnext"').lines[0].content, "line\nnext")
console.log("Ren'Py basic quoted strings round-trip, unknown escapes and fallback preservation passed.")
