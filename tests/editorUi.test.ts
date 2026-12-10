import assert from "node:assert/strict"
import { DEFAULT_SIDEBAR_SECTIONS, EDITOR_UI_STORAGE_KEY, loadEditorUiState, resolveCachedFocus, saveEditorUiState } from "../src/utils/editorUiStorage"
import { buildPrintableHtml } from "../src/utils/exportPdfHtml"
import { defaultProject } from "../src/data/defaultProject"

const storage = new Map<string, string>()
globalThis.localStorage = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) } as unknown as Storage
assert.deepEqual(loadEditorUiState().sidebarSections, DEFAULT_SIDEBAR_SECTIONS)
assert.deepEqual(loadEditorUiState().searchOptions, { fullMatch: false, caseSensitive: false })
assert.equal(loadEditorUiState().showCharacterStatistics, false)
assert(saveEditorUiState({
  showCharacterStatistics: true, typewriterMode: true,
  searchScope: { speaker: false, content: true },
  searchOptions: { fullMatch: true, caseSensitive: true },
  plainTextOptions: { speakerMatch: "renpy", hashMatch: "none", skipEmptyLines: false, trimLines: false },
  includePdfHeadings: false, includePdfNotes: false,
  statsExpanded: true, plainTextSettingsExpanded: true
}))
assert(saveEditorUiState({ outlineCollapsed: true, activeLineId: "line_6" }))
assert(saveEditorUiState({ sidebarSections: { export: true }, collapsedOutlineIds: ["line_1"] }))
assert(saveEditorUiState({ sidebarCollapsed: true }))
assert.equal(loadEditorUiState().activeLineId, "line_6", "Partial writes from panels must preserve focus")
assert.equal(loadEditorUiState().outlineCollapsed, true)
assert.equal(loadEditorUiState().sidebarCollapsed, true)
assert.equal(loadEditorUiState().sidebarSections.export, true)
assert.equal(loadEditorUiState().sidebarSections.save, true)
assert.deepEqual(loadEditorUiState().collapsedOutlineIds, ["line_1"])
const preferences = loadEditorUiState()
assert.deepEqual(preferences.searchOptions, { fullMatch: true, caseSensitive: true })
assert.equal(preferences.showCharacterStatistics, true)
assert.equal(preferences.typewriterMode, true)
assert.deepEqual(preferences.searchScope, { speaker: false, content: true })
assert.deepEqual(preferences.plainTextOptions, { speakerMatch: "renpy", hashMatch: "none", skipEmptyLines: false, trimLines: false })
assert.equal(preferences.includePdfHeadings, false)
assert.equal(preferences.includePdfNotes, false)
assert.equal(preferences.statsExpanded, true)
assert.equal(preferences.plainTextSettingsExpanded, true)
assert(!storage.get(EDITOR_UI_STORAGE_KEY)!.includes("anchorLineId"), "Multi-row selection must never be stored")
assert.equal(resolveCachedFocus(defaultProject.lines, "line_6"), "line_6")
assert.equal(resolveCachedFocus(defaultProject.lines, "missing"), defaultProject.lines[0].id)
assert.equal(resolveCachedFocus([], "missing"), null)
storage.set(EDITOR_UI_STORAGE_KEY, '{"sidebarSections":{"save":"wrong","search":true},"collapsedOutlineIds":[null,3,"a","a"],"activeLineId":3}')
assert.equal(loadEditorUiState().sidebarSections.save, true)
assert.equal(loadEditorUiState().sidebarSections.search, true)
assert.equal(loadEditorUiState().activeLineId, null)
assert.deepEqual(loadEditorUiState().collapsedOutlineIds, ["a"])
storage.set(EDITOR_UI_STORAGE_KEY, JSON.stringify({
  showCharacterStatistics: "true", typewriterMode: 1,
  searchScope: { speaker: false, content: "wrong" },
  searchOptions: { fullMatch: "true", caseSensitive: false },
  plainTextOptions: { speakerMatch: "invalid", hashMatch: "none", trimLines: "false", skipEmptyLines: false },
  includePdfNotes: "false", statsExpanded: [], plainTextSettingsExpanded: true,
  text: "private pasted text", searchQuery: "private search", replaceValue: "private replacement"
}))
const sanitized = loadEditorUiState()
assert.deepEqual(sanitized.searchOptions, { fullMatch: false, caseSensitive: false })
assert.equal(sanitized.showCharacterStatistics, false)
assert.equal(sanitized.typewriterMode, false)
assert.deepEqual(sanitized.searchScope, { speaker: false, content: true })
assert.deepEqual(sanitized.plainTextOptions, { speakerMatch: "chinese-colon", hashMatch: "none", trimLines: true, skipEmptyLines: false })
assert.equal(sanitized.includePdfNotes, true)
assert.equal(sanitized.statsExpanded, false)
assert.equal(sanitized.plainTextSettingsExpanded, true)
assert(saveEditorUiState({ sidebarCollapsed: true }))
assert(!storage.get(EDITOR_UI_STORAGE_KEY)!.includes("private"), "Input text must not leak into UI preference storage")
storage.set(EDITOR_UI_STORAGE_KEY, "broken JSON")
assert.equal(loadEditorUiState().activeLineId, null)
globalThis.localStorage.setItem = () => { throw new Error("Storage unavailable") }
assert.equal(saveEditorUiState({ sidebarCollapsed: true }), false)
assert(buildPrintableHtml({ ...defaultProject, title: '项目 <A> & "B"' }).includes('<title>项目 &lt;A&gt; &amp; &quot;B&quot;-PDF阅读稿预览</title>'))
assert(buildPrintableHtml({ ...defaultProject, title: "  " }).includes('<title>未命名项目-PDF阅读稿预览</title>'))
console.log("UI cache merging, validation, single focus restoration and PDF preview titles passed.")
