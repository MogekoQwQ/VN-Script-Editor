import type { VNProject } from "../types"
import { ensureCharacterProfile } from "./characters"

export function commitLineSpeaker(project: VNProject, lineId: string): VNProject {
  const target = project.lines.find((line) => line.id === lineId)
  if (!target) return project
  const speaker = target.speaker.trim()
  const content = speaker === "#endmenu" ? "" : target.content
  const characters = ensureCharacterProfile(project.characters, speaker)
  if (speaker === target.speaker && content === target.content && characters === project.characters) return project
  return {
    ...project,
    characters,
    lines: project.lines.map((line) => line.id === lineId ? { ...line, speaker, content } : line)
  }
}
