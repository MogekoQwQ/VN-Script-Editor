import type { ScriptLine, VNProject } from "../types"
import type { LineRangeSelection } from "./lineOperations"
import { synchronizeProjectCharacters } from "./characterSync"

export type HistoryFrame = { lines: ScriptLine[]; focus?: LineRangeSelection }

export function captureHistoryFrame(project: Pick<VNProject, "lines">, focus?: LineRangeSelection | null): HistoryFrame {
  return { lines: project.lines, focus: focus ? { ...focus } : undefined }
}

export function hasHistoryChanges(before: HistoryFrame, project: Pick<VNProject, "lines">): boolean {
  if (before.lines === project.lines) return false
  if (before.lines.length !== project.lines.length) return true
  return before.lines.some((line, index) => {
    const next = project.lines[index]
    return line !== next && (line.id !== next.id || line.speaker !== next.speaker || line.content !== next.content)
  })
}

export function restoreHistoryFrame(current: VNProject, frame: HistoryFrame): VNProject {
  return synchronizeProjectCharacters({ ...current, lines: frame.lines })
}

export const MAX_HISTORY = 100

export function getProjectHistoryAction(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey" | "isComposing" | "defaultPrevented">,
  targetIsEditable: boolean
): "undo" | "redo" | null {
  // Never fall through to project history when a native text field has no local history.
  if (targetIsEditable || event.isComposing || event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey)) return null
  const key = event.key.toLowerCase()
  if (key === "z") return event.shiftKey ? "redo" : "undo"
  return key === "y" ? "redo" : null
}

export function resolveHistoryFocus(
  restored: Pick<VNProject, "lines">,
  previous: Pick<VNProject, "lines">,
  currentId: string | null,
  savedRange?: LineRangeSelection
): LineRangeSelection | null {
  const ids = new Set(restored.lines.map((line) => line.id))
  const previousIndex = previous.lines.findIndex((line) => line.id === currentId)
  const focusId = (savedRange && ids.has(savedRange.focusLineId) ? savedRange.focusLineId : null)
    ?? (currentId && ids.has(currentId) ? currentId : null)
    ?? restored.lines[Math.min(Math.max(previousIndex, 0), restored.lines.length - 1)]?.id
  return focusId ? {
    anchorLineId: savedRange && ids.has(savedRange.anchorLineId) ? savedRange.anchorLineId : focusId,
    focusLineId: focusId
  } : null
}

export function pushHistorySnapshot<T>(history: T[], snapshot: T) {
  const nextHistory = [...history, snapshot]

  if (nextHistory.length <= MAX_HISTORY) {
    return nextHistory
  }

  return nextHistory.slice(nextHistory.length - MAX_HISTORY)
}

// History may point inside a collapsed block. Scroll to visible context without
// expanding the block or changing the logical selection restored by history.
export function visibleHistoryTarget(lines: ScriptLine[], hidden: Set<string>, lineId: string): string | undefined {
  const index = lines.findIndex(line => line.id === lineId)
  if (index < 0) return undefined
  for (let i = index; i >= 0; i--) if (!hidden.has(lines[i].id)) return lines[i].id
  return lines.find(line => !hidden.has(line.id))?.id
}
