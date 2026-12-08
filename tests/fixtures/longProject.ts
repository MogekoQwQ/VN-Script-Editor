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
