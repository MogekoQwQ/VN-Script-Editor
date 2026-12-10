import assert from "node:assert/strict"
import { renderToStaticMarkup } from "react-dom/server"
import { RecoveryPanel } from "../src/components/RecoveryPanel"

const props = { statusText: "保护仍然有效", onBackup() {}, onCreate() {}, onReset() {}, async onImport() {} }
const invalid = renderToStaticMarkup(<RecoveryPanel {...props} recovery={{ kind: "invalid", raw: "<script>private raw</script>", reason: "json" }} />)
assert.ok(invalid.includes("下载原始数据备份"))
assert.ok(invalid.includes("新建项目并替换"))
assert.ok(invalid.includes('role="status"'))
assert.ok(!invalid.includes("private raw"), "do not inject corrupted data into the page")
const detailed = renderToStaticMarkup(<RecoveryPanel {...props} recovery={{ kind: "invalid", raw: "private raw", reason: "model", detail: "lines[0].content：必须是文字。<script>" }} />)
assert.ok(detailed.includes('role="alert"'))
assert.ok(detailed.includes("lines[0].content"))
assert.ok(detailed.includes("&lt;script&gt;"), "diagnostic paths must be escaped by React")
assert.ok(!detailed.includes("private raw"))
const unavailable = renderToStaticMarkup(<RecoveryPanel {...props} recovery={{ kind: "unavailable" }} />)
assert.ok(unavailable.includes("无法读取浏览器本地存储"))
assert.ok(!unavailable.includes("下载原始数据备份"))
console.log("Recovery panel rendering tests passed")
