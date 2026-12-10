import type { VNProject } from "../types"
import { createDefaultCharacterProfile, getActiveSpeakers, lookupCharacter, renameCharacterOrderEntry, resolveCharacterDisplayOrder } from "./characters"
import { isRoleSpeaker } from "./lineTypes"

// Completed operations normalize text; save snapshots keep the exact live draft.
// Never mutate profiles, line objects or arrays shared with active/native history.
export function synchronizeProjectCharacters(project: VNProject, options: {
  normalizeSpeakers?: boolean
  idHints?: Record<string, string>
} = {}): VNProject {
  let lines = project.lines
  if (options.normalizeSpeakers !== false && lines.some(line => line.speaker !== line.speaker.trim())) {
    lines = lines.map(line => line.speaker === line.speaker.trim() ? line : { ...line, speaker: line.speaker.trim() })
  }
  const active = getActiveSpeakers(lines)
  const entries = active.map(name => {
    const hint = options.idHints && Object.prototype.hasOwnProperty.call(options.idHints, name) ? options.idHints[name] : undefined
    return [name, lookupCharacter(project.characters, name) ?? createDefaultCharacterProfile(name, hint)] as const
  })
  const sameCharacters = entries.length === Object.keys(project.characters).length && entries.every(([name, profile]) => lookupCharacter(project.characters, name) === profile)
  const characters = sameCharacters ? project.characters : Object.fromEntries(entries)
  const order = resolveCharacterDisplayOrder(active, project.settings.characterOrder)
  const previousOrder = project.settings.characterOrder ?? []
  const sameOrder = order.length === previousOrder.length && order.every((name, index) => name === previousOrder[index])
  const settings = sameOrder ? project.settings : { ...project.settings, characterOrder: order }
  return lines === project.lines && characters === project.characters && settings === project.settings
    ? project : { ...project, lines, characters, settings }
}

export function renameProjectCharacter(project: VNProject, currentName: string, value: string): { project: VNProject; error: string | null } {
  const name = value.trim()
  if (!isRoleSpeaker(name)) return { project, error: "请输入有效的角色名称。" }
  const active = getActiveSpeakers(project.lines)
  if (!active.includes(currentName)) return { project, error: "该角色已不在当前剧本中。" }
  if (name === currentName) return { project, error: null }
  if (active.includes(name)) return { project, error: `角色名称「${name}」已存在。如需合并说话人，请使用查找替换功能，将查找范围设置为说话人，并启用完整匹配与区分大小写后执行全部替换。当前这两个匹配选项尚未提供。` }
  const entries = Object.entries(project.characters).filter(([key]) => key !== currentName && key !== name)
  entries.push([name, lookupCharacter(project.characters, currentName) ?? createDefaultCharacterProfile(currentName)])
  return { error: null, project: synchronizeProjectCharacters({
    ...project,
    lines: project.lines.map(line => line.speaker.trim() === currentName ? { ...line, speaker: name } : line),
    characters: Object.fromEntries(entries),
    settings: { ...project.settings, characterOrder: renameCharacterOrderEntry(resolveCharacterDisplayOrder(active, project.settings.characterOrder), currentName, name) }
  }) }
}

// R1 role lifecycle does not read historical profiles/order. Other settings still
// follow the old whole-project history until H1 narrows the history projection.
export function synchronizeRestoredCharacters(restored: VNProject, current: VNProject): VNProject {
  return synchronizeProjectCharacters({ ...restored, characters: current.characters,
    settings: { ...restored.settings, characterOrder: current.settings.characterOrder } })
}
