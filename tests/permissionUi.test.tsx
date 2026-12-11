import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import { SavePanel } from "../src/components/SavePanel"
import { WriterAccessNotice, WriterStatusNotice } from "../src/components/WriterAccessNotice"
import { tooltipPosition } from "../src/components/InfoTooltip"
import type { WriterState } from "../src/utils/singleWriter"

const noop = () => {}
for (const state of ["writer", "readonly", "checking", "conflict", "paused", "unavailable"] as WriterState[]) {
  const controls = <WriterAccessNotice state={state} externalChanged={state === "conflict"} onAcquire={noop} onReload={noop} onRelease={noop} onExport={noop} />
  const html = renderToStaticMarkup(<SavePanel readOnly={state !== "writer"} permissionControls={controls}
    projectTitle="测试" statusText="状态" operationStatusText="" canRetrySave={false} onRetrySave={noop}
    onProjectTitleChange={noop} onExportProjectFile={noop} onImportProjectFile={noop} onCreateBlankProject={noop} onResetToDefaultProject={noop} />)
  assert(html.indexOf("重置为示例项目") < html.indexOf("编辑权限"), "permission controls follow all project actions")
  assert(!html.includes("writer-access-notice"), "permissions no longer use a floating notice")
  if (state === "writer") {
    assert(html.includes("保存并释放编辑权") && !html.includes("重新读取并申请编辑权"))
    assert(html.includes('class="info-tooltip-trigger"') && html.includes('aria-label="关于保存并释放编辑权"'))
    assert(!html.includes('role="tooltip"'), "hidden tooltip does not occupy normal layout")
    assert.equal(renderToStaticMarkup(<WriterStatusNotice state={state} externalChanged={false} onShowSave={noop} />), "")
  } else {
    assert(html.includes("重新读取并申请编辑权") && !html.includes("关于保存并释放编辑权"))
    const notice = renderToStaticMarkup(<WriterStatusNotice state={state} externalChanged={false} onShowSave={noop} />)
    assert(notice.includes("查看保存") && notice.includes('workspace-notice'))
    if (state === "conflict" || state === "unavailable") assert(notice.includes('role="alert"'))
  }
  if (state === "conflict") assert(html.includes("导出当前窗口备份"))
  if (state === "checking") assert(html.includes('disabled="">重新读取并申请编辑权'))
}
assert(renderToStaticMarkup(<WriterStatusNotice state="readonly" externalChanged onShowSave={noop} />).includes("旧版本"))
for (const anchor of [{left: 300, top: 200, bottom: 216}, {left: 310, top: 0, bottom: 16}, {left: 0, top: 470, bottom: 486}]) {
  const pos = tooltipPosition(anchor, { width: 260, height: 80 }, { width: 320, height: 500 })
  assert(pos.left >= 8 && pos.left + 260 <= 312)
  assert(pos.top >= 8 && pos.top + 80 <= 492)
}
const css = readFileSync("src/App.css", "utf8")
assert(!css.includes(".writer-access-notice") && !css.includes(".autosave-failure-notice"))
assert(css.includes('.workspace-status-bar { flex: 0 0 36px;'), "status row size does not depend on notices")
const app = readFileSync("src/App.tsx", "utf8")
assert(app.includes('setSaveFocusRequest(0)'), "new project must not inherit an old panel focus request")
console.log("Permission placement, state actions, persistent alerts and viewport-bounded tooltip geometry passed")
