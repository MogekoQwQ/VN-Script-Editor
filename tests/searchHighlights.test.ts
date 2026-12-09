import assert from "node:assert/strict"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { SearchHighlightedText } from "../src/components/SearchHighlightedText"
import { addSearchHighlights, SEARCH_HIGHLIGHT_NAME, supportsSearchHighlights } from "../src/utils/searchHighlights"

assert(!supportsSearchHighlights(), "Unsupported environments use the existing inline fallback")
const registry = new Map()
Object.assign(globalThis, { CSS: { highlights: registry }, Highlight: class extends Set {} })
assert(supportsSearchHighlights())
const text = '中文 mixed <text> & "内容"'
const matches = [{ lineId: "test", field: "content" as const, start: 0, end: 2 }]
assert.equal(
  renderToStaticMarkup(createElement(SearchHighlightedText, { text, matches, field: "content" })),
  renderToStaticMarkup(createElement(SearchHighlightedText, { text, matches: [], field: "content" })),
  "Turning painting on/off must leave identical text markup"
)
const node = {
  length: 10,
  ownerDocument: { createRange: () => ({ start: -1, end: -1, setStart(_node: unknown, offset: number) { this.start = offset }, setEnd(_node: unknown, offset: number) { this.end = offset } }) }
} as unknown as Text
const cleanupFirst = addSearchHighlights(node, [{ start: 0, end: 2 }, { start: 4, end: 7 }])
assert.equal(registry.get(SEARCH_HIGHLIGHT_NAME).size, 2)
const cleanupSecond = addSearchHighlights(node, [{ start: 8, end: 10 }])
assert.equal(registry.get(SEARCH_HIGHLIGHT_NAME).size, 3)
cleanupFirst()
assert.equal(registry.get(SEARCH_HIGHLIGHT_NAME).size, 1, "Unmounting one row must not clear other visible rows")
cleanupFirst()
assert.equal(registry.get(SEARCH_HIGHLIGHT_NAME).size, 1)
cleanupSecond()
assert(!registry.has(SEARCH_HIGHLIGHT_NAME))
addSearchHighlights(node, [{ start: -1, end: 3 }, { start: 0, end: 11 }, { start: 2, end: 2 }])()
assert(!registry.has(SEARCH_HIGHLIGHT_NAME), "Invalid/stale offsets must not cause a Range exception")
console.log("Paint-only highlight registration, independent row cleanup and invalid offsets passed.")
