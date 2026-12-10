import { useState } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { LineEditor } from "../../src/components/LineEditor"
import { findMatches } from "../../src/utils/search"
import type { FocusField } from "../../src/components/Editor"
import "../../src/App.css"

if (new URLSearchParams(location.search).get("highlight") === "mark") Object.defineProperty(CSS, "highlights", { configurable: true, value: undefined })
const noop = () => {}
const contents = ["", "短句。", "尾随换行\n", "空行\n\n", "中英 Unicode İ 😀 é [变量]{标签} ".repeat(16), "无空格超长正文".repeat(80)]
const speakers = ["", "#", "#endmenu", "#menu", "#option", "#1", "#2", "#3", "#4", "超长的说话人名称".repeat(10)]
function Fixture() {
  const [speaker, setSpeaker] = useState(speakers[9])
  const [content, setContent] = useState(contents[4])
  const [size, setSize] = useState(16)
  const [width, setWidth] = useState(600)
  const [field, setField] = useState<FocusField | null>(null)
  const [feedback, setFeedback] = useState(false)
  const [report, setReport] = useState("待检查")
  const line = { id: "layout", speaker, content }
  const inspect = async () => {
    await document.fonts.ready
    const failures: object[] = []
    let cases = 0, maxDelta = 0
    const measure = () => {
      const row = document.querySelector<HTMLElement>(".line-editor")!
      const body = row.querySelector<HTMLElement>(".line-content-field")!
      const name = row.querySelector<HTMLElement>(".line-speaker-cell")!
      const r = row.getBoundingClientRect(), b = body.getBoundingClientRect(), n = name.getBoundingClientRect()
      return [r.height, b.x, b.y, b.width, b.height, n.height, document.getElementById("neighbor")!.getBoundingClientRect().y]
    }
    for (const font of [11, 16, 22]) for (const space of [320, 454, 700]) for (const name of speakers) for (const text of contents) {
      flushSync(() => { setSize(font); setWidth(space); setSpeaker(name); setContent(text); setField(null); setFeedback(false) })
      const before = measure()
      for (const editing of ["speaker", "content", null] as const) {
        flushSync(() => { setField(editing); setFeedback(true) })
        const after = measure()
        const delta = Math.max(...before.map((v, i) => Math.abs(v - after[i])))
        maxDelta = Math.max(maxDelta, delta)
        cases++
        if (delta > 0.1 && failures.length < 15) failures.push({ font, space, name, text: text.slice(0, 20), editing, before, after })
      }
      if (cases % 90 === 0) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    }
    setReport(JSON.stringify({ cases, maxDelta, nativeSizing: CSS.supports("field-sizing", "content"), highlight: CSS.highlights ? "custom" : "plain fallback", failures }, null, 2))
  }
  return <main style={{ padding: 20 }}>
    <button onClick={inspect}>执行布局矩阵</button>
    <div className="editor-body" style={{ width, "--editor-font-size": `${size}px`, "--reading-wrap-width": "32em" } as React.CSSProperties}>
      <LineEditor line={line} editingField={field} onRequestEdit={(_, target) => setField(target)} foldable={false} collapsed={false} onToggleFold={noop} speakerOptions={[]} readingWrapChars={32} editorFontSize={size} onSpeakerChange={(_, value) => setSpeaker(value)} onSpeakerCommit={noop} onContentChange={(_, value) => setContent(value)} onBeginTextEdit={noop} onEndTextEdit={() => setField(null)} onTextEditFocus={noop} onBlankLineClick={noop} onGutterPointerDown={noop} onInsertBelow={noop} onSwitchTextField={(_, current) => setField(current === "speaker" ? "content" : "speaker")} isActive={feedback} isRangeSelected={feedback} isDimmed={false} searchMatches={feedback ? findMatches([line], "文") : []} />
      <div id="neighbor">相邻行位置</div>
    </div>
    <pre id="report">{report}</pre>
  </main>
}
createRoot(document.getElementById("root")!).render(<Fixture />)
