import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { findMatches } from "../src/utils/search"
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
