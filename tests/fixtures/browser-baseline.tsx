import React, { Profiler } from "react"
import { createRoot } from "react-dom/client"
import App from "../../src/App"
import "../../src/App.css"
import { createRepresentativeLongProject } from "./longProject"
import { STORAGE_KEY } from "../../src/utils/projectStorage"

// Dedicated loopback port + fresh browser context only. Never seed a normal app origin.
if (location.hostname !== "127.0.0.1" || location.port !== "5197") {
  throw new Error("请在隔离浏览器中使用 127.0.0.1:5197")
}
const controls = document.getElementById("baseline-controls")!
controls.style.cssText = "position:fixed;bottom:0;left:0;right:0;z-index:9999;background:#fff;border:1px solid #aaa;font:12px monospace;max-height:160px;overflow:auto;padding:6px"
const output = document.createElement("pre")
output.style.margin = "4px"
let commits = 0
let renderMs = 0
let lastInput: unknown = null
function report() {
  const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-script-line-id]"))
  output.textContent = JSON.stringify({
    environment: { userAgent: navigator.userAgent, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio },
    mountedRows: rows.length,
    editorControls: document.querySelectorAll(".line-editor input,.line-editor textarea").length,
    commits, renderMs: Math.round(renderMs * 100) / 100, lastInput,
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
button("载入万行样本", () => { localStorage.setItem(STORAGE_KEY, JSON.stringify(createRepresentativeLongProject())); location.reload() })
button("读取 DOM 基线", report, true)
button("清零测量", () => { commits = 0; renderMs = 0; lastInput = null; report() }, true)
controls.append(output)
document.addEventListener("input", event => {
  if (!(event.target instanceof HTMLTextAreaElement) && !(event.target instanceof HTMLInputElement)) return
  if (!event.target.closest(".line-editor")) return
  const start = performance.now()
  requestAnimationFrame(() => { lastInput = { inputEventToNextRafMs: performance.now() - start }; report() })
}, true)
createRoot(document.getElementById("root")!).render(
  <Profiler id="baseline" onRender={(_id, _phase, duration) => { commits++; renderMs += duration }}><App /></Profiler>
)
report()
