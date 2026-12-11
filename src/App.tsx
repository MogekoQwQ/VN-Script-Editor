import { useEffect, useMemo, useRef, useState } from "react"
import { APP_NAME, APP_VERSION } from "./constants/app"
import { Editor, type FocusField, type FocusRequest, type ScrollRequest } from "./components/Editor"
import { Outline } from "./components/Outline"
import { RecoveryPanel } from "./components/RecoveryPanel"
import { WriterAccessNotice, WriterStatusNotice } from "./components/WriterAccessNotice"
import { createSingleWriter, bindSingleWriterLifecycle, type WriterState } from "./utils/singleWriter"
import { AutosaveFailureNotice } from "./components/AutosaveFailureNotice"
import { createAutosave, autosaveStatusText, bindAutosaveLifecycle, type AutosaveStatus } from "./utils/autosave"
import { createProjectSaveSnapshot, stampProjectMeta } from "./utils/projectSaveSnapshot"
import { downloadRecoveryBackup } from "./utils/recoveryBackup"
import { RightPanel } from "./components/RightPanel"
import type { PlainTextInsertPayload } from "./components/PlainTextInsertPanel"
import { synchronizeProjectCharacters, renameProjectCharacter } from "./utils/characterSync"
import { commitLineSpeaker } from "./utils/speakerCommit"
import { defaultProject } from "./data/defaultProject"
import type { CharacterProfile, ScriptLine, VNProject } from "./types"
import { captureHistoryFrame, hasHistoryChanges, restoreHistoryFrame, type HistoryFrame, getProjectHistoryAction, pushHistorySnapshot, resolveHistoryFocus } from "./utils/history"
import { createLineId } from "./utils/ids"
import { createAsyncProjectScope } from "./utils/asyncProjectScope"
import {
  pasteClipboardLines,
  getLineRange,
  type LineRangeSelection
} from "./utils/lineOperations"
import {
  readExternalPlainText,
  serializeLinesForPlainText,
  writeLinesToSystemClipboard
} from "./utils/clipboard"
import {
  clampEditorFontSize,
  clampReadingWrapChars,
  migrateProject
} from "./utils/projectMigration"
import {
  createProjectStorage,
  readLocalProject,
  type LocalProjectLoadResult
} from "./utils/projectStorage"
import { getProjectValidationError } from "./utils/projectValidation"
import { buildTimestampedFilename } from "./utils/filenames"
import { findMatches, replaceAllOccurrences, type SearchOptions, type SearchMatch, type SearchScope } from "./utils/search"
import {
  lookupCharacter,
  resolveCharacterDisplayOrder
} from "./utils/characters"
import { DocumentIndex } from "./utils/documentIndex"
import type { ExportSource } from "./utils/exportRange"
import { getStatisticsRange, ProjectStatsIndex } from "./utils/stats"
import { loadEditorUiState, resolveCachedFocus, saveEditorUiState } from "./utils/editorUiStorage"
import { useEditorUiCache } from "./hooks/useEditorUiCache"

type FocusTarget = FocusRequest | null
type ScrollTarget = ScrollRequest | null
type LineClipboard = {
  lines: ScriptLine[]
  plainText: string
}

type InitialProjectState = {
  project: VNProject
  restoredFromLocal: boolean
  localResult: LocalProjectLoadResult
}

function createEmptyLine(): ScriptLine {
  return {
    id: createLineId(),
    speaker: "",
    content: ""
  }
}

function createBlankProject(): VNProject {
  const timestamp = new Date().toISOString()

  return {
    version: 1,
    title: "未命名项目",
    characters: {},
    lines: [createEmptyLine()],
    settings: {
      exportHeadings: true,
      indent: "",
      readingWrapChars: 32,
      editorFontSize: 16,
      characterOrder: []
    },
    meta: {
      appName: APP_NAME,
      appVersion: APP_VERSION,
      createdAt: timestamp,
      updatedAt: timestamp
    }
  }
}

function ensureProjectHasLine(project: VNProject): VNProject {
  if (project.lines.length > 0) {
    return project
  }

  return {
    ...project,
    lines: [createEmptyLine()]
  }
}

function normalizeProjectData(raw: unknown): VNProject | null {
  try {
    return ensureProjectHasLine(migrateProject(raw))
  } catch {
    return null
  }
}

function loadInitialProjectState(): InitialProjectState {
  const localResult = readLocalProject(normalizeProjectData)
  return {
    project: localResult.kind === "valid"
      ? localResult.project
      : ensureProjectHasLine(migrateProject(defaultProject)),
    restoredFromLocal: localResult.kind === "valid",
    localResult
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
}

function downloadBlob(content: BlobPart, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function replaceCurrentMatchValue(value: string, match: SearchMatch, replacement: string) {
  return `${value.slice(0, match.start)}${replacement}${value.slice(match.end)}`
}

export default function App() {
  const [initialProjectState] = useState(loadInitialProjectState)
  const writerCallbacks = useRef({ acquired: () => {}, state: (_state: WriterState) => {}, beforePause: (): boolean => true, checkExternal: () => {} })
  const [writer] = useState(() => createSingleWriter({
    onAcquired: () => writerCallbacks.current.acquired(),
    onState: state => writerCallbacks.current.state(state)
  }))
  const [writerState, setWriterState] = useState<WriterState>(writer.state)
  const [externalChanged, setExternalChanged] = useState(false)
  const [storage] = useState(() => createProjectStorage(initialProjectState.localResult, undefined, {
    canWrite: () => writer.canWrite,
    onConflict: () => { setExternalChanged(true); writer.conflict() }
  }))
  const [asyncScope] = useState(createAsyncProjectScope)
  const renderSession = asyncScope.session
  const isCurrentSession = () => asyncScope.isSession(renderSession)
  const canEdit = () => isCurrentSession() && storage.writable
  const [recovery, setRecovery] = useState(() => {
    const result = initialProjectState.localResult
    return result.kind === "invalid" || result.kind === "unavailable" ? result : null
  })
  const [initialUiState] = useState(loadEditorUiState)
  const [project, setProject] = useState<VNProject>(initialProjectState.project)
  const [undoStack, setUndoStack] = useState<HistoryFrame[]>([])
  const [redoStack, setRedoStack] = useState<HistoryFrame[]>([])
  const initialLineId = resolveCachedFocus(initialProjectState.project.lines, initialUiState.activeLineId)
  const [activeLineId, setActiveLineIdState] = useState<string | null>(initialLineId)
  const [lastFocusedLineId, setLastFocusedLineIdState] = useState<string | null>(initialLineId)
  const [typewriterMode, setTypewriterMode] = useState(initialUiState.typewriterMode)
  const [isOutlineCollapsed, setIsOutlineCollapsed] = useState(initialUiState.outlineCollapsed)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(initialUiState.sidebarCollapsed)
  const [searchFocusRequest, setSearchFocusRequest] = useState(0)
  const [saveFocusRequest, setSaveFocusRequest] = useState(0)
  const [focusRequest, setFocusRequest] = useState<FocusTarget>(null)
  const [scrollRequest, setScrollRequest] = useState<ScrollTarget>(() => initialLineId && initialLineId !== initialProjectState.project.lines[0]?.id ? { lineId: initialLineId, requestKey: createLineId() } : null)
  const [lineRangeSelection, setLineRangeSelectionState] = useState<LineRangeSelection | null>(
    initialLineId ? { anchorLineId: initialLineId, focusLineId: initialLineId } : null
  )
  const [lineClipboard, setLineClipboardState] = useState<LineClipboard>({ lines: [], plainText: "" })
  const [hasExplicitLineSelection, setHasExplicitLineSelection] = useState(false)
  const explicitLineSelectionRef = useRef(false)
  const [isTextEditing, setIsTextEditing] = useState(false)
  const [isRangeDragging, setIsRangeDragging] = useState(false)
  const [operationStatusText, setOperationStatusText] = useState("")
  const [saveState, setSaveState] = useState<AutosaveStatus>(() => ({
    phase: "blocked",
    hasFailure: false
  }))
  const [autosave] = useState(() => createAutosave({
    initial: initialProjectState.project,
    persisted: initialProjectState.restoredFromLocal,
    canWrite: () => storage.writable,
    write: (latestProject: VNProject) => storage.save(createProjectSaveSnapshot(latestProject)),
    onStatus: setSaveState
  }))
  const [searchQuery, setSearchQuery] = useState("")
  const [searchOptions, setSearchOptions] = useState<SearchOptions>(initialUiState.searchOptions)
  const [searchScope, setSearchScope] = useState<SearchScope>(initialUiState.searchScope)
  useEditorUiCache({ outlineCollapsed: isOutlineCollapsed, sidebarCollapsed: isSidebarCollapsed, activeLineId, typewriterMode, searchScope, searchOptions })
  const [replaceValue, setReplaceValue] = useState("")
  const [currentSearchMatchIndex, setCurrentSearchMatchIndex] = useState(-1)
  const [searchStatusText, setSearchStatusText] = useState("")
  const [isSearchFocused, setIsSearchFocused] = useState(false)

  const projectRef = useRef(project)
  const undoStackRef = useRef(undoStack)
  const redoStackRef = useRef(redoStack)
  const lineRangeSelectionRef = useRef(lineRangeSelection)
  const activeLineIdRef = useRef(activeLineId)
  const lastFocusedLineIdRef = useRef(lastFocusedLineId)
  const lineClipboardRef = useRef(lineClipboard)
  const setActiveLineId = (value: string | null) => {
    if (activeLineIdRef.current !== value) asyncScope.changeTarget()
    activeLineIdRef.current = value
    setActiveLineIdState(value)
  }
  const setLastFocusedLineId = (value: string | null) => {
    lastFocusedLineIdRef.current = value
    setLastFocusedLineIdState(value)
  }
  const setLineRangeSelection = (value: LineRangeSelection | null, explicit = false) => {
    explicitLineSelectionRef.current = explicit && value !== null
    setHasExplicitLineSelection(explicitLineSelectionRef.current)
    const previous = lineRangeSelectionRef.current
    if (previous?.anchorLineId !== value?.anchorLineId || previous?.focusLineId !== value?.focusLineId) asyncScope.changeTarget()
    lineRangeSelectionRef.current = value
    setLineRangeSelectionState(value)
  }
  const setLineClipboard = (value: LineClipboard) => {
    lineClipboardRef.current = value
    setLineClipboardState(value)
  }
  const pendingEditSnapshotRef = useRef<HistoryFrame | null>(null)
  // Focus belongs to history UI state, never to the saved project file.
  const previousFocusProjectRef = useRef(project)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const activeSpeakers = useMemo(() => Object.keys(project.characters), [project.characters])
  const [documentIndex] = useState(() => new DocumentIndex())
  const documentView = useMemo(() => documentIndex.update(project.lines), [documentIndex, project.lines])
  const scriptStructure = documentView.structure
  const [statisticsIndex] = useState(() => new ProjectStatsIndex())
  const statistics = useMemo(() => statisticsIndex.update(project.lines), [statisticsIndex, project.lines])
  const rangeStats = useMemo(() => {
    if (isRangeDragging) return null
    const range = getStatisticsRange(project.lines, lineRangeSelection, documentView.order.indexById)
    return range ? { label: range.label, stats: statisticsIndex.range(range.start, range.end) } : null
  }, [statistics, documentView.order, lineRangeSelection, isRangeDragging, statisticsIndex])
  const orderedActiveSpeakers = useMemo(
    () => resolveCharacterDisplayOrder(activeSpeakers, project.settings.characterOrder),
    [activeSpeakers, project.settings.characterOrder]
  )
  const searchMatches = useMemo(() => {
    if (searchQuery === "") {
      return []
    }

    return findMatches(project.lines, searchQuery, searchScope, searchOptions)
  }, [project.lines, searchQuery, searchScope, searchOptions])
  const shouldShowSearchHighlight = isSearchFocused && searchQuery !== ""
  const currentSearchMatch =
    currentSearchMatchIndex >= 0 && currentSearchMatchIndex < searchMatches.length
      ? searchMatches[currentSearchMatchIndex]
      : null

  useEffect(() => {
    projectRef.current = project
  }, [project])

  useEffect(() => {
    undoStackRef.current = undoStack
  }, [undoStack])

  useEffect(() => {
    redoStackRef.current = redoStack
  }, [redoStack])

  useEffect(() => {
    if (!isCurrentSession()) return
    const lineIds = documentView.order.indexById
    const fallbackLineId =
      (activeLineId && lineIds.has(activeLineId) ? activeLineId : null) ??
      (lastFocusedLineId && lineIds.has(lastFocusedLineId) ? lastFocusedLineId : null) ??
      resolveHistoryFocus(project, previousFocusProjectRef.current, activeLineId ?? lastFocusedLineId)?.focusLineId ??
      null
    previousFocusProjectRef.current = project

    if (
      fallbackLineId &&
      (!lineRangeSelection ||
        !lineIds.has(lineRangeSelection.anchorLineId) ||
        !lineIds.has(lineRangeSelection.focusLineId))
    ) {
      setLineRangeSelection({ anchorLineId: fallbackLineId, focusLineId: fallbackLineId })
    }

    if (fallbackLineId && activeLineId !== fallbackLineId) {
      setActiveLineId(fallbackLineId)
    }

    if (fallbackLineId && lastFocusedLineId !== fallbackLineId) {
      setLastFocusedLineId(fallbackLineId)
    }

  }, [project.lines, activeLineId, lastFocusedLineId, lineRangeSelection])

  useEffect(() => {
    if (searchQuery === "" || searchMatches.length === 0) {
      setCurrentSearchMatchIndex(-1)
      return
    }

    setCurrentSearchMatchIndex((previousIndex) => {
      if (previousIndex < 0) {
        return 0
      }

      return Math.min(previousIndex, searchMatches.length - 1)
    })
  }, [searchMatches.length, searchQuery])

  useEffect(() => bindAutosaveLifecycle(autosave), [autosave])
  useEffect(() => bindSingleWriterLifecycle(writer, {
    beforePause: () => writerCallbacks.current.beforePause(),
    checkExternal: () => writerCallbacks.current.checkExternal()
  }), [writer])

  const setProjectDirect = (nextProject: VNProject) => {
    if (!canEdit()) return
    projectRef.current = nextProject
    autosave.update(nextProject)
    setProject(nextProject)
  }

  const setUndoHistory = (nextUndoStack: HistoryFrame[]) => {
    undoStackRef.current = nextUndoStack
    setUndoStack(nextUndoStack)
  }

  const setRedoHistory = (nextRedoStack: HistoryFrame[]) => {
    redoStackRef.current = nextRedoStack
    setRedoStack(nextRedoStack)
  }

  const beginProjectEdit = () => {
    if (!canEdit()) return
    asyncScope.changeTarget()
    if (!pendingEditSnapshotRef.current) {
      pendingEditSnapshotRef.current = createHistorySnapshot()
    }
  }

  const finalizePendingEdit = () => {
    if (!isCurrentSession()) return
    if (!canEdit()) { pendingEditSnapshotRef.current = null; return }
    const beforeEditSnapshot = pendingEditSnapshotRef.current

    if (!beforeEditSnapshot) {
      return
    }

    pendingEditSnapshotRef.current = null
    const completed = synchronizeProjectCharacters(projectRef.current)
    if (completed !== projectRef.current) setProjectDirect(completed)

    if (!hasHistoryChanges(beforeEditSnapshot, projectRef.current)) {
      return
    }

    setUndoHistory(pushHistorySnapshot(undoStackRef.current, beforeEditSnapshot))
    setRedoHistory([])
  }

  const commitProject = (nextProject: VNProject, previousSnapshot?: HistoryFrame) => {
    if (!canEdit()) return
    const beforeChange = previousSnapshot ?? createHistorySnapshot()
    nextProject = synchronizeProjectCharacters(nextProject)

    if (hasHistoryChanges(beforeChange, nextProject)) {
      setUndoHistory(pushHistorySnapshot(undoStackRef.current, beforeChange))
      setRedoHistory([])
    }
    if (nextProject !== projectRef.current) setProjectDirect(nextProject)
  }

  const updateProjectLive = (updater: (currentProject: VNProject) => VNProject) => {
    if (!canEdit()) return
    const nextProject = updater(projectRef.current)

    if (nextProject !== projectRef.current) {
      setProjectDirect(nextProject)
    }
  }

  const commitProjectUpdate = (updater: (currentProject: VNProject) => VNProject) => {
    if (!canEdit()) return
    finalizePendingEdit()
    const beforeChange = createHistorySnapshot()
    const nextProject = updater(projectRef.current)
    commitProject(nextProject, beforeChange)
  }

  const requestFocus = (lineId: string, field: FocusField) => {
    if (!isCurrentSession()) return
    asyncScope.changeTarget()
    setActiveLineId(lineId)
    setLastFocusedLineId(lineId)
    setLineRangeSelection({ anchorLineId: lineId, focusLineId: lineId })
    setIsTextEditing(true)
    setFocusRequest({
      lineId,
      field,
      requestKey: createLineId()
    })
  }

  const requestScroll = (lineId: string, reveal = true) => {
    if (!isCurrentSession()) return
    setScrollRequest({
      lineId,
      reveal,
      requestKey: createLineId()
    })
  }

  const setScriptFocus = (lineId: string) => {
    if (!isCurrentSession()) return
    setActiveLineId(lineId)
    setLastFocusedLineId(lineId)
    setLineRangeSelection({ anchorLineId: lineId, focusLineId: lineId })
    setIsTextEditing(false)
  }

  const [editorSession, setEditorSession] = useState(0)
  const replaceProjectState = (nextProject: VNProject, operationMessage: string) => {
    if (!isCurrentSession() || !writer.canWrite || storage.conflicted) return
    const wasBlocked = storage.blocked
    if (wasBlocked && !storage.replaceAfterConfirmation(createProjectSaveSnapshot(nextProject))) {
      setOperationStatusText("替换失败：无法读取或写入本地存储，原数据保护仍然有效。")
      return
    }
    setRecovery(null)
    installProjectState(nextProject, wasBlocked)
    setOperationStatusText(wasBlocked ? "已替换本地项目" : operationMessage)
  }

  const installProjectState = (nextProject: VNProject, persisted: boolean) => {
    setSaveFocusRequest(0)
    asyncScope.reset()
    autosave.replace(nextProject, persisted)
    saveEditorUiState({ collapsedOutlineIds: [], activeLineId: nextProject.lines[0]?.id ?? null })
    setEditorSession(session => session + 1)
    pendingEditSnapshotRef.current = null
    projectRef.current = nextProject
    setProject(nextProject)
    setUndoHistory([])
    setRedoHistory([])
    setLineClipboard({ lines: [], plainText: "" })
    const firstLineId = nextProject.lines[0]?.id ?? null
    activeLineIdRef.current = firstLineId
    lastFocusedLineIdRef.current = firstLineId
    lineRangeSelectionRef.current = firstLineId ? { anchorLineId: firstLineId, focusLineId: firstLineId } : null
    setActiveLineId(firstLineId)
    setLastFocusedLineId(firstLineId)
    setLineRangeSelection(lineRangeSelectionRef.current)
    setFocusRequest(null)
    setScrollRequest(null)
    setIsTextEditing(false)
    setIsRangeDragging(false)
    setSearchStatusText("")
  }

  writerCallbacks.current = {
    acquired: () => {
      const result = readLocalProject(normalizeProjectData)
      storage.reset(result)
      setRecovery(result.kind === "invalid" || result.kind === "unavailable" ? result : null)
      installProjectState(result.kind === "valid" ? result.project : ensureProjectHasLine(migrateProject(defaultProject)), result.kind === "valid")
      setExternalChanged(false)
      setOperationStatusText("")
    },
    state: state => {
      setWriterState(state)
      if (state === "writer") autosave.start()
      else {
        autosave.stop()
        pendingEditSnapshotRef.current = null
        setIsTextEditing(false)
        setFocusRequest(null)
      }
    },
    beforePause: () => storage.blocked || autosave.flush(),
    checkExternal: () => {
      if (storage.checkExternal() === "changed") setExternalChanged(true)
    }
  }

  const focusSearchMatch = (match: SearchMatch | null) => {
    if (!match) {
      return
    }

    setScriptFocus(match.lineId)
    requestScroll(match.lineId)
  }

  const syncSearchAfterProjectChange = (statusText: string) => {
    const nextMatches = findMatches(projectRef.current.lines, searchQuery, searchScope, searchOptions)

    if (nextMatches.length === 0) {
      setCurrentSearchMatchIndex(-1)
    } else {
      const nextIndex = Math.min(
        currentSearchMatchIndex >= 0 ? currentSearchMatchIndex : 0,
        nextMatches.length - 1
      )
      setCurrentSearchMatchIndex(nextIndex)
      focusSearchMatch(nextMatches[nextIndex])
    }

    setSearchStatusText(statusText)
  }

  const handleActiveLineChange = (lineId: string) => {
    if (!isCurrentSession()) return
    setActiveLineId(lineId)
    setLastFocusedLineId(lineId)
  }

  const handleTextEditFocus = (lineId: string) => {
    if (!isCurrentSession()) return
    setActiveLineId(lineId)
    setLastFocusedLineId(lineId)
    setLineRangeSelection({ anchorLineId: lineId, focusLineId: lineId })
    setIsTextEditing(true)
  }

  const handleBlankLineClick = (lineId: string) => {
    setScriptFocus(lineId)
  }

  const handleBeginRangeSelection = (lineId: string, extend: boolean) => {
    if (!isCurrentSession()) return
    const anchorLineId = extend && lineRangeSelectionRef.current
      ? lineRangeSelectionRef.current.anchorLineId
      : lineId
    setLineRangeSelection({ anchorLineId, focusLineId: lineId }, true)
    handleActiveLineChange(lineId)
    setIsTextEditing(false)
  }

  const handleExtendRangeSelection = (lineId: string) => {
    if (!isCurrentSession()) return
    const currentSelection = lineRangeSelectionRef.current
    if (!currentSelection) return
    setLineRangeSelection({ ...currentSelection, focusLineId: lineId }, true)
    handleActiveLineChange(lineId)
    setIsTextEditing(false)
  }

  const handleSpeakerChange = (lineId: string, speaker: string) => {
    updateProjectLive((currentProject) => ({
      ...currentProject,
      lines: currentProject.lines.map((line) =>
        line.id === lineId ? { ...line, speaker } : line
      )
    }))
  }

  const handleProjectTitleChange = (title: string) => {
    updateProjectLive((currentProject) => ({ ...currentProject, title }))
  }

  const handleSpeakerCommit = (lineId: string) => {
    updateProjectLive((currentProject) => commitLineSpeaker(currentProject, lineId))
  }

  const handleContentChange = (lineId: string, content: string) => {
    updateProjectLive((currentProject) => ({
      ...currentProject,
      lines: currentProject.lines.map((line) =>
        line.id === lineId ? { ...line, content } : line
      )
    }))
  }

  const handleInsertLineBelow = (
    lineId: string,
    focusField: FocusField,
    source: ScriptLine | null = null
  ) => {
    commitProjectUpdate((currentProject) => {
      const lineIndex = currentProject.lines.findIndex((line) => line.id === lineId)

      if (lineIndex === -1) {
        return currentProject
      }

      const newLine: ScriptLine = source
        ? {
            id: createLineId(),
            speaker: source.speaker,
            content: source.content
          }
        : createEmptyLine()

      const nextLines = [...currentProject.lines]
      nextLines.splice(lineIndex + 1, 0, newLine)

      requestFocus(newLine.id, focusField)
      return {
        ...currentProject,
        lines: nextLines
      }
    })
  }

  const removeLineIds = (lineIdsToRemove: string[]) => {
    commitProjectUpdate((currentProject) => {
      const lineIdSet = new Set(lineIdsToRemove)
      const firstRemovedIndex = currentProject.lines.findIndex((line) => lineIdSet.has(line.id))
      const remainingLines = currentProject.lines.filter((line) => !lineIdSet.has(line.id))

      if (remainingLines.length === 0) {
        const emptyLine = createEmptyLine()
        setScriptFocus(emptyLine.id)

        return {
          ...currentProject,
          lines: [emptyLine]
        }
      }

      const targetIndex =
        firstRemovedIndex < 0
          ? 0
          : Math.min(firstRemovedIndex, remainingLines.length - 1)
      const fallbackLine = remainingLines[targetIndex]

      if (fallbackLine) {
        setScriptFocus(fallbackLine.id)
      }

      return {
        ...currentProject,
        lines: remainingLines
      }
    })
  }

  const rangeVisibilityGuard = useRef<(() => boolean) | null>(null)
  const getRangeLines = () => getLineRange(projectRef.current.lines, lineRangeSelectionRef.current)

  const handleCopyRange = () => {
    if (!isCurrentSession()) return
    if (rangeVisibilityGuard.current?.() === false) return
    const copiedLines = getRangeLines().map((line) => ({ ...line }))
    if (copiedLines.length === 0) return
    setLineClipboard({
      lines: copiedLines,
      plainText: serializeLinesForPlainText(copiedLines)
    })
    void writeLinesToSystemClipboard(copiedLines)
  }

  const removeCurrentRange = () => {
    if (!canEdit()) return
    if (rangeVisibilityGuard.current?.() === false) return
    const selectedLines = getRangeLines()
    if (selectedLines.length === 0) return
    removeLineIds(selectedLines.map((line) => line.id))
  }

  const handleCutRange = () => {
    if (!canEdit()) return
    if (rangeVisibilityGuard.current?.() === false) return
    handleCopyRange()
    removeCurrentRange()
  }

  const pasteAtScriptLevel = async () => {
    if (!canEdit()) return
    if (rangeVisibilityGuard.current?.() === false) return
    const selectedLines = getRangeLines()
    const anchorLineId = selectedLines[selectedLines.length - 1]?.id ?? activeLineIdRef.current ?? lastFocusedLineIdRef.current
    if (!anchorLineId || !projectRef.current.lines.some(line => line.id === anchorLineId)) {
      setOperationStatusText("粘贴已取消：无法确定插入位置。")
      return
    }
    const request = asyncScope.begin("paste")
    const permissionToken = writer.epoch
    const internalClipboard = lineClipboardRef.current
    const systemText = await readExternalPlainText()
    if (!writer.isCurrent(permissionToken) || !canEdit() || !asyncScope.isCurrent(request)) return
    if (!asyncScope.isTargetCurrent(request) || !projectRef.current.lines.some(line => line.id === anchorLineId)) {
      asyncScope.finish(request)
      setOperationStatusText("粘贴已取消：操作位置已改变或目标行已删除，请重新粘贴。")
      return
    }
    asyncScope.finish(request)
    const normalizedSystemText = systemText?.replace(/\r\n/g, "\n") ?? null
    const useInternalClipboard =
      internalClipboard.lines.length > 0 &&
      (normalizedSystemText === null || normalizedSystemText === internalClipboard.plainText)
    const clipboardLines = useInternalClipboard
      ? internalClipboard.lines.map((line) => ({ ...line }))
      : normalizedSystemText !== null && normalizedSystemText !== ""
        ? [{ id: createLineId(), speaker: "", content: normalizedSystemText }]
        : []
    if (clipboardLines.length === 0) return

    commitProjectUpdate((currentProject) => {
      const result = pasteClipboardLines(currentProject.lines, clipboardLines, anchorLineId)
      if (result.insertedLineIds.length === 0) return currentProject
      const firstLineId = result.insertedLineIds[0]
      setScriptFocus(firstLineId)
      requestScroll(firstLineId)
      return { ...currentProject, lines: result.lines }
    })
  }

  const handleDeleteRange = () => removeCurrentRange()

  const handleSelectOutlineLine = (lineId: string) => {
    setScriptFocus(lineId)
    requestScroll(lineId)
  }

  const handleRenameCharacter = (currentName: string, nextName: string): string | null => {
    if (!canEdit()) return "当前项目不可编辑。"
    let error: string | null = null
    commitProjectUpdate(current => {
      const result = renameProjectCharacter(current, currentName, nextName)
      error = result.error
      return result.project
    })
    return error
  }

  const handleUpdateCharacter = (
    displayName: string,
    patch: Partial<CharacterProfile>,
    _mode: "live" | "commit" = "live"
  ) => {
    const applyCharacterPatch = (currentProject: VNProject) => {
      const currentProfile = lookupCharacter(currentProject.characters, displayName)
      if (!currentProfile) return currentProject

      return {
        ...currentProject,
        characters: {
          ...currentProject.characters,
          [displayName]: {
            ...currentProfile,
            ...patch
          }
        }
      }
    }

    updateProjectLive(applyCharacterPatch)
  }

  const handleReorderCharacters = (nextOrder: string[]) => {
    updateProjectLive((currentProject) => ({
      ...currentProject,
      settings: {
        ...currentProject.settings,
        characterOrder: [...nextOrder]
      }
    }))
  }

  const handleReadingWrapCharsChange = (value: number) => {
    updateProjectLive((currentProject) => ({
      ...currentProject,
      settings: {
        ...currentProject.settings,
        readingWrapChars: clampReadingWrapChars(value)
      }
    }))
  }

  const handleEditorFontSizeChange = (value: number) => {
    updateProjectLive((currentProject) => ({
      ...currentProject,
      settings: {
        ...currentProject.settings,
        editorFontSize: clampEditorFontSize(value)
      }
    }))
  }

  const handleExportHeadingsChange = (enabled: boolean) => {
    updateProjectLive((currentProject) => ({
      ...currentProject,
      settings: {
        ...currentProject.settings,
        exportHeadings: enabled
      }
    }))
  }

  const handleExportProjectFile = () => {
    try {
      const exportProject = createProjectSaveSnapshot(projectRef.current)
      downloadBlob(
        JSON.stringify(exportProject, null, 2),
        buildTimestampedFilename(exportProject.title, ".vns"),
        "application/json;charset=utf-8"
      )
      setOperationStatusText("已发起项目文件下载，请确认文件已保存。")
    } catch {
      setOperationStatusText("项目文件导出失败，请重试。")
    }
  }

  const handleInsertPlainText = ({
    lines: importedLines,
    characterIdHints
  }: PlainTextInsertPayload) => {

    if (!canEdit() || importedLines.length === 0) {
      return false
    }

    commitProjectUpdate((currentProject) => {
      const anchorLineId = [activeLineIdRef.current, lastFocusedLineIdRef.current]
        .find((id) => id && currentProject.lines.some((line) => line.id === id))
      const anchorIndex = currentProject.lines.findIndex((line) => line.id === anchorLineId)
      const insertionIndex = anchorIndex >= 0 ? anchorIndex + 1 : currentProject.lines.length
      const nextLines = [...currentProject.lines]
      nextLines.splice(insertionIndex, 0, ...importedLines)

      const firstImportedLineId = importedLines[0]?.id

      if (firstImportedLineId) {
        setActiveLineId(firstImportedLineId)
        setLastFocusedLineId(firstImportedLineId)
        requestScroll(firstImportedLineId)
        requestFocus(firstImportedLineId, "speaker")
      }

      setOperationStatusText(`已从纯文本插入 ${importedLines.length} 行`)

      return synchronizeProjectCharacters({
        ...currentProject,
        lines: nextLines
      }, { idHints: characterIdHints })
    })

    return true
  }

  const handleImportProjectFile = async (file: File) => {
    if (!isCurrentSession() || !writer.canWrite || storage.conflicted) return
    const request = asyncScope.begin("import")
    const startingProject = projectRef.current
    const permissionToken = writer.epoch
    try {
      const rawText = await file.text()
      if (!writer.isCurrent(permissionToken) || !asyncScope.isCurrent(request)) return
      let parsedValue: unknown

      try {
        parsedValue = JSON.parse(rawText) as unknown
      } catch {
        asyncScope.finish(request)
        setOperationStatusText("导入失败：JSON 格式错误。")
        return
      }

      const validationError = getProjectValidationError(parsedValue)
      if (validationError) {
        asyncScope.finish(request)
        setOperationStatusText(`导入失败：${validationError}`)
        return
      }
      const importedProject = normalizeProjectData(parsedValue)
      if (!importedProject) throw new Error("invalid project")

      const changedDuringRead = startingProject !== projectRef.current
      const replacementPrompt = storage.blocked
        ? "导入将替换受保护的本地原始数据。请先下载备份。确定替换吗？"
        : "导入项目会替换当前内容。确定继续吗？"
      const confirmed = window.confirm(
        (changedDuringRead ? "读取文件期间当前项目已修改。导入将替换最新内容，请确认已备份。\n" : "") + replacementPrompt
      )

      if (!asyncScope.finish(request) || !writer.isCurrent(permissionToken)) return
      if (!confirmed) {
        return
      }

      const stampedImportedProject = stampProjectMeta(importedProject)
      replaceProjectState(stampedImportedProject, "已导入项目")
    } catch {
      if (writer.isCurrent(permissionToken) && isCurrentSession() && asyncScope.finish(request)) setOperationStatusText("导入失败：文件不是有效的项目文件。")
    }
  }

  const handleCreateBlankProject = () => {
    if (!isCurrentSession() || !writer.canWrite || storage.conflicted) return
    const confirmed = window.confirm(
      storage.blocked ? "这会以空白项目替换受保护的本地原始数据。请先下载备份。确定替换吗？" : "这会替换当前编辑内容。请确认已经导出项目文件。确定新建空白项目吗？"
    )

    if (!confirmed) {
      return
    }

    replaceProjectState(createBlankProject(), "已新建空白项目")
  }

  const handleResetToDefaultProject = () => {
    if (!isCurrentSession() || !writer.canWrite || storage.conflicted) return
    const confirmed = window.confirm(
      storage.blocked ? "这会以示例项目替换受保护的本地原始数据。请先下载备份。确定替换吗？" : "这会替换当前编辑内容。请确认已经导出项目文件。确定重置为示例项目吗？"
    )

    if (!confirmed) {
      return
    }

    const resetProject = stampProjectMeta(ensureProjectHasLine(migrateProject(defaultProject)))
    replaceProjectState(resetProject, "已重置为示例项目")
  }

  const handleSearchQueryChange = (value: string) => {
    setSearchQuery(value)
    setSearchStatusText("")
  }

  const handlePreviousMatch = () => {
    if (searchMatches.length === 0) {
      return
    }

    const nextIndex =
      currentSearchMatchIndex <= 0 ? searchMatches.length - 1 : currentSearchMatchIndex - 1

    setCurrentSearchMatchIndex(nextIndex)
    focusSearchMatch(searchMatches[nextIndex])
  }

  const handleNextMatch = () => {
    if (searchMatches.length === 0) {
      return
    }

    const nextIndex =
      currentSearchMatchIndex < 0 || currentSearchMatchIndex >= searchMatches.length - 1
        ? 0
        : currentSearchMatchIndex + 1

    setCurrentSearchMatchIndex(nextIndex)
    focusSearchMatch(searchMatches[nextIndex])
  }

  const handleReplaceCurrent = () => {
    if (!canEdit()) return
    if (!currentSearchMatch || searchQuery === "") {
      return
    }

    const target = currentSearchMatch
    const oldText = projectRef.current.lines.find(line => line.id === target.lineId)?.[target.field] ?? ""
    const leading = target.field === "speaker" ? oldText.length - oldText.trimStart().length : 0
    let replaced = false
    commitProjectUpdate((currentProject) => {
      const match = findMatches(currentProject.lines, searchQuery, searchScope, searchOptions)
        .find(item => item.lineId === target.lineId && item.field === target.field && item.start === target.start - leading)
      if (!match) return currentProject
      replaced = true
      let didReplace = false

      const nextLines = currentProject.lines.map((line) => {
        if (line.id !== match.lineId) {
          return line
        }

        didReplace = true

        if (match.field === "content") {
          return {
            ...line,
            content: replaceCurrentMatchValue(line.content, match, replaceValue)
          }
        }

        const nextSpeaker = replaceCurrentMatchValue(
          line.speaker,
          match,
          replaceValue
        ).trim()


        return {
          ...line,
          speaker: nextSpeaker
        }
      })

      if (!didReplace) {
        return currentProject
      }

      return {
        ...currentProject,
        lines: nextLines
      }
    })

    syncSearchAfterProjectChange(replaced ? "已替换当前匹配" : "匹配已改变，请重新定位。")
  }

  const handleReplaceAll = () => {
    if (!canEdit()) return
    if (searchQuery === "" || searchMatches.length === 0) {
      return
    }

    finalizePendingEdit()
    const currentMatches = findMatches(projectRef.current.lines, searchQuery, searchScope, searchOptions)
    if (!currentMatches.length) { syncSearchAfterProjectChange("匹配已改变，请重新定位。"); return }
    const confirmed = window.confirm(
      `将替换 ${currentMatches.length} 处匹配。确定继续吗？`
    )

    if (!confirmed) {
      return
    }

    let replacedCount = 0

    commitProjectUpdate((currentProject) => {

      const nextLines = currentProject.lines.map((line) => {
        const speakerResult = searchScope.speaker ? replaceAllOccurrences(line.speaker, searchQuery, replaceValue, searchOptions) : { value: line.speaker, count: 0 }
        const contentResult = searchScope.content ? replaceAllOccurrences(line.content, searchQuery, replaceValue, searchOptions) : { value: line.content, count: 0 }

        if (speakerResult.count === 0 && contentResult.count === 0) {
          return line
        }

        replacedCount += speakerResult.count + contentResult.count

        const nextLine: ScriptLine = {
          ...line,
          speaker:
            speakerResult.count > 0 ? speakerResult.value.trim() : line.speaker,
          content: contentResult.count > 0 ? contentResult.value : line.content
        }

        return nextLine
      })

      if (replacedCount === 0) {
        return currentProject
      }

      return {
        ...currentProject,
        lines: nextLines
      }
    })

    syncSearchAfterProjectChange(`已替换 ${replacedCount} 处匹配`)
  }

  function createHistorySnapshot() {
    const editingLineId = document.activeElement?.matches(".line-speaker-input, .line-content-textarea")
      ? document.activeElement.closest<HTMLElement>("[data-script-line-id]")?.dataset.scriptLineId
      : null
    const range = editingLineId ? { anchorLineId: editingLineId, focusLineId: editingLineId } : lineRangeSelectionRef.current
    return captureHistoryFrame(projectRef.current, range)
  }

  const restoreHistoryProject = (snapshot: HistoryFrame) => {
    const savedRange = snapshot.focus
    const currentId = activeLineIdRef.current
    const range = resolveHistoryFocus(snapshot, projectRef.current, currentId, savedRange)
    setProjectDirect(restoreHistoryFrame(projectRef.current, snapshot))
    if (!range) return
    const focusId = range.focusLineId
    setActiveLineId(focusId)
    setLastFocusedLineId(focusId)
    setLineRangeSelection(range)
    if (focusId !== currentId) {
      ;(document.activeElement as HTMLElement | null)?.blur()
      setIsTextEditing(false)
      setFocusRequest(null)
    }
    // A same-ID row can shrink out of view too. History reveals only as needed,
    // through the visible ancestor when collapsed, never by typewriter centering.
    requestScroll(focusId, false)
  }

  const performUndo = () => {
    if (!canEdit()) return
    finalizePendingEdit()
    if (undoStackRef.current.length === 0) {
      return
    }

    const nextUndoStack = [...undoStackRef.current]
    const previousProject = nextUndoStack.pop()

    if (!previousProject) {
      return
    }

    setUndoHistory(nextUndoStack)
    setRedoHistory(pushHistorySnapshot(redoStackRef.current, createHistorySnapshot()))
    restoreHistoryProject(previousProject)
  }

  const performRedo = () => {
    if (!canEdit()) return
    finalizePendingEdit()
    if (redoStackRef.current.length === 0) {
      return
    }

    const nextRedoStack = [...redoStackRef.current]
    const nextProject = nextRedoStack.pop()

    if (!nextProject) {
      return
    }

    setRedoHistory(nextRedoStack)
    setUndoHistory(pushHistorySnapshot(undoStackRef.current, createHistorySnapshot()))
    pendingEditSnapshotRef.current = null
    restoreHistoryProject(nextProject)
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented) return
      const isShortcutPressed = event.ctrlKey || event.metaKey
      const targetIsEditable = isEditableElement(event.target)
      const shortcutKey = event.key.toLowerCase()

      if (isShortcutPressed && shortcutKey === "f") {
        event.preventDefault()
        setIsSidebarCollapsed(false)
        setSearchFocusRequest((request) => request + 1)
        setIsSearchFocused(true)
        requestAnimationFrame(() => {
          if (!isCurrentSession()) return
          searchInputRef.current?.focus()
          searchInputRef.current?.select()
        })
        return
      }

      if (event.key === "Escape" && targetIsEditable) {
        event.preventDefault()
        ;(event.target as HTMLElement).blur()
        return
      }

      if (!canEdit()) {
        const nativeSelection = window.getSelection()
        if (!targetIsEditable && isShortcutPressed && shortcutKey === "c" && nativeSelection && !nativeSelection.isCollapsed && nativeSelection.anchorNode?.parentElement?.closest(".editor-body")) return
        if (!targetIsEditable && (event.key === "Delete" || (isShortcutPressed && ["z", "y", "x", "v"].includes(shortcutKey)))) event.preventDefault()
        if (!targetIsEditable && isShortcutPressed && shortcutKey === "c") { event.preventDefault(); handleCopyRange() }
        return
      }

      const historyAction = getProjectHistoryAction(event, targetIsEditable)
      if (historyAction) {
        event.preventDefault()
        if (historyAction === "redo") {
          performRedo()
        } else {
          performUndo()
        }

        return
      }

      if (targetIsEditable) {
        return
      }

      const nativeSelection = window.getSelection()
      if (isShortcutPressed && (shortcutKey === "c" || shortcutKey === "x") && nativeSelection && !nativeSelection.isCollapsed && nativeSelection.anchorNode?.parentElement?.closest(".editor-body")) return

      if (isShortcutPressed && shortcutKey === "c" && lineRangeSelectionRef.current) {
        event.preventDefault()
        handleCopyRange()
        return
      }

      if (isShortcutPressed && shortcutKey === "x" && lineRangeSelectionRef.current) {
        event.preventDefault()
        handleCutRange()
        return
      }

      if (isShortcutPressed && shortcutKey === "v") {
        event.preventDefault()
        void pasteAtScriptLevel()
        return
      }

      if (event.key === "Delete" && lineRangeSelectionRef.current) {
        event.preventDefault()
        handleDeleteRange()
        return
      }

    }

    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [project.lines, searchMatches.length])

  const accessNotice = <WriterAccessNotice state={writerState} externalChanged={externalChanged}
    onAcquire={() => {
      if (writer.state === "conflict" && !window.confirm("重新读取会替换当前窗口内容。未保存内容请先导出备份。确定读取最新保存并申请编辑权吗？")) return
      writer.acquire()
    }}
    onReload={() => {
      if (writer.state === "conflict" && !window.confirm("重新读取会丢弃当前窗口尚未保存的内容。请先导出备份。确定继续吗？")) return
      window.location.reload()
    }}
    onRelease={() => { if (storage.blocked || autosave.flush()) writer.release() }}
    onExport={handleExportProjectFile} />

  const showSavePanel = () => { setIsSidebarCollapsed(false); setSaveFocusRequest(request => request + 1) }
  const statusNotice = writer.canWrite && saveState.hasFailure
    ? <AutosaveFailureNotice onShowSave={showSavePanel} />
    : <WriterStatusNotice state={writerState} externalChanged={externalChanged} onShowSave={recovery ? undefined : showSavePanel} />

  if (recovery) return <div className="workspace-shell"><div className="workspace-main"><RecoveryPanel permissionControls={accessNotice} readOnly={!writer.canWrite} recovery={recovery} statusText={operationStatusText || "项目写入已暂停，原始本地数据未被替换。"}
    onBackup={() => {
      if (recovery.kind !== "invalid") return
      const started = downloadRecoveryBackup(recovery.raw)

      setOperationStatusText(started ? "已发起原始数据下载，请确认文件已保存。" : "备份下载失败，原始数据仍受保护，请重试。")
    }}
    onCreate={handleCreateBlankProject} onReset={handleResetToDefaultProject} onImport={handleImportProjectFile} /></div><footer className="workspace-status-bar">{statusNotice}</footer></div>

  return (
    <div className="workspace-shell"><div className="workspace-main">
    <div className={`app-shell ${isOutlineCollapsed ? "is-outline-collapsed" : ""} ${isSidebarCollapsed ? "is-sidebar-collapsed" : ""}`}>
      <Outline
        structure={scriptStructure}
        isCollapsed={isOutlineCollapsed}
        onToggleCollapsed={() => setIsOutlineCollapsed((collapsed) => !collapsed)}
        key={`outline-${editorSession}`}
        tree={documentView.outline}
        activeLineId={activeLineId}
        onSelectLine={handleSelectOutlineLine}
      />

      <Editor
        order={documentView.order}
        readOnly={!canEdit()}
        onRangeDragChange={dragging => { if (isCurrentSession()) setIsRangeDragging(dragging) }}
        onSelectChapter={(selection) => {
          if (!isCurrentSession()) return
          setLineRangeSelection(selection, true)
          setActiveLineId(selection.focusLineId)
          setLastFocusedLineId(selection.focusLineId)
          setIsTextEditing(false)
        }}
        structure={scriptStructure}
        key={`editor-${editorSession}`}
        rangeVisibilityGuard={rangeVisibilityGuard}
        lines={project.lines}
        characters={project.characters}
        readingWrapChars={project.settings.readingWrapChars}
        editorFontSize={project.settings.editorFontSize}
        lineRangeSelection={lineRangeSelection}
        activeLineId={activeLineId}
        searchMatches={searchMatches}
        showSearchHighlights={shouldShowSearchHighlight}
        typewriterMode={typewriterMode}
        focusRequest={focusRequest}
        scrollRequest={scrollRequest}
        isTextEditing={isTextEditing}
        onTextEditFocus={handleTextEditFocus}
        onBlankLineClick={handleBlankLineClick}
        onBeginRangeSelection={handleBeginRangeSelection}
        onExtendRangeSelection={handleExtendRangeSelection}
        onSpeakerChange={handleSpeakerChange}
        onSpeakerCommit={handleSpeakerCommit}
        onContentChange={handleContentChange}
        onBeginTextEdit={beginProjectEdit}
        onEndTextEdit={() => {
          if (!isCurrentSession()) return
          setIsTextEditing(false)
          finalizePendingEdit()
        }}
        onInsertLineBelow={handleInsertLineBelow}
        onCopyRange={handleCopyRange}
        onCutRange={handleCutRange}
        onDeleteRange={handleDeleteRange}
        onPasteRange={() => void pasteAtScriptLevel()}
      />

      <RightPanel
        permissionControls={accessNotice}
        saveFocusRequest={saveFocusRequest}
        structure={scriptStructure}
        exportSelection={hasExplicitLineSelection ? lineRangeSelection : null}
        exportIndexById={documentView.order.indexById}
        getExportSource={(): ExportSource => ({
          project: projectRef.current,
          selection: explicitLineSelectionRef.current ? lineRangeSelectionRef.current : null,
          indexById: documentIndex.update(projectRef.current.lines).order.indexById
        })}
        key={`tools-${editorSession}`}
        readOnly={!canEdit()}
        statistics={statistics}
        rangeStats={rangeStats}
        isRangeDragging={isRangeDragging}
        searchScope={searchScope}
        searchOptions={searchOptions}
        onSearchOptionsChange={options => { setSearchOptions(options); setCurrentSearchMatchIndex(-1); setSearchStatusText("") }}
        onSearchScopeChange={(scope) => { setSearchScope(scope); setCurrentSearchMatchIndex(-1); setSearchStatusText("") }}
        searchFocusRequest={searchFocusRequest}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapsed={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
        project={project}
        activeSpeakers={orderedActiveSpeakers}
        characters={project.characters}
        typewriterMode={typewriterMode}
        saveStatusText={writer.canWrite ? autosaveStatusText(saveState) : "只读，自动保存已暂停"}
        operationStatusText={operationStatusText}
        canRetrySave={saveState.hasFailure}
        onRetrySave={() => autosave.flush()}
        searchQuery={searchQuery}
        replaceValue={replaceValue}
        searchMatchCount={searchMatches.length}
        currentSearchMatchIndex={currentSearchMatchIndex}
        searchStatusText={searchStatusText}
        searchInputRef={searchInputRef}
        onTypewriterModeChange={setTypewriterMode}
        onReadingWrapCharsChange={handleReadingWrapCharsChange}
        onEditorFontSizeChange={handleEditorFontSizeChange}
        onExportHeadingsChange={handleExportHeadingsChange}
        onRenameCharacter={handleRenameCharacter}
        onUpdateCharacter={handleUpdateCharacter}
        onReorderCharacters={handleReorderCharacters}
        onBeginCharacterEdit={() => {}}
        onEndCharacterEdit={() => {}}
        onExportProjectFile={handleExportProjectFile}
        onImportProjectFile={handleImportProjectFile}
        onInsertPlainText={handleInsertPlainText}
        onCreateBlankProject={handleCreateBlankProject}
        onResetToDefaultProject={handleResetToDefaultProject}
        onProjectTitleChange={handleProjectTitleChange}
        onSearchQueryChange={handleSearchQueryChange}
        onReplaceValueChange={setReplaceValue}
        onPreviousMatch={handlePreviousMatch}
        onNextMatch={handleNextMatch}
        onReplaceCurrent={handleReplaceCurrent}
        onReplaceAll={handleReplaceAll}
        onSearchFocusChange={setIsSearchFocused}
      />
    </div>
    </div><footer className="workspace-status-bar">{statusNotice}</footer></div>
  )
}
