import type { ScriptStructure } from "../utils/scriptStructure"
import { useLayoutEffect, useState, type ReactNode, type Ref } from "react"
import { InfoTooltip } from "./InfoTooltip"
import { SaveAttentionIndicator, type SaveAttention } from "./WriterAccessNotice"
import type { CharacterMap, CharacterProfile, VNProject } from "../types"
import { AboutPanel } from "./AboutPanel"
import { CharacterMapEditor } from "./CharacterMapEditor"
import { ExportPanel } from "./ExportPanel"
import { PlainTextInsertPanel, usePlainTextInsertDraft, type PlainTextInsertPayload } from "./PlainTextInsertPanel"
import { SavePanel } from "./SavePanel"
import { SearchReplacePanel } from "./SearchReplacePanel"
import { StatsPanel } from "./StatsPanel"
import { NumberSettingInput } from "./NumberSettingInput"
import { clampEditorFontSize, clampReadingWrapChars } from "../utils/projectMigration"
import type { SearchOptions, SearchScope } from "../utils/search"
import type { RangeStats, StatsSnapshot } from "../utils/stats"
import { loadEditorUiState, type SidebarSectionKey } from "../utils/editorUiStorage"
import { useEditorUiCache } from "../hooks/useEditorUiCache"
import type { ExportScope, ExportSource } from "../utils/exportRange"

type RightPanelProps = {
  permissionControls: ReactNode
  saveAttention: SaveAttention | null
  exportSelection: ExportSource["selection"]
  exportIndexById: ExportSource["indexById"]
  getExportSource: () => ExportSource
  structure: ScriptStructure
  readOnly?: boolean
  statistics: StatsSnapshot
  rangeStats: RangeStats | null
  isRangeDragging: boolean
  searchScope: SearchScope
  searchOptions: SearchOptions
  onSearchOptionsChange: (options: SearchOptions) => void
  onSearchScopeChange: (scope: SearchScope) => void
  isCollapsed: boolean
  searchFocusRequest: number
  onToggleCollapsed: () => void
  project: VNProject
  activeSpeakers: string[]
  characters: CharacterMap
  typewriterMode: boolean
  onTypewriterModeChange: (enabled: boolean) => void
  onReadingWrapCharsChange: (value: number) => void
  onEditorFontSizeChange: (value: number) => void
  onExportHeadingsChange: (enabled: boolean) => void
  onRenameCharacter: (currentName: string, nextName: string) => string | null
  onUpdateCharacter: (
    displayName: string,
    patch: Partial<CharacterProfile>,
    mode?: "live" | "commit"
  ) => void
  onReorderCharacters: (nextOrder: string[]) => void
  onBeginCharacterEdit: () => void
  onEndCharacterEdit: () => void
  saveStatusText: string
  operationStatusText: string
  canRetrySave: boolean
  onRetrySave: () => void
  onProjectTitleChange: (title: string) => void
  searchQuery: string
  replaceValue: string
  searchMatchCount: number
  currentSearchMatchIndex: number
  searchStatusText: string
  searchInputRef?: Ref<HTMLInputElement>
  onExportProjectFile: () => void
  onImportProjectFile: (file: File) => void | Promise<void>
  onInsertPlainText: (payload: PlainTextInsertPayload) => boolean
  onCreateBlankProject: () => void
  onResetToDefaultProject: () => void
  onSearchQueryChange: (value: string) => void
  onReplaceValueChange: (value: string) => void
  onPreviousMatch: () => void
  onNextMatch: () => void
  onReplaceCurrent: () => void
  onReplaceAll: () => void
  onSearchFocusChange: (focused: boolean) => void
}

type SectionKey = SidebarSectionKey

type SectionProps = {
  attention?: SaveAttention | null
  title: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}

const LABELS = {
  save: "保存",
  characters: "角色映射",
  settings: "写作设置",
  plainTextInsert: "从纯文本插入",
  search: "查找替换",
  export: "导出",
  about: "关于",
  typewriterMode: "打字机模式",
  readingWrap: "每行字数",
  editorFontSize: "文字大小"
}

function Section({ title, open, onToggle, children, attention }: SectionProps) {
  return (
    <section className="panel-section">
      <div className={`panel-section-heading ${attention ? "has-attention" : ""}`}>
      <button type="button" className="panel-section-header" aria-expanded={open} onClick={onToggle}>
        <span className="panel-section-caret" aria-hidden="true" />
        <span>{title}</span>
      </button>
      <SaveAttentionIndicator attention={attention ?? null} />
      </div>

      {open ? <div className="panel-section-body">{children}</div> : null}
    </section>
  )
}

export function RightPanel({
  permissionControls,
  saveAttention,
  exportSelection,
  exportIndexById,
  getExportSource,
  structure,
  readOnly = false,
  statistics,
  rangeStats,
  isRangeDragging,
  searchScope,
  searchOptions,
  onSearchOptionsChange,
  onSearchScopeChange,
  isCollapsed,
  searchFocusRequest,
  onToggleCollapsed,
  project,
  activeSpeakers,
  characters,
  typewriterMode,
  onTypewriterModeChange,
  onReadingWrapCharsChange,
  onEditorFontSizeChange,
  onExportHeadingsChange,
  onRenameCharacter,
  onUpdateCharacter,
  onReorderCharacters,
  onBeginCharacterEdit,
  onEndCharacterEdit,
  saveStatusText,
  operationStatusText,
  canRetrySave,
  onRetrySave,
  onProjectTitleChange,
  searchQuery,
  replaceValue,
  searchMatchCount,
  currentSearchMatchIndex,
  searchStatusText,
  searchInputRef,
  onExportProjectFile,
  onImportProjectFile,
  onInsertPlainText,
  onCreateBlankProject,
  onResetToDefaultProject,
  onSearchQueryChange,
  onReplaceValueChange,
  onPreviousMatch,
  onNextMatch,
  onReplaceCurrent,
  onReplaceAll,
  onSearchFocusChange
}: RightPanelProps) {
  const [showCharacterStatistics, setShowCharacterStatistics] = useState(() => loadEditorUiState().showCharacterStatistics)
  const plainTextDraft = usePlainTextInsertDraft()
  const [exportScope, setExportScope] = useState<ExportScope>("all")
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>(() => loadEditorUiState().sidebarSections)
  useEditorUiCache({ sidebarSections: openSections, showCharacterStatistics })

  useLayoutEffect(() => {
    if (searchFocusRequest > 0) setOpenSections((sections) => ({ ...sections, search: true }))
  }, [searchFocusRequest])

  const toggleSection = (section: SectionKey) => {
    setOpenSections((current) => ({
      ...current,
      [section]: !current[section]
    }))
  }

  return (
    <aside className={`panel panel-sidebar right-panel ${isCollapsed ? "is-collapsed" : ""}`}>
      <div className="panel-header panel-collapse-header">
        <InfoTooltip label={isCollapsed ? "展开右侧面板" : "收起右侧面板"} text={isCollapsed ? saveAttention?.text : undefined}
          buttonProps={{ className: "panel-collapse-toggle", "aria-expanded": !isCollapsed, "aria-controls": "sidebar-content", onClick: onToggleCollapsed }}>
          <span className="collapse-arrow-side" aria-hidden="true">{isCollapsed ? "‹" : "›"}</span><span className="collapse-arrow-top" aria-hidden="true">{isCollapsed ? "▾" : "▴"}</span><span className="panel-restore-label">工具</span>
          {isCollapsed && saveAttention && <span className={`save-attention-symbol is-${saveAttention.severity}`} role="status" aria-label={saveAttention.text}>!</span>}
        </InfoTooltip>
        <h2>工具</h2>
      </div>
      <div id="sidebar-content" className="sidebar-contents" hidden={isCollapsed}>
      <Section title={LABELS.save} open={openSections.save} onToggle={() => toggleSection("save")} attention={saveAttention}>
        <SavePanel readOnly={readOnly}
          permissionControls={permissionControls}
          projectTitle={project.title}
          statusText={saveStatusText}
          operationStatusText={operationStatusText}
          canRetrySave={canRetrySave}
          onRetrySave={onRetrySave}
          onProjectTitleChange={onProjectTitleChange}
          onExportProjectFile={onExportProjectFile}
          onImportProjectFile={onImportProjectFile}
          onCreateBlankProject={onCreateBlankProject}
          onResetToDefaultProject={onResetToDefaultProject}
        />
      </Section>

      <Section
        title={LABELS.characters}
        open={openSections.characters}
        onToggle={() => toggleSection("characters")}
      >
        <fieldset disabled={readOnly} className="readonly-controls" onDragStartCapture={event => { if (readOnly) event.preventDefault() }}>
        <CharacterMapEditor
          showStatistics={showCharacterStatistics}
          onShowStatisticsChange={setShowCharacterStatistics}
          statistics={statistics.characters}
          activeSpeakers={activeSpeakers}
          characters={characters}
          onRenameCharacter={onRenameCharacter}
          onUpdateCharacter={onUpdateCharacter}
          onReorderCharacters={onReorderCharacters}
          onBeginEdit={onBeginCharacterEdit}
          onEndEdit={onEndCharacterEdit}
        />
        </fieldset>
      </Section>

      <Section
        title={LABELS.settings}
        open={openSections.settings}
        onToggle={() => toggleSection("settings")}
      >
        <label className="panel-field">
          <span className="panel-field-label">{LABELS.typewriterMode}</span>
          <input
            type="checkbox"
            checked={typewriterMode}
            onChange={(event) => onTypewriterModeChange(event.target.checked)}
          />
        </label>

        <fieldset disabled={readOnly} className="readonly-controls">
        <NumberSettingInput label={LABELS.readingWrap} value={project.settings.readingWrapChars ?? 32}
          min={16} max={60} normalize={clampReadingWrapChars} onValueChange={onReadingWrapCharsChange} />
        <NumberSettingInput label={LABELS.editorFontSize} value={project.settings.editorFontSize ?? 16}
          min={11} max={22} normalize={clampEditorFontSize} onValueChange={onEditorFontSizeChange} />
        </fieldset>

        <StatsPanel stats={statistics.total} rangeStats={rangeStats} isRangeDragging={isRangeDragging} />
      </Section>

      <Section
        title={LABELS.plainTextInsert}
        open={openSections.plainTextInsert}
        onToggle={() => toggleSection("plainTextInsert")}
      >
        <fieldset disabled={readOnly} className="readonly-controls"><PlainTextInsertPanel onInsert={onInsertPlainText} draft={plainTextDraft} /></fieldset>
      </Section>

      <Section
        title={LABELS.search}
        open={openSections.search}
        onToggle={() => toggleSection("search")}
      >
        <SearchReplacePanel readOnly={readOnly}
          searchScope={searchScope}
          searchOptions={searchOptions}
          onSearchOptionsChange={onSearchOptionsChange}
          onSearchScopeChange={onSearchScopeChange}
          searchQuery={searchQuery}
          replaceValue={replaceValue}
          matchCount={searchMatchCount}
          currentMatchIndex={currentSearchMatchIndex}
          statusText={searchStatusText}
          searchInputRef={searchInputRef}
          onSearchQueryChange={onSearchQueryChange}
          onReplaceValueChange={onReplaceValueChange}
          onPreviousMatch={onPreviousMatch}
          onNextMatch={onNextMatch}
          onReplaceCurrent={onReplaceCurrent}
          onReplaceAll={onReplaceAll}
          onFocusChange={onSearchFocusChange}
        />
      </Section>

      <Section
        title={LABELS.export}
        open={openSections.export}
        onToggle={() => toggleSection("export")}
      >
        <ExportPanel structure={structure} readOnly={readOnly} project={project} onExportHeadingsChange={onExportHeadingsChange}
          selection={exportSelection} indexById={exportIndexById} getExportSource={getExportSource}
          scope={exportScope} onScopeChange={setExportScope} />
      </Section>

      <Section
        title={LABELS.about}
        open={openSections.about}
        onToggle={() => toggleSection("about")}
      >
        <AboutPanel />
      </Section>
      </div>
    </aside>
  )
}
