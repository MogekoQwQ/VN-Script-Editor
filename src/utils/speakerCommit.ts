import type { VNProject } from "../types"
import { synchronizeProjectCharacters } from "./characterSync"

export function commitLineSpeaker(project: VNProject, lineId: string): VNProject {
  const target = project.lines.find((line) => line.id === lineId)
  if (!target) return project
  const speaker = target.speaker.trim()
  const content = speaker === "#endmenu" ? "" : target.content
  if (speaker === target.speaker && content === target.content) return synchronizeProjectCharacters(project)
  return synchronizeProjectCharacters({
    ...project,
    lines: project.lines.map((line) => line.id === lineId ? { ...line, speaker, content } : line)
  })
}
