import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { BatchToolbar } from "../src/components/BatchToolbar"

const noop = () => {}
const props = { focusedCount: 1, onCopy: noop, onCut: noop, onPasteBelow: noop, onDelete: noop, onSelectChapter: noop }
const html = renderToStaticMarkup(<BatchToolbar {...props} />)
for (const label of ["选中章节内容", "剪切", "复制", "粘贴", "删除"]) assert(html.includes(`>${label}</button>`))
assert(!html.includes("在下方粘贴"))
assert.equal((html.match(/tabindex="-1"/g) ?? []).length, 5, "The toolbar must not enter the editor's Tab cycle")
const disabled = renderToStaticMarkup(<BatchToolbar {...props} chapterEmpty />)
assert(disabled.includes('disabled="">选中章节内容'))
const hidden = renderToStaticMarkup(<BatchToolbar {...props} hidden />)
assert(hidden.includes('visibility:hidden'))
assert(hidden.includes('aria-hidden="true"'))
const css = readFileSync("src/App.css", "utf8")
assert(/\.batch-toolbar button:active:not\(:disabled\)\s*\{[^}]*transform: translateY\(1px\)/s.test(css))
assert(/\.batch-toolbar button:focus-visible\s*\{[^}]*outline:/s.test(css))
assert(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.batch-toolbar button \{ transition: none; \}/s.test(css))
console.log("Toolbar labels, disabled/focus states and scoped press feedback passed.")
