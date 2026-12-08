import type { ScriptLine } from "../types"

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
}
type EditorUiPatch = Partial<Omit<EditorUiState, "sidebarSections">> & { sidebarSections?: Partial<EditorUiState["sidebarSections"]> }

export function loadEditorUiState(): EditorUiState {
  const defaults: EditorUiState = { outlineCollapsed: false, sidebarCollapsed: false, collapsedOutlineIds: [], sidebarSections: { ...DEFAULT_SIDEBAR_SECTIONS }, activeLineId: null }
  try {
    const value = JSON.parse(localStorage.getItem(EDITOR_UI_STORAGE_KEY) ?? "null")
    if (!value || typeof value !== "object" || Array.isArray(value)) return defaults
    for (const key of Object.keys(DEFAULT_SIDEBAR_SECTIONS) as SidebarSectionKey[]) {
      if (typeof value.sidebarSections?.[key] === "boolean") defaults.sidebarSections[key] = value.sidebarSections[key]
    }
    return {
      ...defaults,
      outlineCollapsed: value.outlineCollapsed === true,
      sidebarCollapsed: value.sidebarCollapsed === true,
      collapsedOutlineIds: Array.isArray(value.collapsedOutlineIds) ? [...new Set<string>(value.collapsedOutlineIds.filter((id: unknown) => typeof id === "string"))] : [],
      activeLineId: typeof value.activeLineId === "string" ? value.activeLineId : null
    }
  } catch {
    return defaults
  }
}

export function saveEditorUiState(patch: EditorUiPatch): boolean {
  try {
    const previous = loadEditorUiState()
    localStorage.setItem(EDITOR_UI_STORAGE_KEY, JSON.stringify({ ...previous, ...patch, sidebarSections: { ...previous.sidebarSections, ...patch.sidebarSections } }))
    return true
  } catch {
    return false
  }
}

export function resolveCachedFocus(lines: ScriptLine[], cachedId: string | null) {
  return lines.find((line) => line.id === cachedId)?.id ?? lines[0]?.id ?? null
}
