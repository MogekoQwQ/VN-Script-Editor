import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { findMatches, findTextMatches, replaceAllOccurrences } from "../src/utils/search"
import { captureHistoryFrame, restoreHistoryFrame } from "../src/utils/history"
import { synchronizeProjectCharacters } from "../src/utils/characterSync"
import { migrateProject } from "../src/utils/projectMigration"
import { SearchReplacePanel } from "../src/components/SearchReplacePanel"
import { SearchHighlightedText } from "../src/components/SearchHighlightedText"

const lines = [{ id: "a", speaker: "Writer", content: 'writer <writer>\nWRITER & "text"' }]
assert.equal(findMatches(lines, "writer").length, 4)
assert.equal(findMatches(lines, "writer", { speaker: true, content: false }).length, 1)
assert.equal(findMatches(lines, "writer", { speaker: false, content: true }).length, 3)
assert.deepEqual(findMatches(lines, "writer", { speaker: false, content: false }), [])
assert.deepEqual(findMatches(lines, ""), [])
const matches = findMatches(lines, "writer")
const html = renderToStaticMarkup(<SearchHighlightedText text={lines[0].content} matches={matches} field="content" />)
assert.equal((html.match(/<mark /g) ?? []).length, 3)
assert(html.includes('&lt;<mark class="search-text-highlight">writer</mark>&gt;'))
assert(html.includes('WRITER</mark> &amp; &quot;text&quot;'))
assert.equal(renderToStaticMarkup(<SearchHighlightedText text="Writer" matches={[]} field="speaker" />), "Writer")
assert.equal(renderToStaticMarkup(<SearchHighlightedText text="Writer" matches={findMatches(lines, "writer", { speaker: false, content: true })} field="speaker" />), "Writer")
console.log("Search scope, case-insensitive matches and escaped inline highlighting passed.")

// All offsets are original UTF-16 offsets, including length-changing lowercase prefixes.
assert.deepEqual(findTextMatches("İ ABC 😀abc", "abc"), [{ start: 2, end: 5 }, { start: 8, end: 11 }])
assert.deepEqual(findTextMatches("Σςσ", "σ"), [{ start: 0, end: 1 }, { start: 1, end: 2 }, { start: 2, end: 3 }])
assert.deepEqual(findTextMatches("İ", "i"), []) // Unicode simple folding, no locale/normalization expansion.
assert.deepEqual(findTextMatches("é", "é"), [])
assert.deepEqual(findTextMatches("😀A😀", "😀"), [{ start: 0, end: 2 }, { start: 3, end: 5 }])
for (const fullMatch of [false, true]) for (const caseSensitive of [false, true]) {
  const options = { fullMatch, caseSensitive }
  const rows = ["Lane", "lane", "LaneX"].map((speaker, i) => ({ id: String(i), speaker, content: "" }))
  assert.equal(findMatches(rows, "Lane", { speaker: true, content: false }, options).length,
    fullMatch ? (caseSensitive ? 1 : 2) : (caseSensitive ? 2 : 3))
}
const exact = { fullMatch: true, caseSensitive: true }
const names = ["兰", "兰恩", "兰恩律师", "米兰"]
assert.deepEqual(names.map(name => replaceAllOccurrences(name, "兰", "兰恩", exact).value), ["兰恩", "兰恩", "兰恩律师", "米兰"])
assert.equal(findTextMatches("a\n", "a", exact).length, 0)
assert.equal(findTextMatches(" a ", "a", exact).length, 0)
assert.equal(findTextMatches(" ", " ", exact).length, 1)
assert.equal(findTextMatches("[a].*+$?^(){}|\\", "[a].*+$?^(){}|\\", exact).length, 1)
assert.deepEqual(replaceAllOccurrences("İ ABC 😀abc", "abc", "$&"), { value: "İ $& 😀$&", count: 2 })
assert.deepEqual(replaceAllOccurrences("aaa", "aa", "X"), { value: "Xa", count: 1 })
assert.deepEqual(replaceAllOccurrences("abc", "", "X"), { value: "abc", count: 0 })
const unicode = [{ id: "u", speaker: "", content: "İ ABC" }]
const marked = renderToStaticMarkup(<SearchHighlightedText text={unicode[0].content} matches={findMatches(unicode, "abc")} field="content" />)
assert(marked.includes('İ <mark class="search-text-highlight">ABC</mark>'))
console.log("Literal matching flags, original Unicode coordinates and replacement parity passed.")

const source = migrateProject({ lines: names.map((speaker, i) => ({ id: String(i), speaker, content: "正文" })), characters: { 兰: "lan", 兰恩: "lane" } })
const history = captureHistoryFrame(source)
const merged = synchronizeProjectCharacters({ ...source, lines: source.lines.map(line => ({ ...line, speaker: replaceAllOccurrences(line.speaker, "兰", "兰恩", exact).value })) })
assert.equal(merged.characters.兰, undefined)
assert.equal(merged.characters.兰恩, source.characters.兰恩)
const undone = restoreHistoryFrame(merged, history)
assert.equal(undone.characters.兰.id, "")
assert.equal(restoreHistoryFrame(undone, captureHistoryFrame(merged)).characters.兰, undefined)
const noop = () => {}
const panel = renderToStaticMarkup(<SearchReplacePanel searchScope={{speaker:true,content:false}} searchQuery="" replaceValue="" matchCount={0} currentMatchIndex={-1} statusText="" onSearchScopeChange={noop} onSearchQueryChange={noop} onReplaceValueChange={noop} onPreviousMatch={noop} onNextMatch={noop} onReplaceCurrent={noop} onReplaceAll={noop} onFocusChange={noop} />)
assert(panel.includes("完整匹配") && panel.includes("区分大小写"))
assert(!panel.split('aria-label="匹配方式"')[1].split("</div>")[0].includes("checked"))
