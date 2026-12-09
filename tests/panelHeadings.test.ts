import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const css = readFileSync("src/App.css", "utf8")
const main = css.match(/\.right-panel \.panel-section-header\s*\{([^}]+)\}/)![1]
assert(main.includes("font-size: 13px"), "Main headers override generic right-panel button sizing")
const large = css.match(/\.panel-section-caret\s*\{([^}]+)\}/)![1]
assert(large.includes("border-left: 7px"))
assert(large.includes("border-top: 5px"))
const small = css.match(/\.stats-details summary::before\s*\{([^}]+)\}/)![1]
assert(small.includes("border-left: 4px"))
assert(small.includes("border-top: 3px"))
assert(css.includes('.panel-section-header[aria-expanded="true"] .panel-section-caret { transform: rotate(90deg); }'))
assert(css.includes('.plain-text-match-settings[open] > summary::before,'))
console.log("Main/subsection heading sizes and state-dependent triangles passed.")
