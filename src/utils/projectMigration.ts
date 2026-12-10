import { APP_NAME, APP_VERSION } from "../constants/app"
import { DEFAULT_CHARACTER_COLOR } from "./colors"
import { createDefaultCharacterProfile, getActiveSpeakers, lookupCharacter } from "./characters"
import { createLineId } from "./ids"
import { getProjectValidationError } from "./projectValidation"
import type {
  CharacterMap,
  CharacterProfile,
  ExportSettings,
  ProjectMeta,
  ScriptLine,
  VNProject
} from "../types"

type LegacyCharacterValue = string | CharacterProfile

type LegacyProject = Partial<Omit<VNProject, "characters" | "lines" | "settings">> & {
  characters?: Record<string, LegacyCharacterValue>
  lines?: ScriptLine[]
  settings?: Partial<ExportSettings>
  meta?: Partial<ProjectMeta>
}

const defaultSettings: ExportSettings = {
  exportHeadings: true,
  indent: "",
  readingWrapChars: 32,
  editorFontSize: 16,
  characterOrder: []
}

function normalizeProjectMeta(meta: Partial<ProjectMeta> | undefined) {
  return {
    appName: typeof meta?.appName === "string" ? meta.appName : APP_NAME,
    appVersion: typeof meta?.appVersion === "string" ? meta.appVersion : APP_VERSION,
    createdAt: typeof meta?.createdAt === "string" ? meta.createdAt : undefined,
    updatedAt: typeof meta?.updatedAt === "string" ? meta.updatedAt : undefined
  }
}

export function clampReadingWrapChars(value: number) {
  if (Number.isNaN(value)) {
    return 32
  }

  return Math.min(60, Math.max(16, Math.round(value)))
}

export function clampEditorFontSize(value: number) {
  if (Number.isNaN(value)) {
    return 16
  }

  return Math.min(22, Math.max(11, Math.round(value)))
}

export function normalizeCharacterProfile(
  displayName: string,
  value: LegacyCharacterValue
): CharacterProfile {
  if (typeof value === "string") {
    return {
      id: value,
      color: DEFAULT_CHARACTER_COLOR
    }
  }

  const fallbackProfile = createDefaultCharacterProfile(displayName)

  return {
    id: typeof value?.id === "string" ? value.id : fallbackProfile.id,
    color: typeof value?.color === "string" ? value.color.trim() : DEFAULT_CHARACTER_COLOR
  }
}

export function normalizeCharacterMap(
  characters: Record<string, LegacyCharacterValue> | undefined
): CharacterMap {
  if (!characters || typeof characters !== "object") {
    return {}
  }

  return Object.fromEntries(
    Object.entries(characters).map(([displayName, value]) => [
      displayName.trim(),
      normalizeCharacterProfile(displayName.trim(), value)
    ])
  )
}

// Reserve every original key before repair, including valid keys appearing later.
function normalizeLines(lines: ScriptLine[]) {
  const occupied = new Set(lines.flatMap(line => typeof line.id === "string" && line.id.trim() ? [line.id] : []))
  const seen = new Set<string>()
  let suffix = 0
  const nextId = () => {
    const base = createLineId()
    let id = base
    while (occupied.has(id)) id = `${base}_${++suffix}`
    occupied.add(id)
    return id
  }
  if (!lines.length) return [{ id: nextId(), speaker: "", content: "" }]
  return lines.map(line => {
    const id = typeof line.id === "string" && line.id.trim() && !seen.has(line.id) ? line.id : nextId()
    seen.add(id)
    return { id, speaker: line.speaker.trim(), content: line.content }
  })
}

function normalizeCharacterOrder(characterOrder: unknown) {
  if (!Array.isArray(characterOrder)) {
    return []
  }

  return [...new Set((characterOrder as string[]).map(name => name.trim()).filter(Boolean))]
}

export function migrateProject(value: unknown): VNProject {
  const error = getProjectValidationError(value)
  if (error) throw new Error(error)
  const project = value as LegacyProject
  const lines = normalizeLines(project.lines!)
  const existing = normalizeCharacterMap(project.characters)
  const characters = {
    ...existing,
    ...Object.fromEntries(getActiveSpeakers(lines).filter(name => !lookupCharacter(existing, name))
      .map(name => [name, createDefaultCharacterProfile(name)]))
  }
  return {
    version: 1,
    title: typeof project?.title === "string" ? project.title : "",
    characters,
    lines,
    settings: {
      ...defaultSettings,
      exportHeadings: project.settings?.exportHeadings ?? defaultSettings.exportHeadings,
      indent: project.settings?.indent ?? defaultSettings.indent,
      readingWrapChars: clampReadingWrapChars(
        Number(project.settings?.readingWrapChars ?? defaultSettings.readingWrapChars)
      ),
      editorFontSize: clampEditorFontSize(
        Number(project.settings?.editorFontSize ?? defaultSettings.editorFontSize)
      ),
      characterOrder: normalizeCharacterOrder(project.settings?.characterOrder)
    },
    meta: normalizeProjectMeta(project.meta)
  }
}
