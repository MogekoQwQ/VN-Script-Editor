import { getCharacterProfile, resolveCharacterExportId } from "./characters"
import type { VNProject } from "../types"
import { parseScriptStructure } from "./scriptStructure"
import { isHeadingSpeaker, isNarrationSpeaker, isNoteSpeaker, normalizeSpeaker } from "./lineTypes"

export type RenpyExportOptions = {
  exportHeadings: boolean
  includeBlankLinesAroundHeadings: boolean
  fragment?: boolean
}

export function escapeRenpyText(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r\n|\r|\n/g, "\\n")
}

function exportFlat(project: VNProject, options: RenpyExportOptions) {
  const output: string[] = []

  project.lines.forEach((line) => {
    const speaker = normalizeSpeaker(line.speaker)
    const rawContent = line.content
    const content = rawContent.trim()

    if (!content) {
      return
    }

    if (isHeadingSpeaker(speaker)) {
      if (!options.exportHeadings) {
        return
      }

      const lastLine = output[output.length - 1]

      if (options.includeBlankLinesAroundHeadings && output.length > 0 && lastLine !== "") {
        output.push("")
      }

      output.push(...content.split(/\r?\n/).map((part) => `# ${part}`))

      if (options.includeBlankLinesAroundHeadings) {
        output.push("")
      }

      return
    }

    if (isNoteSpeaker(speaker)) {
      output.push(...content.split(/\r?\n/).map((part) => `# ${part}`))
      return
    }

    if (isNarrationSpeaker(speaker)) {
      output.push(`"${escapeRenpyText(rawContent)}"`)
      return
    }

    const characterId = resolveCharacterExportId(getCharacterProfile(project, speaker), speaker)
    output.push(`${characterId} "${escapeRenpyText(rawContent)}"`)
  })

  while (output[0] === "") {
    output.shift()
  }

  while (output.length > 0 && output[output.length - 1] === "") {
    output.pop()
  }

  return output.join("\n")
}

export function exportRenpy(project: VNProject, options: RenpyExportOptions) {
  if (options.fragment) return exportFragment(project, options)
  const { blocks, issues } = parseScriptStructure(project.lines)
  const errors = issues.filter((issue) => !issue.warning)
  if (errors.length) throw new Error(errors.map((issue) => `第 ${issue.line} 行：${issue.message}`).join("\n"))
  const menus = new Map(blocks.filter((block) => block.kind === "menu").map((block) => [block.start, block]))
  const output: string[] = []
  const flat = (start: number, end: number) => exportFlat({ ...project, lines: project.lines.slice(start, end) }, options)
  for (let index = 0; index < project.lines.length; index++) {
    const menu = menus.get(index)
    if (!menu) { const text = flat(index, index + 1); if (text) output.push(text); continue }
    output.push("menu:")
    const prompt = project.lines[index].content
    if (prompt.trim()) output.push(`    "${escapeRenpyText(prompt)}"`)
    const preamble = flat(index + 1, menu.options[0] ?? menu.end)
    if (preamble) output.push(...preamble.split("\n").map((part) => `    ${part}`))
    menu.options.forEach((option, position) => {
      output.push(`    "${escapeRenpyText(project.lines[option].content)}":`)
      const end = menu.options[position + 1] ?? menu.end
      const body = flat(option + 1, end)
      if (body) output.push(...body.split("\n").map((part) => `        ${part}`))
      if (issues.some((issue) => issue.warning && issue.line === option + 1)) output.push("        pass")
    })
    index = menu.end
  }
  return output.join("\n")
}

// No structure validation in fragment mode. Track only local indentation; stray
// markers cannot consume following dialogue or use context outside the range.
function exportFragment(project: VNProject, options: RenpyExportOptions) {
  const output: string[] = []
  type Frame = { bodyIndent: number; optionIndent: number; optionOpen: boolean; executable: boolean }
  const stack: Frame[] = []
  const indent = () => {
    const frame = stack[stack.length - 1]
    return frame ? (frame.optionOpen ? frame.optionIndent + 1 : frame.bodyIndent) : 0
  }
  const emit = (text: string, level: number) => output.push(...text.split("\n").map(part => `${"    ".repeat(level)}${part}`))
  const finishOption = (frame: Frame) => {
    if (frame.optionOpen && !frame.executable) emit("pass", frame.optionIndent + 1)
  }
  for (const line of project.lines) {
    const speaker = normalizeSpeaker(line.speaker)
    if (speaker === "#menu") {
      const level = indent()
      const parent = stack[stack.length - 1]
      if (parent?.optionOpen) parent.executable = true
      emit("menu:", level)
      stack.push({ bodyIndent: level + 1, optionIndent: level + 1, optionOpen: false, executable: false })
      if (line.content.trim()) emit(`"${escapeRenpyText(line.content)}"`, level + 1)
    } else if (speaker === "#option") {
      if (!stack.length) stack.push({ bodyIndent: 0, optionIndent: 0, optionOpen: false, executable: false })
      const frame = stack[stack.length - 1]
      finishOption(frame)
      emit(`"${escapeRenpyText(line.content)}":`, frame.optionIndent)
      frame.optionOpen = true
      frame.executable = false
    } else if (speaker === "#endmenu") {
      const frame = stack.pop()
      if (frame) finishOption(frame)
    } else {
      const text = exportFlat({ ...project, lines: [line] }, options)
      if (text) {
        emit(text, indent())
        const frame = stack[stack.length - 1]
        if (frame?.optionOpen && !isNoteSpeaker(speaker) && !isHeadingSpeaker(speaker)) frame.executable = true
      }
    }
  }
  while (stack.length) finishOption(stack.pop()!)
  return output.join("\n")
}
