import assert from "node:assert/strict"
import { commitLineSpeaker } from "../src/utils/speakerCommit"
import { migrateProject } from "../src/utils/projectMigration"
import { createProjectSaveSnapshot } from "../src/utils/projectSaveSnapshot"
import { parsePlainTextToLines } from "../src/utils/importPlainText"
import { pasteClipboardLines } from "../src/utils/lineOperations"
import { buildPrintableHtml } from "../src/utils/exportPdfHtml"
import { exportRenpy } from "../src/utils/exportRenpy"
const text = " 汇合备注\n后续剧情 "
const project = migrateProject({ lines: [
  { id: "m", speaker: "#menu", content: "提示" }, { id: "o", speaker: "#option", content: "选择" },
  { id: "a", speaker: "", content: "剧情" }, { id: "e", speaker: " #endmenu ", content: text }
] })
assert.equal(commitLineSpeaker(project, "e").lines[3].content, text)
assert.equal(migrateProject(createProjectSaveSnapshot(project)).lines[3].content, text)
assert.equal(pasteClipboardLines([], [project.lines[3]], null).lines[0].content, text)
assert.equal(parsePlainTextToLines("#endmenu 汇合备注").lines[0].content, "汇合备注")
assert.ok(buildPrintableHtml(project).includes("汇合备注"))
assert.ok(!buildPrintableHtml(project, { includeHeadings: true, includeNotes: false }).includes("汇合备注"))
const output = exportRenpy(project, { exportHeadings: true, includeBlankLinesAroundHeadings: false })
assert.ok(!output.includes("汇合备注"))
assert.ok(output.includes("menu:"))
console.log("Endmenu content survives writes and project round-trip, follows reading-note options and is omitted from RenPy.")
