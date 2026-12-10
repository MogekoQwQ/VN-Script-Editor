import type { LineRangeSelection } from "./lineOperations"
import type { ScriptBlock } from "./scriptStructure"
export type LineBounds = { start: number; end: number; count: number }
export function resolveLineBounds(indexes: ReadonlyMap<string, number>, selection: LineRangeSelection | null): LineBounds | null {
  if (!selection) return null
  const anchor = indexes.get(selection.anchorLineId), focus = indexes.get(selection.focusLineId)
  if (anchor === undefined || focus === undefined) return null
  return { start: Math.min(anchor, focus), end: Math.max(anchor, focus), count: Math.abs(anchor - focus) + 1 }
}
export function containsLine(bounds: LineBounds | null, index: number) {
  return Boolean(bounds && index >= bounds.start && index <= bounds.end)
}
export function hiddenBlocksInBounds(blocks: ScriptBlock[], collapsed: Set<string>, bounds: LineBounds | null) {
  return blocks.filter(block => block.complete && block.end > block.start && collapsed.has(block.id) && bounds && block.start < bounds.end && block.end >= bounds.start)
}
