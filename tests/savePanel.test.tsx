import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { SavePanel } from "../src/components/SavePanel"
import { autosaveStatusText } from "../src/utils/autosave"
import { AutosaveFailureNotice } from "../src/components/AutosaveFailureNotice"

const html = renderToStaticMarkup(<SavePanel projectTitle="隔离测试"
  statusText={autosaveStatusText({ phase: "error", hasFailure: true })}
  operationStatusText="已发起项目文件下载，请确认文件已保存。" canRetrySave={true}
  onRetrySave={() => {}} onProjectTitleChange={() => {}} onExportProjectFile={() => {}}
  onImportProjectFile={() => {}} onCreateBlankProject={() => {}} onResetToDefaultProject={() => {}} />)
assert.ok(html.includes("本地保存失败，请重试或导出项目备份"))
assert.ok(html.includes("已发起项目文件下载"))
assert.ok(html.includes("重试本地保存"))
assert.ok(!html.includes("已保存到本地"), "download must not acknowledge local persistence")
const notice = renderToStaticMarkup(<AutosaveFailureNotice onShowSave={() => {}} />)
assert.ok(notice.includes('role="alert"'))
assert.ok(notice.includes("最新修改尚未保存"))
assert.ok(notice.includes("查看保存"), "failure remains actionable when the sidebar is collapsed")
assert.ok(!notice.includes("autofocus"), "save failure must not steal input focus")
console.log("Independent local persistence and operation status rendering tests passed")
