import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { StatsPanel } from "../src/components/StatsPanel"
import { CharacterMapEditor } from "../src/components/CharacterMapEditor"
import { BatchToolbar } from "../src/components/BatchToolbar"
import { getStatisticsRange } from "../src/utils/stats"

const noop = () => {}
const total = { totalChars: 100, bodyChars: 90, totalLines: 10, bodyLines: 9 }
const range = { label: "选区统计", stats: { totalChars: 20, bodyChars: 10, totalLines: 3, bodyLines: 1 } }
const settled = renderToStaticMarkup(<StatsPanel stats={total} rangeStats={range} isRangeDragging={false} />)
assert(settled.startsWith('<details class="stats-details">'), "Statistics start collapsed, like matching settings")
assert(settled.includes('<summary>统计信息</summary>'))
assert(!settled.includes(' open='))
assert(settled.includes("选区统计"))
assert(settled.includes("全文字数"))
assert(settled.includes('class="panel-group-title">全文统计</h3>'))
assert(settled.includes('class="panel-group-title">选区统计</h3>'), "both statistics groups use the same heading level")
const dragging = renderToStaticMarkup(<StatsPanel stats={total} rangeStats={range} isRangeDragging />)
assert(!dragging.includes("松开鼠标后"))
assert(dragging.includes("选区统计"))
assert(dragging.includes("请选择范围"), "Keep the empty-state hint until the range drag is released")
assert(!dragging.includes("范围字数"), "Range numbers are not displayed during drag")
assert(dragging.includes("全文字数"))
const empty = renderToStaticMarkup(<StatsPanel stats={total} rangeStats={null} isRangeDragging={false} />)
assert(empty.includes("选区统计"))
assert(empty.includes("请选择范围"))
assert(!empty.includes("范围字数"))
assert(!empty.includes("章节统计"))
const lines = ["#1", "作者", "", "#2"].map((speaker, index) => ({ id: String(index), speaker, content: "内容" }))
assert.equal(getStatisticsRange(lines, null), null)
assert.equal(getStatisticsRange(lines, { anchorLineId: "0", focusLineId: "0" }), null, "A heading focus does not implicitly select a chapter")
assert.equal(getStatisticsRange(lines, { anchorLineId: "1", focusLineId: "1" }), null)
assert.equal(getStatisticsRange(lines, { anchorLineId: "missing", focusLineId: "1" }), null)
assert.deepEqual(getStatisticsRange(lines, { anchorLineId: "2", focusLineId: "0" }), { start: 0, end: 2, label: "选区统计" })
const roleProps = { activeSpeakers: ["作者"], characters: { 作者: { id: "writer", color: "#000000" } }, statistics: new Map([["作者", { chars: 123456, lines: 1234 }]]), onRenameCharacter: () => null, onUpdateCharacter: noop, onReorderCharacters: noop, onBeginEdit: noop, onEndEdit: noop, onShowStatisticsChange: noop }
const characters = renderToStaticMarkup(<CharacterMapEditor {...roleProps} showStatistics />)
assert(characters.includes("显示统计"))
assert(characters.replace(/<[^>]*>/g, "").includes("1234行 123456字"))
assert.equal((characters.match(/class="character-stat-number"/g) ?? []).length, 2)
assert(!characters.includes("·"))
assert(characters.indexOf("显示统计") < characters.indexOf("显示名"))
assert(!renderToStaticMarkup(<CharacterMapEditor {...roleProps} showStatistics={false} />).includes('class="character-stats"'))
const emptyChapter = renderToStaticMarkup(<BatchToolbar focusedCount={1} onCopy={noop} onCut={noop} onPasteBelow={noop} onDelete={noop} onSelectChapter={noop} chapterEmpty />)
assert(/disabled="">选中章节内容/.test(emptyChapter))
console.log("Statistics fold, selection-only ranges, empty states and aligned line/character counts passed.")
