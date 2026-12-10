import { useWritingScroll } from "../hooks/useWritingScroll"
import type { DocumentOrder } from "../utils/documentIndex"
import { visibleHistoryTarget } from "../utils/history"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { defaultRangeExtractor, elementScroll, useVirtualizer } from "@tanstack/react-virtual"
import { useScrollbarDrag } from "../hooks/useScrollbarDrag"
import { RowHeightCache, measureScriptRow } from "../utils/rowHeight"
import type { CharacterMap, ScriptLine } from "../types"
import type { LineRangeSelection } from "../utils/lineOperations"
import { isCharacterSpeakerName } from "../utils/lineTypes"
import { DEFAULT_CHARACTER_COLOR, resolveCharacterColor } from "../utils/colors"
import { buildCharacterSuggestions, lookupCharacter } from "../utils/characters"
import { BatchToolbar } from "./BatchToolbar"
import { LineEditor } from "./LineEditor"
import { hiddenLineIds, revealLineIndices, type ScriptStructure } from "../utils/scriptStructure"
import type { SearchMatch } from "../utils/search"

const NO_SEARCH_MATCHES: SearchMatch[] = []

export type FocusField = "speaker" | "content"
export type FocusRequest = { lineId: string; field: FocusField; requestKey: string }
export type ScrollRequest = { lineId: string; requestKey: string; reveal?: boolean }

type EditorProps = {
  order: DocumentOrder
  readOnly?: boolean
  onRangeDragChange: (dragging: boolean) => void
  onSelectChapter: (range: LineRangeSelection) => void
  structure: ScriptStructure
  lines: ScriptLine[]
  characters: CharacterMap
  readingWrapChars: number
  editorFontSize: number
  lineRangeSelection: LineRangeSelection | null
  activeLineId: string | null
  searchMatches: SearchMatch[]
  showSearchHighlights: boolean
  typewriterMode: boolean
  focusRequest: FocusRequest | null
  scrollRequest: ScrollRequest | null
  isTextEditing: boolean
  onTextEditFocus: (lineId: string) => void
  onBlankLineClick: (lineId: string) => void
  onBeginRangeSelection: (lineId: string, extend: boolean) => void
  onExtendRangeSelection: (lineId: string) => void
  onSpeakerChange: (lineId: string, speaker: string) => void
  onSpeakerCommit: (lineId: string) => void
  onContentChange: (lineId: string, content: string) => void
  onBeginTextEdit: () => void
  onEndTextEdit: () => void
  onInsertLineBelow: (lineId: string, focusField: FocusField, source?: ScriptLine | null) => void
  onCopyRange: () => void
  onCutRange: () => void
  onDeleteRange: () => void
  onPasteRange: () => void
  rangeVisibilityGuard: React.MutableRefObject<(() => boolean) | null>
}

export function Editor(props: EditorProps) {
  const {
    lines, order, structure, characters, readingWrapChars, editorFontSize, lineRangeSelection, activeLineId,
    searchMatches, showSearchHighlights, typewriterMode, focusRequest, scrollRequest, isTextEditing,
    onTextEditFocus, onBlankLineClick, onBeginRangeSelection, onExtendRangeSelection,
    onSpeakerChange, onSpeakerCommit, onContentChange, onBeginTextEdit, onEndTextEdit,
    onInsertLineBelow, onCopyRange, onCutRange, onDeleteRange, onPasteRange
  } = props
  const speakerInputRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const contentInputRefs = useRef<Record<string, HTMLTextAreaElement | null>>({})
  const scrollElementRef = useRef<HTMLDivElement | null>(null)
  const paperRef = useRef<HTMLDivElement | null>(null)
  const scrollbarLockedRef = useRef(false)
  const [editingTarget, setEditingTarget] = useState<{ lineId: string; field: FocusField } | null>(null)
  const endTextEditRef = useRef(onEndTextEdit)
  endTextEditRef.current = onEndTextEdit
  const handleEndTextEdit = useCallback(() => {
    setEditingTarget(null)
    endTextEditRef.current()
  }, [])
  useEffect(() => { if (props.readOnly) setEditingTarget(null) }, [props.readOnly])
  const pendingCaret = useRef<number | null>(null)
  const [geometry, setGeometry] = useState({ width: 600, offset: 0, viewportWidth: 1280 })
  const completedScrollRequest = useRef<string | null>(null)
  const completedFocusRequest = useRef<string | null>(null)
  const [isRangeDragging, setIsRangeDragging] = useState(false)
  const lastDraggedLineIdRef = useRef<string | null>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [foldNotice, setFoldNotice] = useState("")
  useEffect(() => { setFoldNotice("") }, [lines, lineRangeSelection, editingTarget])
  const matchesByLine = useMemo(() => {
    const map = new Map<string, SearchMatch[]>()
    if (showSearchHighlights) for (const match of searchMatches) {
      const matches = map.get(match.lineId) ?? []
      matches.push(match)
      map.set(match.lineId, matches)
    }
    return map
  }, [searchMatches, showSearchHighlights])
  const foldableBlocks = useMemo(() => new Map(structure.blocks.filter((block) => block.complete && block.end > block.start).map((block) => [block.id, block])), [structure.blocks])
  const selectedHeading = useMemo(() => {
    if (!lineRangeSelection || lineRangeSelection.anchorLineId !== lineRangeSelection.focusLineId) return undefined
    return structure.blocks.find((block) => block.kind === "heading" && block.id === lineRangeSelection.anchorLineId)
  }, [structure, lineRangeSelection])
  const selectChapter = () => {
    if (!selectedHeading || selectedHeading.end <= selectedHeading.start) return
    ;(document.activeElement as HTMLElement | null)?.blur()
    setEditingTarget(null)
    setFoldNotice("")
    // Reveal every overlapping block before exposing the range to destructive operations.
    setCollapsed((previous) => new Set([...previous].filter((id) => !structure.blocks.some((block) =>
      block.id === id && block.start < selectedHeading.end && block.end > selectedHeading.start))))
    props.onSelectChapter({ anchorLineId: selectedHeading.id, focusLineId: lines[selectedHeading.end].id })
  }
  const toggleFoldRef = useRef<(lineId: string) => void>(() => {})
  toggleFoldRef.current = (lineId) => {
    if (!foldableBlocks.has(lineId)) return
    if (!collapsed.has(lineId)) {
      ;(document.activeElement as HTMLElement | null)?.blur()
      setEditingTarget(null)
      onBlankLineClick(lineId)
    }
    setFoldNotice("")
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(lineId)) next.delete(lineId)
      else next.add(lineId)
      return next
    })
  }
  const handleToggleFold = useCallback((lineId: string) => toggleFoldRef.current(lineId), [])
  const hidden = useMemo(() => hiddenLineIds(lines, structure.blocks, collapsed), [order, structure.blocks, collapsed])
  const visibleIds = useMemo(() => order.ids.filter(id => !hidden.has(id)), [order, hidden])
  const visibleIndexes = useMemo(() => new Map(visibleIds.map((id, index) => [id, index])), [visibleIds])
  const [heightCache] = useState(() => new RowHeightCache())
  const contentWidth = Math.max(40, geometry.width - (geometry.viewportWidth <= 640 ? 48 : geometry.viewportWidth <= 960 ? 146 : 196))
  const editingIndex = editingTarget ? visibleIndexes.get(editingTarget.lineId) ?? -1 : -1
  useEffect(() => {
    if (editingTarget && editingIndex < 0) handleEndTextEdit()
  }, [editingTarget, editingIndex, handleEndTextEdit])
  const getItemKey = useCallback((index: number) => visibleIds[index], [visibleIds])
  const rangeExtractor = useCallback((range: Parameters<typeof defaultRangeExtractor>[0]) => {
    const indexes = defaultRangeExtractor(range)
    if (editingIndex >= 0 && !indexes.includes(editingIndex)) indexes.push(editingIndex)
    return indexes.sort((a, b) => a - b)
  }, [editingIndex])
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: visibleIds.length,
    getScrollElement: () => scrollElementRef.current,
    getItemKey,
    rangeExtractor,
    scrollToFn: (offset, options, instance) => {
      if (!scrollbarLockedRef.current) elementScroll(offset, options, instance)
    },
    estimateSize: (index) => heightCache.get(lines[order.indexById.get(visibleIds[index])!], editorFontSize, readingWrapChars, contentWidth),
    measureElement: measureScriptRow,
    overscan: 10,
    scrollMargin: geometry.offset,
    useAnimationFrameWithResizeObserver: true
  })
  const { surfaceHeight, isScrollbarDragging, finishScrollbarDrag } = useScrollbarDrag(scrollElementRef, virtualizer, scrollbarLockedRef)
  useLayoutEffect(() => { finishScrollbarDrag() }, [lines, visibleIds, geometry.width, editorFontSize, readingWrapChars, finishScrollbarDrag])
  const virtualRows = virtualizer.getVirtualItems()
  useLayoutEffect(() => {
    const scroll = scrollElementRef.current
    const paper = paperRef.current
    if (!scroll || !paper) return
    const measure = () => {
      const style = getComputedStyle(paper)
      const width = paper.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const offset = paper.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop + parseFloat(style.paddingTop) + 1
      setGeometry((previous) => previous.width === width && Math.abs(previous.offset - offset) < 0.5 && previous.viewportWidth === window.innerWidth ? previous : { width, offset, viewportWidth: window.innerWidth })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scroll)
    observer.observe(paper)
    window.addEventListener("resize", measure)
    return () => { observer.disconnect(); window.removeEventListener("resize", measure) }
  }, [])
  const restoringLayout = useRef(false)
  const restoreFrame = useRef<number | null>(null)
  const cancelLayoutRestore = useCallback(() => {
    restoringLayout.current = false
    if (restoreFrame.current !== null) cancelAnimationFrame(restoreFrame.current)
    restoreFrame.current = null
  }, [])
  const viewportAnchor = useRef<{ id: string; offset: number } | null>(null)
  const captureViewportAnchor = useCallback(() => {
    const scroll = scrollElementRef.current
    if (!scroll || restoringLayout.current) return
    const top = scroll.getBoundingClientRect().top + scroll.clientTop
    const rows = Array.from(scroll.querySelectorAll<HTMLElement>("[data-virtual-line-id]"))
    const first = rows.filter(node => node.getBoundingClientRect().bottom > top && node.getBoundingClientRect().top < top + scroll.clientHeight)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]
    viewportAnchor.current = first ? { id: first.dataset.virtualLineId!, offset: first.getBoundingClientRect().top - top } : null
  }, [])
  useLayoutEffect(() => {
    const anchor = viewportAnchor.current
    virtualizer.measure()
    if (!anchor) return
    const index = visibleIndexes.get(anchor.id)
    if (index === undefined) return
    // Public measurement/scroll APIs only. Keep the anchor through deferred RO delivery.
    restoringLayout.current = true
    virtualizer.getVirtualItems()
    const start = virtualizer.getOffsetForIndex(index, "start")?.[0]
    if (start !== undefined) virtualizer.scrollToOffset(start - anchor.offset)
    let frames = 0
    const settle = () => {
      if (!restoringLayout.current) return
      const scroll = scrollElementRef.current
      const node = Array.from(paperRef.current?.querySelectorAll<HTMLDivElement>("[data-virtual-line-id]") ?? []).find(row => row.dataset.virtualLineId === anchor.id)
      if (node && scroll) {
        const delta = node.getBoundingClientRect().top - scroll.getBoundingClientRect().top - scroll.clientTop - anchor.offset
        if (Math.abs(delta) > 0.5) virtualizer.scrollToOffset(scroll.scrollTop + delta)
      }
      if (++frames < 4) restoreFrame.current = requestAnimationFrame(settle)
      else { cancelLayoutRestore(); captureViewportAnchor() }
    }
    restoreFrame.current = requestAnimationFrame(settle)
    return cancelLayoutRestore
  }, [contentWidth, editorFontSize, readingWrapChars])
  useLayoutEffect(() => { captureViewportAnchor() })
  useEffect(() => {
    const scroll = scrollElementRef.current
    scroll?.addEventListener("scroll", captureViewportAnchor, { passive: true })
    return () => scroll?.removeEventListener("scroll", captureViewportAnchor)
  }, [captureViewportAnchor])
  const pendingMeasurements = useRef(new Set<string>())
  const measuredDocument = useRef<{ lines: ScriptLine[]; order: DocumentOrder } | null>(null)
  useLayoutEffect(() => {
    const previous = measuredDocument.current
    measuredDocument.current = { lines, order }
    if (previous && previous.lines !== lines) for (const row of lines) {
      const oldIndex = previous.order.indexById.get(row.id)
      const before = oldIndex === undefined ? undefined : previous.lines[oldIndex]
      if (before !== row && (before?.speaker !== row.speaker || before?.content !== row.content)) pendingMeasurements.current.add(row.id)
    }
    const mounted = new Map(Array.from(paperRef.current?.querySelectorAll<HTMLDivElement>("[data-virtual-line-id]") ?? []).map(node => [node.dataset.virtualLineId!, node]))
    for (const id of pendingMeasurements.current) {
      const position = order.indexById.get(id)
      if (position === undefined) { pendingMeasurements.current.delete(id); continue }
      const index = visibleIndexes.get(id)
      if (index === undefined) continue // Keep invalidation until a hidden row is revealed.
      const node = mounted.get(id)
      if (node) virtualizer.measureElement(node)
      else virtualizer.resizeItem(index, heightCache.get(lines[position], editorFontSize, readingWrapChars, contentWidth))
      pendingMeasurements.current.delete(id)
    }
  }, [lines, order, visibleIndexes, contentWidth, editorFontSize, readingWrapChars, heightCache, virtualizer])
  const writingScroll = useWritingScroll({ scroll: scrollElementRef, virtualizer, indexes: visibleIndexes, typewriter: typewriterMode, cancelLayoutRestore })
  const pauseForUserScroll = () => {
    writingScroll.pause()
    // A user action also cancels requests not yet completed by virtual mounting.
    completedScrollRequest.current = scrollRequest?.requestKey ?? null
    completedFocusRequest.current = focusRequest?.requestKey ?? null
  }
  const requestEdit = (lineId: string, field: FocusField, offset: number) => {
    if (props.readOnly) return
    pendingCaret.current = offset
    setEditingTarget({ lineId, field })
  }
  useLayoutEffect(() => {
    if (!editingTarget || pendingCaret.current === null) return
    const input = editingTarget.field === "speaker" ? speakerInputRefs.current[editingTarget.lineId] : contentInputRefs.current[editingTarget.lineId]
    if (!input) return
    const offset = pendingCaret.current
    pendingCaret.current = null
    input.focus({ preventScroll: true })
    input.setSelectionRange(offset, offset)
    writingScroll.activate(editingTarget.lineId, input, true)
  }, [editingTarget, virtualRows])
  const reveal = (lineId: string) => {
    const index = order.indexById.get(lineId) ?? -1
    setCollapsed((previous) => revealLineIndices(structure.blocks, previous, [index]))
  }
  props.rangeVisibilityGuard.current = () => {
    if (![...lineIdsInRange].some((id) => hidden.has(id))) { setFoldNotice(""); return true }
    setCollapsed((previous) => revealLineIndices(structure.blocks, previous, lines.flatMap((line, index) => lineIdsInRange.has(line.id) ? [index] : [])))
    setFoldNotice("已展开选区内的隐藏内容，请确认范围后再次操作。")
    return false
  }
  useEffect(() => {
    const valid = new Set(structure.blocks.filter((block) => block.complete).map((block) => block.id))
    setCollapsed((previous) => [...previous].every((id) => valid.has(id)) ? previous : new Set([...previous].filter((id) => valid.has(id))))
  }, [structure.blocks])
  const lineIdsInRange = useMemo(() => {
    if (!lineRangeSelection) return new Set<string>()
    const anchor = order.indexById.get(lineRangeSelection.anchorLineId) ?? -1
    const focus = order.indexById.get(lineRangeSelection.focusLineId) ?? -1
    if (anchor < 0 || focus < 0) return new Set<string>()
    const [start, end] = anchor < focus ? [anchor, focus] : [focus, anchor]
    return new Set(lines.slice(start, end + 1).map((line) => line.id))
  }, [lineRangeSelection, order])
  const activeSpeakers = useMemo(() => Object.keys(characters), [characters])
  const speakerOptionsKey = JSON.stringify(activeSpeakers.map((name) => [name, lookupCharacter(characters, name)?.id ?? ""]))
  // Dialogue edits must not invalidate the suggestions passed to every row.
  const speakerOptions = useMemo(() => buildCharacterSuggestions(activeSpeakers, characters, ""), [speakerOptionsKey])

  useEffect(() => {
    if (!typewriterMode || !activeLineId || isRangeDragging) return
    const input = document.activeElement instanceof HTMLElement && scrollElementRef.current?.contains(document.activeElement) ? document.activeElement as HTMLElement : undefined
    writingScroll.activate(activeLineId, input)
  }, [typewriterMode])

  useLayoutEffect(() => {
    if (!scrollRequest || completedScrollRequest.current === scrollRequest.requestKey) return
    if (!virtualRows.length || !scrollElementRef.current?.clientHeight) return
    if (hidden.has(scrollRequest.lineId) && scrollRequest.reveal !== false) { reveal(scrollRequest.lineId); return }
    const target = scrollRequest.reveal === false ? visibleHistoryTarget(lines, hidden, scrollRequest.lineId) : scrollRequest.lineId
    const index = target ? visibleIndexes.get(target) : undefined
    if (index === undefined) return
    completedScrollRequest.current = scrollRequest.requestKey
    writingScroll.navigate(index, scrollRequest.reveal === false)
  }, [scrollRequest, hidden, visibleIndexes, virtualRows])

  useLayoutEffect(() => {
    if (!focusRequest || completedFocusRequest.current === focusRequest.requestKey) return
    if (hidden.has(focusRequest.lineId)) { reveal(focusRequest.lineId); return }
    const index = visibleIndexes.get(focusRequest.lineId)
    if (index === undefined) return
    if (editingTarget?.lineId !== focusRequest.lineId || editingTarget.field !== focusRequest.field) {
      setEditingTarget({ lineId: focusRequest.lineId, field: focusRequest.field })
      return
    }
    const input = focusRequest.field === "speaker" ? speakerInputRefs.current[focusRequest.lineId] : contentInputRefs.current[focusRequest.lineId]
    if (!input) return
    completedFocusRequest.current = focusRequest.requestKey
    input.focus({ preventScroll: true })
    input.setSelectionRange(input.value.length, input.value.length)
    writingScroll.activate(focusRequest.lineId, input)
  }, [focusRequest, hidden, visibleIndexes, editingTarget, virtualRows])

  useEffect(() => {
    if (!isRangeDragging) return
    const handleMove = (event: PointerEvent) => {
      event.preventDefault()
      const lineElement = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-script-line-id]")
      const lineId = lineElement?.dataset.scriptLineId
      if (!lineId || lineId === lastDraggedLineIdRef.current) return
      lastDraggedLineIdRef.current = lineId
      onExtendRangeSelection(lineId)
    }
    const endDrag = () => { writingScroll.selection(false); setIsRangeDragging(false); props.onRangeDragChange(false) }
    window.addEventListener("pointermove", handleMove, { passive: false })
    window.addEventListener("pointerup", endDrag, { once: true })
    window.addEventListener("pointercancel", endDrag, { once: true })
    window.addEventListener("blur", endDrag)
    return () => {
      window.removeEventListener("pointermove", handleMove)
      window.removeEventListener("pointerup", endDrag)
      window.removeEventListener("pointercancel", endDrag)
      window.removeEventListener("blur", endDrag)
    }
  }, [isRangeDragging, onExtendRangeSelection])
  useEffect(() => () => props.onRangeDragChange(false), [props.onRangeDragChange])

  const handleGutterPointerDown = (lineId: string, event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    ;(document.activeElement as HTMLElement | null)?.blur()
    setEditingTarget(null)
    onBeginRangeSelection(lineId, event.shiftKey)
    lastDraggedLineIdRef.current = lineId
    writingScroll.selection(true)
    completedScrollRequest.current = scrollRequest?.requestKey ?? null
    completedFocusRequest.current = focusRequest?.requestKey ?? null
    setIsRangeDragging(true)
    props.onRangeDragChange(true)
  }

  const handleSwitchTextField = (lineId: string, currentField: FocusField) => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    requestEdit(lineId, currentField === "speaker" ? "content" : "speaker", 0)
  }

  return (
    <main className={`panel panel-editor ${isRangeDragging ? "is-range-dragging" : ""}`.trim()}>
      <div className="panel-header"><h2>{"\u811a\u672c\u7f16\u8f91\u533a"}</h2></div>
      <BatchToolbar readOnly={props.readOnly} hidden={isTextEditing} notice={foldNotice} onSelectChapter={selectedHeading ? selectChapter : undefined} chapterEmpty={selectedHeading?.end === selectedHeading?.start} focusedCount={lineIdsInRange.size} onCopy={onCopyRange} onCut={onCutRange} onPasteBelow={onPasteRange} onDelete={onDeleteRange} />
      <div className="editor-column-labels"><span className="editor-select-label" /><span>{"\u8bf4\u8bdd\u4eba"}</span><span>{"\u5185\u5bb9"}</span></div>
      <div className="editor-scroll-area" ref={scrollElementRef} onInputCapture={writingScroll.input}
        onKeyUpCapture={event => { if ((event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) writingScroll.input() }}
        onKeyDownCapture={event => { if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) && ["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"].includes(event.key)) pauseForUserScroll(); else if (restoringLayout.current) writingScroll.interrupt() }}
        onWheel={pauseForUserScroll} onTouchStart={pauseForUserScroll}
        onPointerDownCapture={event => { if (event.target === event.currentTarget || event.button === 1) pauseForUserScroll(); else { writingScroll.interrupt(); completedFocusRequest.current = focusRequest?.requestKey ?? null; completedScrollRequest.current = scrollRequest?.requestKey ?? null } }}><div className="editor-list editor-body" ref={paperRef} style={{ "--reading-wrap-width": `${readingWrapChars}em`, "--editor-font-size": `${editorFontSize}px` } as CSSProperties}>
        <div className={`virtual-script-surface${isScrollbarDragging ? " is-scrollbar-dragging" : ""}`} style={{ height: surfaceHeight }}>
        {virtualRows.map((virtualRow) => {
          const line = lines[order.indexById.get(visibleIds[virtualRow.index])!]
          const block = foldableBlocks.get(line.id)
          const normalizedSpeaker = line.speaker.trim()
          const profile = lookupCharacter(characters, normalizedSpeaker)
          const speakerColor = isCharacterSpeakerName(normalizedSpeaker) ? resolveCharacterColor(profile?.color ?? DEFAULT_CHARACTER_COLOR) : undefined
          return <div key={line.id} data-index={virtualRow.index} data-virtual-line-id={line.id} ref={virtualizer.measureElement} className={`virtual-script-row${activeLineId === line.id ? " is-active" : ""}${lineIdsInRange.has(line.id) ? " is-range-selected" : ""}`} style={{ transform: `translateY(${virtualRow.start - geometry.offset}px)` }}>
            <LineEditor readOnly={props.readOnly} line={line} editingField={!props.readOnly && editingTarget?.lineId === line.id ? editingTarget.field : null} onRequestEdit={requestEdit} speakerColor={speakerColor} speakerOptions={speakerOptions}
            readingWrapChars={readingWrapChars} editorFontSize={editorFontSize}
            onSpeakerChange={onSpeakerChange} onSpeakerCommit={onSpeakerCommit} onContentChange={onContentChange}
            onBeginTextEdit={onBeginTextEdit} onEndTextEdit={handleEndTextEdit} onTextEditFocus={onTextEditFocus}
            onBlankLineClick={(lineId) => { setEditingTarget(null); onBlankLineClick(lineId); writingScroll.activate(lineId, undefined, true) }} onGutterPointerDown={handleGutterPointerDown}
            isActive={activeLineId === line.id} searchMatches={matchesByLine.get(line.id) ?? NO_SEARCH_MATCHES}
            isDimmed={typewriterMode && activeLineId !== null && activeLineId !== line.id}
            isRangeSelected={lineIdsInRange.has(line.id)}
            foldable={Boolean(block)} collapsed={collapsed.has(line.id)}
            foldSummary={block?.kind === "menu" && collapsed.has(line.id) ? `${block.options.length} 个选项` : undefined}
            onToggleFold={handleToggleFold}
            onInsertBelow={onInsertLineBelow}
            onSwitchTextField={handleSwitchTextField}
            speakerInputRef={(element) => { speakerInputRefs.current[line.id] = element }}
            contentInputRef={(element) => { contentInputRefs.current[line.id] = element }} />
          </div>
        })}
      </div></div></div>
    </main>
  )
}
