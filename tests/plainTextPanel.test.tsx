import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { PlainTextInsertPanel } from "../src/components/PlainTextInsertPanel"

const html = renderToStaticMarkup(<PlainTextInsertPanel onInsert={() => true} />)
assert(html.includes('<details class="plain-text-match-settings">'))
assert(!html.includes('<details class="plain-text-match-settings" open'))
assert(html.includes("备注 + 内部标记"))
for (const label of ["输入行数", "将插入", "台词行数", "旁白行数", "识别到的说话人数"]) assert(html.includes(label))
for (const removed of ["备注行数", "标题行数", "识别内部分支标记", "插入位置", "<select"]) assert(!html.includes(removed))
assert(html.includes('placeholder="请输入文本"'))
assert(html.indexOf('class="plain-text-insert-preview"') < html.indexOf('<textarea'))
assert(html.indexOf('<textarea') < html.indexOf('class="panel-actions"'))
assert(html.indexOf('class="panel-actions"') < html.indexOf('<details class="plain-text-match-settings">'))
assert(html.indexOf('class="panel-actions"') < html.indexOf('class="plain-text-insert-status panel-hint"'))
assert(html.indexOf('class="plain-text-insert-status panel-hint"') < html.indexOf('<details class="plain-text-match-settings">'))
assert.equal((html.match(/type="radio"/g) ?? []).length, 6)
assert.equal((html.match(/type="checkbox"/g) ?? []).length, 2)
assert(html.includes('disabled="">插入到脚本'))
console.log("Plain-text settings fold, compact controls and five retained statistics passed.")
