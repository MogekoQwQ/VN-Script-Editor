import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import { SavePanel } from "../src/components/SavePanel"
import { WriterAccessNotice, getSaveAttention, SaveAttentionIndicator, writerSaveStatusText } from "../src/components/WriterAccessNotice"
import { tooltipPosition } from "../src/components/InfoTooltip"
import type { WriterState } from "../src/utils/singleWriter"

const noop = () => {}
for (const state of ["writer", "readonly", "checking", "conflict", "paused", "unavailable"] as WriterState[]) {
  const notice = <WriterAccessNotice state={state} externalChanged={state === "conflict"} />
  const html = renderToStaticMarkup(<SavePanel readOnly={state !== "writer"} saveNotice={notice}
    projectTitle="测试" statusText={state === "writer" ? "已保存到本地" : writerSaveStatusText(state)} operationStatusText="" canRetrySave={false} onRetrySave={noop}
    onProjectTitleChange={noop} onExportProjectFile={noop} onImportProjectFile={noop} onCreateBlankProject={noop} onResetToDefaultProject={noop} />)
  for (const obsolete of ["编辑权限", "持有写入权", "保存并释放编辑权", "重新读取并申请编辑权", "重新读取最新保存", "info-tooltip-trigger"]) assert(!html.includes(obsolete))
  assert(html.includes("导出项目"))
  const indicator = renderToStaticMarkup(<SaveAttentionIndicator attention={getSaveAttention(state, false, false)} />)
  if (state === "writer" || state === "checking") {
    assert.equal(indicator, "")
    assert(!html.includes("save-access-notice"), "normal editing has no permission UI or empty notice")
  } else {
    assert(indicator.includes("save-attention") && indicator.includes("aria-label="))
    assert(html.includes("只读模式") || html.includes("写入冲突"))
  }
  if (state === "readonly") assert(html.includes("项目正在其他窗口中编辑，请关闭该窗口后重试。"))
  if (state === "conflict") assert(html.includes("当前窗口内容保留") && html.includes('role="alert"'))
  if (state === "unavailable") assert(html.includes("浏览器无法启用写入保护") && html.includes('role="alert"'))

}
assert(getSaveAttention("readonly", true, false)?.text.includes("其他窗口"))
assert.equal(getSaveAttention("writer", false, true)?.severity, "error")
assert(getSaveAttention("conflict", true, true)?.text.includes("写入冲突"))
for (const anchor of [{left: 300, top: 200, bottom: 216}, {left: 310, top: 0, bottom: 16}, {left: 0, top: 470, bottom: 486}]) {
  const pos = tooltipPosition(anchor, { width: 260, height: 80 }, { width: 320, height: 500 })
  assert(pos.left >= 8 && pos.left + 260 <= 312)
  assert(pos.top >= 8 && pos.top + 80 <= 492)
}
const css = readFileSync("src/App.css", "utf8")
assert(!css.includes(".writer-access-notice") && !css.includes(".autosave-failure-notice"))
assert(css.includes('padding: var(--workspace-padding);'), "one outer container owns all workspace insets")
assert(css.includes('height: 100%; padding: 0;'), "nested panel grid does not duplicate outer padding")
assert(!css.includes(".workspace-status-bar") && !css.includes(".workspace-notice"), "no status UI or reserved row may occupy workspace margins")
assert(!css.includes('flex: 0 0 36px'), "normal workspace must not reserve an empty status row")
const app = readFileSync("src/App.tsx", "utf8")
assert(!app.includes("<footer") && !app.includes("saveFocusRequest"), "no independent status region or obsolete focus request")
console.log("Permission placement, state actions, persistent alerts and viewport-bounded tooltip geometry passed")
