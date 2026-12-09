import { useState } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { SearchHighlightedText } from "../../src/components/SearchHighlightedText"
import { findMatches } from "../../src/utils/search"
import "../../src/App.css"

const text = "未编辑输入框时，上方工具条显示行范围操作。剪切、复制和删除作用于当前范围，粘贴插入到范围最后一行下方。点击输入框后恢复文字编辑。"
const line = { id: "sample", speaker: "助手", content: text }

function rows(element: HTMLElement) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const groups: { top: number; text: string }[] = []
  const top = element.getBoundingClientRect().top
  let node: Node | null
  while ((node = walker.nextNode())) {
    for (let index = 0; index < node.textContent!.length; index++) {
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + 1)
      const y = Math.round((range.getBoundingClientRect().top - top) * 10) / 10
      let group = groups.find((row) => row.top === y)
      if (!group) groups.push(group = { top: y, text: "" })
      group.text += node.textContent![index]
    }
  }
  return groups.map((row) => row.text)
}

function Fixture() {
  const [width, setWidth] = useState(512)
  const [query, setQuery] = useState("操作")
  const [report, setReport] = useState("待检查")
  const inspect = async () => {
    setReport("检查中")
    const mismatches: object[] = []
    let cases = 0
    let domChanges = 0
    for (const size of [320, 400, 454, 480, 496, 512, 528, 544]) {
      flushSync(() => { setWidth(size); setQuery("") })
      const baseline = rows(document.getElementById("highlight-sample")!)
      const baselineMarkup = document.getElementById("highlight-sample")!.innerHTML
      for (let start = 0; start < text.length; start++) {
        for (const length of [1, 2, 3, 5, 10]) {
          const term = text.slice(start, start + length)
          flushSync(() => setQuery(term))
          const highlighted = rows(document.getElementById("highlight-sample")!)
          if (document.getElementById("highlight-sample")!.innerHTML !== baselineMarkup) domChanges++
          cases++
          if (cases % 32 === 0) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
          if (JSON.stringify(baseline) !== JSON.stringify(highlighted)) {
            if (mismatches.length < 5) mismatches.push({ width: size, query: term, baseline, highlighted })
          }
        }
      }
    }
    setReport(JSON.stringify({ cases, paintOnly: typeof Highlight !== "undefined" && Boolean(CSS.highlights), domChanges, mismatches }, null, 2))
  }
  return <main style={{ padding: 24 }}>
    <button onClick={inspect}>检查换行一致性</button>
    <div style={{ width, fontSize: 16, lineHeight: 1.65 }}>
      <div id="highlight-sample" className="line-content-display"><SearchHighlightedText text={text} matches={findMatches([line], query)} field="content" /></div>
    </div>
    <pre id="report" data-state={report === "待检查" ? "idle" : report === "检查中" ? "running" : "done"}>{report}</pre>
  </main>
}

const root = createRoot(document.getElementById("root")!)
root.render(<Fixture />)
import.meta.hot?.dispose(() => root.unmount())
