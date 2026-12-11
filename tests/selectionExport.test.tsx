import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { ExportPanel } from "../src/components/ExportPanel"
import { resolveExportBounds, resolveExportProject, exportFilename, selectionPrintTitle } from "../src/utils/exportRange"
import { exportRenpy } from "../src/utils/exportRenpy"
import { buildPrintableHtml, openPrintWindow } from "../src/utils/exportPdfHtml"
import { createRepresentativeLongProject } from "./fixtures/longProject"
import { DocumentIndex } from "../src/utils/documentIndex"
import { createProjectSaveSnapshot } from "../src/utils/projectSaveSnapshot"

const project = createRepresentativeLongProject()
const before = JSON.stringify(project)
const indexes = new DocumentIndex().update(project.lines).order.indexById
const source = { project, selection: { anchorLineId: "stress_15", focusLineId: "stress_10" }, indexById: indexes }
assert.deepEqual(resolveExportBounds(source), { start: 10, end: 15, count: 6 })
const selected = resolveExportProject(source, "selection")
assert.deepEqual(selected.lines, project.lines.slice(10, 16))
assert.equal(selected.characters, project.characters)
assert.equal(selected.settings, project.settings)
assert.equal(selected.lines[0], project.lines[10])
assert.equal(resolveExportProject(source, "all"), project)
const options = { exportHeadings: true, includeBlankLinesAroundHeadings: false }
assert.throws(() => exportRenpy(project, options), /Menu/)
const completeMenu = exportRenpy(selected, { ...options, fragment: true })
assert.equal(completeMenu, exportRenpy(selected, options), "complete fragment retains existing Menu output")
assert(completeMenu.includes("menu:"))
assert(!completeMenu.includes("汇合备注"))
for (const selection of [null, { anchorLineId: "missing", focusLineId: "stress_10" }]) {
  assert.equal(resolveExportBounds({ ...source, selection }), null)
  assert.throws(() => resolveExportProject({ ...source, selection }, "selection"), /没有有效/)
}
assert.equal(resolveExportBounds({ ...source, indexById: new Map([["stress_15", 0], ["stress_10", 1]]) }), null)
const one = resolveExportProject({ ...source, selection: { anchorLineId: "stress_4", focusLineId: "stress_4" } }, "selection")
assert.equal(one.lines.length, 1)
assert.equal(exportRenpy(one, { ...options, fragment: true }), 'lane "短句。"')
assert.equal(createProjectSaveSnapshot(project).lines.length, 10000, ".vns save is always full-project")

const fragment = (pairs: string[][]) => ({ ...project, lines: pairs.map(([speaker, content], i) => ({ id: String(i), speaker, content })) })
for (const pairs of [
  [["#option", "孤立"], ["", "旁白"], ["#endmenu", "不输出"], ["Lane", "台词"]],
  [["#endmenu", "不输出"], ["", "旁白"], ["Lane", "台词"]],
  [["#menu", "未闭合"], ["", "旁白"], ["#option", ""], ["Lane", "台词"]],
  [["#menu", "外"], ["#option", "A"], ["#menu", "内"], ["#option", "B"], ["", "旁白"], ["#endmenu", ""], ["Lane", "台词"]],
  [["#menu", "无选项"], ["", "旁白"], ["Lane", "台词"], ["#endmenu", ""]]
]) {
  const output = exportRenpy(fragment(pairs), { ...options, fragment: true })
  assert(output.includes('"旁白"') && output.includes('lane "台词"'), "incomplete markers never drop executable text")
  assert(!output.includes("不输出"))
  for (const line of output.split("\n")) assert.equal((line.match(/^ */)?.[0].length ?? 0) % 4, 0)
}
const orphan = exportRenpy(fragment([["#option", "A"], ["#", "备注"], ["#endmenu", ""]]), { ...options, fragment: true })
assert.equal(orphan, '"A":\n    # 备注\n    pass')
const special = fragment([["#1", "标题"], ["#", "备注"], ["新角色", '引号" \\ \n[变量]{b}'], ["#endmenu", "汇合备注"]])
const encoded = exportRenpy(special, { ...options, fragment: true })
assert(encoded.includes('"新角色" "引号\\" \\\\ \\n[变量]{b}"'))
assert(!exportRenpy(special, { ...options, exportHeadings: false, fragment: true }).includes("标题"))
const html = buildPrintableHtml(special, { includeHeadings: false, includeNotes: false, documentTitle: selectionPrintTitle('项目 <A>') })
assert(!html.includes("汇合备注") && !html.includes("<h1>"))
assert(html.includes('<title>项目 _A_-选区-PDF阅读稿</title>'))
assert(buildPrintableHtml(selected).includes('style="color: #884488;"'))
assert.equal(exportFilename("共通线", "all", "html"), "共通线.preview.html")
assert.equal(exportFilename("共通线", "selection", "html"), "共通线-选区-PDF阅读稿.html")
assert.equal(exportFilename("共通线", "selection", "renpy"), "共通线-选区.rpy.txt")
let preview = ""
;(globalThis as any).window = { open: () => ({ document: { open() {}, write(text: string) { preview = text }, close() {} }, focus() {} }) }
assert(openPrintWindow(one, { includeHeadings: true, includeNotes: true, documentTitle: selectionPrintTitle("共通线") }))
assert(preview.includes("短句。") && !preview.includes("前往哪里？"))
assert(preview.includes("<title>共通线-选区-PDF阅读稿</title>"))
delete (globalThis as any).window
assert.equal(JSON.stringify(project), before, "exports never change source data/profiles/order")
const noop = () => {}
const invalid = renderToStaticMarkup(<ExportPanel project={project} scope="selection" onExportHeadingsChange={noop} />)
for (const label of ["复制 Ren&#x27;Py", "下载 .rpy.txt", "打开 PDF 阅读稿", "下载 HTML 阅读稿"]) assert(invalid.includes(`disabled="">${label}</button>`))
assert(invalid.includes("选区已失效"))
const readonly = renderToStaticMarkup(<ExportPanel project={project} readOnly selection={source.selection} indexById={indexes} scope="selection" onExportHeadingsChange={noop} />)
assert(!readonly.includes('disabled="">下载 .rpy.txt'))
assert(readonly.includes("第 11–16 行，共 6 行"))
console.log("Selection bounds, full validation, tolerant fragments, metadata, output naming, preview and readonly UI passed")
