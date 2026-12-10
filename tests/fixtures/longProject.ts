import type { VNProject } from "../../src/types"

export function createLongProject(lineCount = 10000): VNProject {
  return {
    version: 1,
    title: `${lineCount} 行压力测试`,
    characters: {
      作者: { id: "writer", color: "#990E00" },
      助手: { id: "helper", color: "#2F5D8C" }
    },
    settings: { exportHeadings: true, indent: "", readingWrapChars: 32, editorFontSize: 16 },
    lines: Array.from({ length: lineCount }, (_, index) => ({
      id: `stress_${index}`,
      speaker: index % 100 === 0 ? "#2" : index % 17 === 0 ? "#" : index % 3 === 0 ? "" : index % 2 === 0 ? "作者" : "助手",
      content: index % 100 === 0 ? `测试章节 ${index / 100 + 1}` : `第 ${index + 1} 行。` + "用于验证统计、连续选择及长文档编辑。".repeat(index % 4 + 1) + (index % 11 === 0 ? "\n行内手动换行不增加脚本行数。" : "")
    }))
  }
}

// Browser baseline profile; keep the original logical-test fixture stable.
export function createRepresentativeLongProject(): VNProject {
  const project = createLongProject(10000)
  project.title = "V1 万行混合剧本（隔离测试）"
  const longName = "这是用于验证单行省略与编辑几何一致性的超长角色名称 Lane"
  Object.assign(project.characters, {
    Lane: { id: "lane", color: "#884488" },
    lane: { id: "lane_lower", color: "#448844" },
    [longName]: { id: "long_name", color: "#444488" }
  })
  const examples = [
    ["#1", "第一幕"], ["#2", "第一章"], ["#3", "第一场"], ["#4", "细节"],
    ["Lane", "短句。"], ["lane", "中文 English İ ı Σ σ ς 😀 e\u0301 [变量] {b}标签{/b} \"引号\" \\n"],
    [longName, "长名称与普通正文。"], ["", ""], ["#", "备注\n第二段\n"],
    ["Lane", "尾随换行\n"], ["#menu", "前往哪里？"], ["#option", "书店"],
    ["Lane", "第一分支\n继续"], ["#option", "回家"], ["", "第二分支"],
    ["#endmenu", "汇合备注（E1 待实施）"], ["", "汇合之后。"]
  ]
  examples.forEach(([speaker, content], index) => {
    project.lines[index] = { id: `stress_${index}`, speaker, content }
  })
  project.lines[5000] = { id: "stress_5000", speaker: "Lane", content: "超长正文 中英 mixed。".repeat(1500) + "\n尾段\n" }
  project.lines[9997] = { id: "stress_9997", speaker: "#menu", content: "尚未写完的选择" }
  project.lines[9998] = { id: "stress_9998", speaker: "#option", content: "待续" }
  project.lines[9999] = { id: "stress_9999", speaker: "Lane", content: "结构尚未闭合也应能够保存。" }
  return project
}
