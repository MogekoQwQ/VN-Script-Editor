/// <reference types="vite/client" />
import { installRegressionIo } from "./regressionIo"
import { observeEditorWork } from "../../src/utils/editorWork"
import React, { Profiler } from "react"
import { createRoot } from "react-dom/client"
import App from "../../src/App"
import "../../src/App.css"
import { createRepresentativeLongProject } from "./longProject"
import { STORAGE_KEY } from "../../src/utils/projectStorage"

installRegressionIo()

// Dedicated loopback port + fresh browser context only. Never seed a normal app origin.
if (location.hostname !== "127.0.0.1" || location.port !== "5197") {
  throw new Error("请在隔离浏览器中使用 127.0.0.1:5197")
}
if (new URLSearchParams(location.search).get("locks") === "off") {
  Object.defineProperty(navigator, "locks", { configurable: true, value: undefined })
}
const controls = document.getElementById("baseline-controls")!
controls.style.cssText = "position:fixed;bottom:0;left:0;right:0;z-index:9999;background:#fff;border:1px solid #aaa;font:12px monospace;max-height:160px;overflow:auto;padding:6px"
const output = document.createElement("pre")
output.id = "baseline-report"
output.style.margin = "4px"
let work: Record<string, number> = {}
const stopWork = observeEditorWork(kind => { work[kind] = (work[kind] ?? 0) + 1 })
import.meta.hot?.dispose(stopWork)
let commits = 0
let renderMs = 0
let lastInput: unknown = null
let projectWriteAttempts = 0
let projectSerializations = 0
let lineArraySerializations = 0
let measurementStart = performance.now()
let writes: { ms: number; success: boolean; line4?: { speaker: string; content: string } }[] = []
let lifecycle: { ms: number; type: string; visibility: string }[] = []
let inputs: number[] = []
for (const type of ["visibilitychange", "pagehide"]) {
  const target = type === "visibilitychange" ? document : window
  target.addEventListener(type, () => {
    lifecycle.push({ ms: performance.now() - measurementStart, type, visibility: document.visibilityState })
    report()
  })
}
// Fault injection is confined to this isolated test page, before App mounts.
const nativeGet = Storage.prototype.getItem
const nativeSet = Storage.prototype.setItem
let fault = sessionStorage.getItem("baseline-storage-fault")
const nativeStringify = JSON.stringify
JSON.stringify = ((value, replacer, space) => {
  if (value && Array.isArray(value.lines) && value.settings) projectSerializations++
  if (Array.isArray(value) && value.length && typeof value[0]?.speaker === "string" && typeof value[0]?.content === "string") lineArraySerializations++
  return nativeStringify(value, replacer, space)
}) as typeof JSON.stringify
Storage.prototype.getItem = function(key) {
  if (this === localStorage && key === STORAGE_KEY && fault === "read") throw Error("test read failure")
  return nativeGet.call(this, key)
}
Storage.prototype.setItem = function(key, value) {
  const projectSlot = this === localStorage && key === STORAGE_KEY
  if (projectSlot) {
    projectWriteAttempts++
    if (fault === "write") {
      writes.push({ ms: performance.now() - measurementStart, success: false })
      throw Error("test write failure")
    }
  }
  nativeSet.call(this, key, value)
  if (projectSlot) {
    writes.push({ ms: performance.now() - measurementStart, success: true, line4: JSON.parse(value).lines?.[4] })
    writes = writes.slice(-50)
    report()
  }
}
if (fault === "backup") URL.createObjectURL = () => { throw Error("test backup failure") }
function report() {
  const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-script-line-id]"))
  output.textContent = JSON.stringify({
    environment: { userAgent: navigator.userAgent, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio },
    mountedRows: rows.length,
    editorControls: document.querySelectorAll(".line-editor input,.line-editor textarea").length,
    pendingOperations: { files: pendingFiles.map(item => item.name), paste: pendingClipboard.map(item => item.label) },
    scrollTop: document.querySelector<HTMLElement>(".editor-scroll-area")?.scrollTop,
    rangeSelection: { dragging: Boolean(document.querySelector(".panel-editor.is-range-dragging")),
      summary: document.querySelector(".batch-toolbar-summary")?.textContent,
      focus: document.querySelector<HTMLElement>(".virtual-script-row.is-active")?.dataset.virtualLineId },
    work, commits, renderMs: Math.round(renderMs * 100) / 100, lastInput, projectSerializations, lineArraySerializations, writes, lifecycle, inputs,
    focus: document.activeElement?.getAttribute("aria-label"),
    storage: (() => {
      const raw = nativeGet.call(localStorage, STORAGE_KEY)
      let summary = null
      try {
        const project = JSON.parse(raw ?? "null")
        if (project?.lines) summary = { title: project.title, lineCount: project.lines.length, line4: project.lines[4], characters: project.characters, characterOrder: project.settings?.characterOrder }
      } catch { /* A malformed recovery fixture is intentional. */ }
      return { fault, projectWriteAttempts, raw: raw && raw.length > 1000 ? `${raw.length} chars` : raw, summary }
    })(),
    rows: rows.slice(0, 12).map(row => {
      const r = row.getBoundingClientRect()
      const text = row.querySelector<HTMLElement>(".line-content-field")!
      const t = text.getBoundingClientRect()
      const s = getComputedStyle(text)
      return { id: row.dataset.scriptLineId, y: r.y, height: r.height, textX: t.x, textY: t.y, textHeight: t.height, width: t.width, font: s.font, lineHeight: s.lineHeight }
    })
  }, null, 2)
}
function button(label: string, action: () => void, preserveFocus = false) {
  const el = document.createElement("button")
  el.textContent = label
  if (preserveFocus) el.onmousedown = event => event.preventDefault()
  el.onclick = action
  controls.append(el)
}
const showControls = document.createElement("button")
showControls.textContent = "显示测量栏"
showControls.hidden = true
showControls.style.cssText = "position:fixed;bottom:0;left:0;z-index:9999;font:12px monospace"
showControls.onmousedown = event => event.preventDefault()
showControls.onclick = () => { controls.hidden = false; showControls.hidden = true }
document.body.append(showControls)
button("隐藏测量栏", () => { controls.hidden = true; showControls.hidden = false })
button("载入万行样本", () => seed(JSON.stringify(createRepresentativeLongProject())))
button("读取 DOM 基线", report, true)
button("清零测量", () => {
  work = {}
  commits = 0; renderMs = 0; lastInput = null; projectSerializations = 0; lineArraySerializations = 0
  projectWriteAttempts = 0; writes = []; lifecycle = []; inputs = []; measurementStart = performance.now(); report()
}, true)
button("模拟保存写入失败", () => { fault = "write"; report() }, true)
button("解除保存写入故障", () => { fault = ""; report() }, true)
button("模拟 pagehide 补写", () => { window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })); report() }, true)
button("模拟 pageshow 恢复", () => { window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); report() }, true)
button("模拟 freeze 暂停", () => { document.dispatchEvent(new Event("freeze")); report() }, true)
button("模拟 resume 恢复", () => { document.dispatchEvent(new Event("resume")); report() }, true)
button("模拟外部项目写入", () => {
  const changed = createRepresentativeLongProject()
  changed.title = "S3 外部保存版本"
  changed.lines[4].content = "外部写入，不得被旧窗口覆盖。"
  nativeSet.call(localStorage, STORAGE_KEY, JSON.stringify(changed))
  report()
}, true)
button("保留焦点导出项目", () => {
  Array.from(document.querySelectorAll<HTMLButtonElement>(".save-panel button")).find(el => el.textContent === "导出项目")?.click()
}, true)
function seed(raw: string | null, fault = "") {
  sessionStorage.setItem("baseline-storage-fault", fault)
  if (raw === null) localStorage.removeItem(STORAGE_KEY)
  else nativeSet.call(localStorage, STORAGE_KEY, raw)
  location.reload()
}
button("测试损坏 JSON", () => seed('{损坏原文\\n😀'))
button("测试错误模型", () => seed('{"lines":"bad"}'))
button("测试未来版本", () => seed('{"version":999,"lines":[]}'))
button("测试读取失败", () => seed('{读取不可用原文}', "read"))
button("测试替换写入失败", () => seed('{写入失败原文}', "write"))
button("测试备份失败", () => seed('{备份失败原文}', "backup"))
button("测试无保存数据", () => seed(null))
function chooseFile(raw: string, filename = "isolated.vns") {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  const data = new DataTransfer()
  data.items.add(new File([raw], filename, { type: "application/json" }))
  input.files = data.files
  input.dispatchEvent(new Event("change", { bubbles: true }))
}
button("测试合法导入文件", () => chooseFile(JSON.stringify(createRepresentativeLongProject())))
button("测试无效导入文件", () => chooseFile('{"lines":"bad"}'))
button("测试未来导入文件", () => chooseFile('{"version":999,"lines":[]}'))
// D1 boundary fixtures: real file-input/import and local-recovery paths, never app internals.
const d1Candidate = {
  title: "D1 迁移候选",
  characters: JSON.parse('{"__proto__":{"id":"prototype_role","color":"#123456"}," Lane ":"legacy_id"}'),
  lines: [
    { id: "duplicate", speaker: " Lane ", content: "  保留空白\n尾随换行\n" },
    { id: "duplicate", speaker: "__proto__", content: "原型名称角色" },
    { speaker: "constructor", content: "缺失 ID" },
    { id: "end", speaker: " #endmenu ", content: "保留汇合备注" },
    { id: "open", speaker: "#menu", content: "未闭合结构可以保存" }
  ]
}
button("D1 导入迁移候选", () => chooseFile(JSON.stringify(d1Candidate)))
button("D1 导入错误正文", () => chooseFile(JSON.stringify({ lines: [{ id: "bad", speaker: "Lane", content: 123 }] })))
button("D1 导入角色冲突", () => chooseFile(JSON.stringify({ ...d1Candidate, characters: { " Lane ": "one", Lane: "two" } })))
button("D1 恢复错误正文", () => seed(JSON.stringify({ lines: [{ id: "bad", speaker: "Lane", content: 123 }] })))
button("D1 恢复未知字段", () => seed(JSON.stringify({ ...d1Candidate, translations: ["不得丢弃"] })))
button("D1 恢复迁移候选", () => seed(JSON.stringify(d1Candidate)))

const pendingFiles: { name: string; resolve: (raw: string) => void; reject: (reason: Error) => void }[] = []
const nativeFileText = File.prototype.text
File.prototype.text = function() {
  if (!this.name.startsWith("delayed")) return nativeFileText.call(this)
  return new Promise((resolve, reject) => pendingFiles.push({ name: this.name, resolve, reject }))
}
button("开始延迟导入", () => chooseFile("", "delayed.vns"))
function finishFile(name: string, raw: string, fail = false) {
  const index = pendingFiles.findIndex(item => item.name === name)
  if (index < 0) return
  const [item] = pendingFiles.splice(index, 1)
  if (fail) item.reject(Error("isolated read failure"))
  else item.resolve(raw)
}
button("完成延迟导入", () => finishFile("delayed.vns", JSON.stringify({ ...createRepresentativeLongProject(), title: "不得导入的旧请求" })), true)
let clipboardLabel: string | null = null
const pendingClipboard: { label: string; resolve: (text: string) => void }[] = []
if (navigator.clipboard) {
  const nativeReadText = navigator.clipboard.readText.bind(navigator.clipboard)
  navigator.clipboard.readText = () => clipboardLabel !== null
    ? new Promise(resolve => pendingClipboard.push({ label: clipboardLabel!, resolve }))
    : nativeReadText()
}
function beginPaste(label: string) {
  clipboardLabel = label
  Array.from(document.querySelectorAll<HTMLButtonElement>(".batch-toolbar button")).find(el => el.textContent === "粘贴")?.click()
  clipboardLabel = null
  report()
}
function finishPaste(label: string, text: string) {
  const index = pendingClipboard.findIndex(item => item.label === label)
  if (index >= 0) pendingClipboard.splice(index, 1)[0].resolve(text)
  report()
}
button("开始延迟粘贴", () => beginPaste("old"), true)
button("完成延迟粘贴", () => finishPaste("old", "不得插入的旧粘贴结果"), true)
const a1Project = (title = "A1 三行项目") => ({
  version: 1, title, characters: {},
  lines: ["A", "B", "C"].map((content, index) => ({ id: `a1_${index}`, speaker: "", content })),
  settings: { exportHeadings: true, indent: "", readingWrapChars: 32, editorFontSize: 16 }
})
button("A1 载入三行项目", () => seed(JSON.stringify(a1Project())))
button("EX1 载入选区导出样本", () => seed(JSON.stringify({
  ...a1Project("共通线"),
  characters: { 兰: { id: "lan", color: "#112233" } },
  lines: [
    ["#1", "完整章节"], ["兰", '台词 "引号"\\路径\n下一行 [变量]{b}'], ["", "旁白"],
    ["#menu", "去哪里？"], ["#option", "书店"], ["兰", "分支一"],
    ["#option", "回家"], ["#", "备注"], ["#endmenu", "汇合备注"],
    ["#1", "不完整片段"], ["#option", "孤立选项"], ["", "孤立后旁白"],
    ["#endmenu", "孤立结束备注"], ["#menu", "未闭合"], ["新角色", "末行台词"]
  ].map(([speaker, content], index) => ({ id: `ex_${index}`, speaker, content }))
})))
for (const label of ["A", "B"]) {
  button(`A1 开始导入 ${label}`, () => chooseFile("", `delayed-${label}.vns`), true)
  button(`A1 完成导入 ${label}`, () => finishFile(`delayed-${label}.vns`, JSON.stringify(a1Project(`A1 导入 ${label}`))), true)
  button(`A1 拒绝导入 ${label}`, () => finishFile(`delayed-${label}.vns`, "", true), true)
  button(`A1 开始粘贴 ${label}`, () => beginPaste(label), true)
  button(`A1 完成粘贴 ${label}`, () => finishPaste(label, `A1 粘贴 ${label}`), true)
}
const r1Project = {
  version: 1, title: "R1 角色同步验收", settings: { exportHeadings: true, indent: "", readingWrapChars: 32, editorFontSize: 16, characterOrder: ["兰恩", "兰", "Lane", "lane", "未使用"] },
  characters: { 兰: { id: "lan", color: "#112233" }, 兰恩: { id: "lane", color: "#445566" }, Lane: { id: "upper", color: "#111111" }, lane: { id: "lower", color: "#222222" }, 未使用: { id: "unused", color: "#333333" } },
  lines: ["兰", "兰", "兰恩", "Lane", "lane"].map((speaker, i) => ({ id: `r1_${i}`, speaker, content: `第 ${i} 行正文\n尾随换行\n` }))
}
button("R1 载入角色样本", () => seed(JSON.stringify(r1Project)))
button("R1 导入角色样本", () => chooseFile(JSON.stringify(r1Project)))
button("H1 载入折叠样本", () => seed(JSON.stringify({
  ...r1Project, title: "H1 历史验收",
  lines: [{ id: "hist_h", speaker: "#1", content: "历史章节" },
    { id: "hist_a", speaker: "兰", content: "原文 A" }, { id: "hist_b", speaker: "兰恩", content: "原文 B" }]
})))
button("G2 载入折叠范围样本", () => seed(JSON.stringify({
  ...r1Project, title: "G2 隐藏范围验收",
  lines: [{ id: "g2_h", speaker: "#1", content: "第一章" }, { id: "g2_a", speaker: "兰", content: "隐藏 A" },
    { id: "g2_b", speaker: "兰恩", content: "隐藏 B" }, { id: "g2_next", speaker: "#1", content: "第二章" },
    { id: "g2_c", speaker: "兰", content: "范围终点" }]
})))
// Deterministic DOM pointer gestures exercise actual React/virtual-scroll handlers.
// These supplement, rather than impersonate, native mouse and system-window checks.
const dragPointerId = 73041
let dragX = 0
function rangeGesture(direction: "up" | "down") {
  const host = document.querySelector<HTMLElement>(".editor-scroll-area")!
  const area = host.getBoundingClientRect()
  const rows = Array.from(host.querySelectorAll<HTMLElement>("[data-virtual-line-id]"))
    .filter(row => { const rect = row.getBoundingClientRect(); return rect.bottom > area.top + 20 && rect.top < area.bottom - 20 })
  const row = direction === "down" ? rows[0] : rows[rows.length - 1]
  const gutter = row?.querySelector<HTMLButtonElement>(".line-gutter")
  if (!gutter) return
  const rect = gutter.getBoundingClientRect()
  dragX = rect.x + rect.width / 2
  gutter.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, buttons: 1, pointerId: dragPointerId, isPrimary: true,
    clientX: dragX, clientY: Math.max(area.top + 10, Math.min(area.bottom - 10, rect.y + 8)) }))
  window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, buttons: 1, pointerId: dragPointerId,
    clientX: dragX, clientY: direction === "down" ? area.bottom - 3 : area.top + 3 }))
}
button("G2 向下持续拖选", () => rangeGesture("down"), true)
button("G2 向上持续拖选", () => rangeGesture("up"), true)
button("G2 松开拖选", () => window.dispatchEvent(new PointerEvent("pointerup", { pointerId: dragPointerId })), true)
button("G2 取消拖选", () => window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: dragPointerId })), true)
button("G2 拖出窗口", () => window.dispatchEvent(new PointerEvent("pointerout", { pointerId: dragPointerId, relatedTarget: null, clientX: -2, clientY: 250 })), true)
button("G2 模拟失焦", () => window.dispatchEvent(new Event("blur")), true)
controls.append(output)
document.addEventListener("input", event => {
  if (!(event.target instanceof HTMLTextAreaElement) && !(event.target instanceof HTMLInputElement)) return
  if (!event.target.closest(".line-editor")) return
  const start = performance.now()
  inputs.push(start - measurementStart)
  inputs = inputs.slice(-100)
  requestAnimationFrame(() => { lastInput = { inputEventToNextRafMs: performance.now() - start }; report() })
}, true)
createRoot(document.getElementById("root")!).render(
  <Profiler id="baseline" onRender={(_id, _phase, duration) => { commits++; renderMs += duration }}><App /></Profiler>
)
report()
