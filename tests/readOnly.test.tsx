import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { BatchToolbar } from "../src/components/BatchToolbar"
import { SavePanel } from "../src/components/SavePanel"
import { SearchReplacePanel } from "../src/components/SearchReplacePanel"
import { ExportPanel } from "../src/components/ExportPanel"
import { RecoveryPanel } from "../src/components/RecoveryPanel"
import { WriterAccessNotice } from "../src/components/WriterAccessNotice"
import { createLongProject } from "./fixtures/longProject"

const noop = () => {}
const batch = renderToStaticMarkup(<BatchToolbar readOnly focusedCount={2} onCopy={noop} onCut={noop} onDelete={noop} onPasteBelow={noop} />)
for (const label of ["剪切", "粘贴", "删除"]) assert.ok(batch.includes(`disabled="">${label}</button>`))
assert.ok(!batch.includes('disabled="">复制</button>'))
const save = renderToStaticMarkup(<SavePanel readOnly projectTitle="readonly" statusText="只读" operationStatusText=""
  canRetrySave onRetrySave={noop} onProjectTitleChange={noop} onExportProjectFile={noop} onImportProjectFile={noop}
  onCreateBlankProject={noop} onResetToDefaultProject={noop} />)
assert.ok(save.includes('disabled="" type="text"'))
for (const label of ["新建项目", "导入项目", "重置为示例项目"]) assert.ok(save.includes(`disabled="">${label}</button>`))
assert.ok(!save.includes('disabled="">导出项目</button>'))
assert.ok(!save.includes("重试本地保存"))
assert.ok(!save.includes("最新修改尚未保存"), "readonly causes have their own notice, not a misleading retry instruction")
const search = renderToStaticMarkup(<SearchReplacePanel readOnly searchScope={{ speaker: true, content: true }}
  searchQuery="a" replaceValue="b" matchCount={1} currentMatchIndex={0} statusText="" onSearchScopeChange={noop}
  onSearchQueryChange={noop} onReplaceValueChange={noop} onPreviousMatch={noop} onNextMatch={noop}
  onReplaceCurrent={noop} onReplaceAll={noop} onFocusChange={noop} />)
for (const label of ["替换当前", "全部替换"]) assert.ok(search.includes(`disabled="">${label}</button>`))
assert.ok(!search.includes('disabled="">下一个</button>'))
const output = renderToStaticMarkup(<ExportPanel readOnly project={createLongProject(3)} onExportHeadingsChange={noop} />)
assert.match(output, /disabled=""[^>]*checked=""/)
assert.ok(!output.includes('disabled="">下载 .rpy.txt'))
const recovery = renderToStaticMarkup(<RecoveryPanel readOnly recovery={{ kind: "invalid", reason: "json", raw: "bad" }}
  statusText="保护中" onBackup={noop} onCreate={noop} onReset={noop} onImport={async () => {}} />)
assert.ok(recovery.includes('<fieldset disabled=""'))
assert.ok(!recovery.includes('disabled="">下载原始数据备份'))
const conflict = renderToStaticMarkup(<WriterAccessNotice state="conflict" externalChanged />)
assert.ok(conflict.includes('role="alert"'))
assert.ok(conflict.includes("当前窗口内容保留") && conflict.includes("导出项目备份"))
assert.ok(!conflict.includes("autofocus"))
console.log("Readonly mutation controls, search/export availability and conflict notice tests passed")
