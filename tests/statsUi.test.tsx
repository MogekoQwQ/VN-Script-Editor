import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { StatsPanel } from "../src/components/StatsPanel"
import { CharacterMapEditor } from "../src/components/CharacterMapEditor"
import { BatchToolbar } from "../src/components/BatchToolbar"

const noop = () => {}
const total = { totalChars: 100, bodyChars: 90, totalLines: 10, bodyLines: 9 }
const range = { label: "选区统计", stats: { totalChars: 20, bodyChars: 10, totalLines: 3, bodyLines: 1 } }
const settled = renderToStaticMarkup(<StatsPanel stats={total} rangeStats={range} isRangeDragging={false} />)
assert(settled.startsWith('<details class="stats-details">'), "Statistics start collapsed, like matching settings")
assert(settled.includes('<summary>统计信息</summary>'))
assert(!settled.includes(' open='))
assert(settled.includes("选区统计"))
assert(settled.includes("全文字数"))
const dragging = renderToStaticMarkup(<StatsPanel stats={total} rangeStats={range} isRangeDragging />)
assert(dragging.includes("松开鼠标后更新范围统计"))
assert(!dragging.includes("范围字数"), "Range numbers are not displayed during drag")
assert(dragging.includes("全文字数"))
const roleProps = { activeSpeakers: ["作者"], characters: { 作者: { id: "writer", color: "#000000" } }, statistics: new Map([["作者", { chars: 123456, lines: 1234 }]]), onRenameCharacter: () => true, onUpdateCharacter: noop, onReorderCharacters: noop, onBeginEdit: noop, onEndEdit: noop, onShowStatisticsChange: noop }
const characters = renderToStaticMarkup(<CharacterMapEditor {...roleProps} showStatistics />)
assert(characters.includes("显示统计"))
assert(characters.includes("123456字 1234行"))
assert(!characters.includes("·"))
assert(characters.indexOf("显示统计") < characters.indexOf("显示名"))
assert(!renderToStaticMarkup(<CharacterMapEditor {...roleProps} showStatistics={false} />).includes('class="character-stats"'))
const emptyChapter = renderToStaticMarkup(<BatchToolbar focusedCount={1} onCopy={noop} onCut={noop} onPasteBelow={noop} onDelete={noop} onSelectChapter={noop} chapterEmpty />)
assert(/disabled="">选中章节内容/.test(emptyChapter))
console.log("Statistics visibility, drag placeholder, role formatting and empty chapter action passed.")
