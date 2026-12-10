import type { ScriptLine } from "../types"
import { DEFAULT_PLAIN_TEXT_OPTIONS, type PlainTextPatternOptions } from "./importPlainText"
import { DEFAULT_SEARCH_SCOPE, DEFAULT_SEARCH_OPTIONS, type SearchOptions, type SearchScope } from "./search"

export const EDITOR_UI_STORAGE_KEY = "vn-script-editor-ui-state"
export const DEFAULT_SIDEBAR_SECTIONS = {
  save: true, characters: true, settings: true, plainTextInsert: false,
  search: false, export: false, about: false
}
export type SidebarSectionKey = keyof typeof DEFAULT_SIDEBAR_SECTIONS
export type EditorUiState = {
  outlineCollapsed: boolean
  sidebarCollapsed: boolean
  collapsedOutlineIds: string[]
  sidebarSections: Record<SidebarSectionKey, boolean>
  activeLineId: string | null
  showCharacterStatistics: boolean
  typewriterMode: boolean
  searchScope: SearchScope
  searchOptions: SearchOptions
  plainTextOptions: PlainTextPatternOptions
  includePdfHeadings: boolean
  includePdfNotes: boolean
  statsExpanded: boolean
  plainTextSettingsExpanded: boolean
}
type EditorUiPatch = Partial<Omit<EditorUiState, "sidebarSections">> & { sidebarSections?: Partial<EditorUiState["sidebarSections"]> }

function normalizeUiState(value: unknown): EditorUiState {
  const defaults: EditorUiState = {
    outlineCollapsed: false, sidebarCollapsed: false, collapsedOutlineIds: [],
    sidebarSections: { ...DEFAULT_SIDEBAR_SECTIONS }, activeLineId: null,
    showCharacterStatistics: false, typewriterMode: false, searchScope: { ...DEFAULT_SEARCH_SCOPE }, searchOptions: { ...DEFAULT_SEARCH_OPTIONS },
    plainTextOptions: { ...DEFAULT_PLAIN_TEXT_OPTIONS }, includePdfHeadings: true, includePdfNotes: true,
    statsExpanded: false, plainTextSettingsExpanded: false
  }
  const isRecord = (item: unknown): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item)
  if (!isRecord(value)) return defaults
  const sections = isRecord(value.sidebarSections) ? value.sidebarSections : {}
  for (const key of Object.keys(DEFAULT_SIDEBAR_SECTIONS) as SidebarSectionKey[]) {
    if (typeof sections[key] === "boolean") defaults.sidebarSections[key] = sections[key]
  }
  for (const key of ["outlineCollapsed", "sidebarCollapsed", "showCharacterStatistics", "typewriterMode", "includePdfHeadings", "includePdfNotes", "statsExpanded", "plainTextSettingsExpanded"] as const) {
    if (typeof value[key] === "boolean") defaults[key] = value[key]
  }
  const scope = isRecord(value.searchScope) ? value.searchScope : {}
  for (const key of ["speaker", "content"] as const) if (typeof scope[key] === "boolean") defaults.searchScope[key] = scope[key]
  const matchOptions = isRecord(value.searchOptions) ? value.searchOptions : {}
  for (const key of ["fullMatch", "caseSensitive"] as const) if (typeof matchOptions[key] === "boolean") defaults.searchOptions[key] = matchOptions[key]
  const options = isRecord(value.plainTextOptions) ? value.plainTextOptions : {}
  if (options.speakerMatch === "chinese-colon" || options.speakerMatch === "renpy" || options.speakerMatch === "none") defaults.plainTextOptions.speakerMatch = options.speakerMatch
  if (options.hashMatch === "markdown-heading" || options.hashMatch === "note-and-internal-heading" || options.hashMatch === "none") defaults.plainTextOptions.hashMatch = options.hashMatch
  for (const key of ["trimLines", "skipEmptyLines"] as const) if (typeof options[key] === "boolean") defaults.plainTextOptions[key] = options[key]
  defaults.collapsedOutlineIds = Array.isArray(value.collapsedOutlineIds) ? [...new Set<string>(value.collapsedOutlineIds.filter((id: unknown) => typeof id === "string"))] : []
  defaults.activeLineId = typeof value.activeLineId === "string" ? value.activeLineId : null
  return defaults
}

export function loadEditorUiState(): EditorUiState {
  try {
    return normalizeUiState(JSON.parse(localStorage.getItem(EDITOR_UI_STORAGE_KEY) ?? "null"))
  } catch {
    return normalizeUiState(null)
  }
}

export function saveEditorUiState(patch: EditorUiPatch): boolean {
  try {
    const previous = loadEditorUiState()
    localStorage.setItem(EDITOR_UI_STORAGE_KEY, JSON.stringify(normalizeUiState({ ...previous, ...patch, sidebarSections: { ...previous.sidebarSections, ...patch.sidebarSections } })))
    return true
  } catch {
    return false
  }
}

export function resolveCachedFocus(lines: ScriptLine[], cachedId: string | null) {
  return lines.find((line) => line.id === cachedId)?.id ?? lines[0]?.id ?? null
}
