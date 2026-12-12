import assert from "node:assert/strict"
import { renderToStaticMarkup as render } from "react-dom/server"
import { SavePanel } from "../src/components/SavePanel"
import { SearchReplacePanel } from "../src/components/SearchReplacePanel"
import { CharacterMapEditor } from "../src/components/CharacterMapEditor"
import { PlainTextInsertPanel } from "../src/components/PlainTextInsertPanel"
import { AboutPanel } from "../src/components/AboutPanel"
import { ExportPanel } from "../src/components/ExportPanel"
import { APP_NAME, APP_VERSION } from "../src/constants/app"
import { createLongProject } from "./fixtures/longProject"

const noop = () => {}
const save = render(<SavePanel projectTitle="测试" statusText="已保存到本地" operationStatusText="" canRetrySave={false}
  onRetrySave={noop} onProjectTitleChange={noop} onExportProjectFile={noop} onImportProjectFile={noop} onCreateBlankProject={noop} onResetToDefaultProject={noop} />)
assert(save.includes('class="panel-actions panel-actions-equal"'))
const labels = ["导出项目", "导入项目", "新建项目", "重置示例"]
for (let i = 1; i < labels.length; i++) assert(save.indexOf(labels[i - 1]) < save.indexOf(labels[i]))
assert(!save.includes("编辑权限"))

const search = render(<SearchReplacePanel searchScope={{ speaker: true, content: true }} searchQuery="兰" replaceValue="兰恩" matchCount={1} currentMatchIndex={0} statusText=""
  onSearchScopeChange={noop} onSearchQueryChange={noop} onReplaceValueChange={noop} onPreviousMatch={noop} onNextMatch={noop} onReplaceCurrent={noop} onReplaceAll={noop} onFocusChange={noop} />)
assert(search.includes("匹配选项"))
assert.equal((search.match(/panel-content-column/g) ?? []).length, 2)

const character = render(<CharacterMapEditor showStatistics statistics={new Map([["作者", { lines: 12, chars: 3456 }]])} activeSpeakers={["作者"]} characters={{ 作者: { id: "writer", color: "#123456" } }}
  onShowStatisticsChange={noop} onRenameCharacter={() => null} onUpdateCharacter={noop} onReorderCharacters={noop} onBeginEdit={noop} onEndEdit={noop} />)
assert(character.indexOf('class="character-drag-handle"') < character.indexOf('aria-label="作者 显示名"'))
assert(!character.includes(">顺序<"))
assert(character.replace(/<[^>]*>/g, "").includes("12行 3456字"))

const plain = render(<PlainTextInsertPanel onInsert={() => true} />)
assert(plain.includes('aria-label="中文冒号格式示例"') && plain.includes('aria-label="Ren’Py格式示例"'))
assert(!plain.includes('role="tooltip"'), "format examples only mount on request")
assert(/<\/label><button[^>]*class="info-tooltip-trigger"/.test(plain), "information button must be outside the radio label")

const project = createLongProject(3)
const indexes = new Map(project.lines.map((line, index) => [line.id, index]))
const selection = { anchorLineId: project.lines[0].id, focusLineId: project.lines[1].id }
const all = render(<ExportPanel project={project} selection={selection} indexById={indexes} scope="all" onExportHeadingsChange={noop} />)
const selected = render(<ExportPanel project={project} selection={selection} indexById={indexes} scope="selection" onExportHeadingsChange={noop} />)
assert(!all.includes("共 2 行") && selected.includes("第 1–2 行，共 2 行"))
assert(all.includes("Ren’Py 脚本") && all.includes("阅读稿"))
assert.equal((all.match(/panel-actions-equal/g) ?? []).length, 2)

const about = render(<AboutPanel />)
assert(about.includes(APP_NAME) && about.includes(`v${APP_VERSION}`))
assert(about.includes("Mogeko") && about.includes("MIT License"))
for (const target of ["/blob/main/LICENSE", "/blob/main/README.md", "/issues"]) assert(about.includes(`https://github.com/MogekoQwQ/VN-Script-Editor${target}`))
assert(!about.includes("浏览器打印") && !about.includes("定期导出"))
console.log("Toolbar grouping, aligned action structures, handle order, tooltip labels, selection visibility and identity links passed")
