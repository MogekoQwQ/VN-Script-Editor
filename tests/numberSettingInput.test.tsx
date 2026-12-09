import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { NumberSettingInput, resolveNumberDraft } from "../src/components/NumberSettingInput"
import { clampEditorFontSize, clampReadingWrapChars } from "../src/utils/projectMigration"

for (const [normalize, min, max] of [[clampReadingWrapChars, 16, 60], [clampEditorFontSize, 11, 22]] as const) {
  assert.equal(resolveNumberDraft("999", max, normalize), max)
  assert.equal(resolveNumberDraft("5", min, normalize), min)
  assert.equal(resolveNumberDraft("", max, normalize), max)
  assert.equal(resolveNumberDraft("  ", min, normalize), min)
  assert.equal(resolveNumberDraft("18.7", min, normalize), 19)
}
const html = renderToStaticMarkup(<NumberSettingInput label="文字大小" value={22} min={11} max={22} suffix="px" normalize={clampEditorFontSize} onValueChange={() => {}} />)
assert(html.includes('class="reading-wrap-input external-step-input"'))
assert(html.includes('aria-label="增大文字大小" disabled=""'))
assert(html.includes('aria-label="减小文字大小"'))
assert(html.indexOf('class="number-step-buttons"') > html.indexOf('<input'))
assert(html.includes('aria-label="文字大小 px"'))
assert(html.includes('class="number-input-box"'))
assert(html.includes('class="number-input-suffix" aria-hidden="true">px</span>'))
assert(html.indexOf('class="number-input-suffix"') < html.indexOf('class="number-step-buttons"'))
const css = readFileSync("src/App.css", "utf8")
assert(/\.right-panel input\[type="number"\]\.reading-wrap-input\s*\{[^}]*width: 56px;[^}]*text-align: center;/s.test(css))
assert(/\.number-input-suffix\s*\{[^}]*position: absolute;[^}]*right: 3px;[^}]*bottom: 2px;/s.test(css))
console.log("Writing number limits, draft normalization and external step controls passed.")
