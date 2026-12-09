import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const css = readFileSync("src/App.css", "utf8")
const background = css.match(/\.virtual-script-row\.is-active,\s*\.virtual-script-row\.is-range-selected\s*\{([^}]+)\}/)![1]
assert(background.includes("background: rgba(100, 116, 139, 0.055)"))
assert(background.includes("border-radius: 8px"))
assert(!/height|margin|padding|transform/.test(background), "Paint must not change row layout")
const caps = css.match(/\.virtual-script-row\.is-active::before\s*\{([^}]+)\}/)![1]
assert(caps.includes("inset: 0;"))
assert(caps.includes("transparent 5px"))
assert(caps.includes("transparent calc(100% - 5px)"))
assert(!css.includes(".line-editor.is-active::after"))
assert(!css.includes("is-range-touching"))
console.log("Background uses the actual row box without extension or layout changes.")
