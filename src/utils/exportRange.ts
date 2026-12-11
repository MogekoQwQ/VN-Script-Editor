import type { VNProject } from "../types"
import type { LineRangeSelection } from "./lineOperations"
import { resolveLineBounds } from "./lineRange"
import { sanitizeFilenamePart } from "./filenames"

export type ExportScope = "all" | "selection"
export type ExportSource = {
  project: VNProject
  selection: LineRangeSelection | null
  indexById: ReadonlyMap<string, number>
}

export function resolveExportBounds(source: ExportSource) {
  const bounds = resolveLineBounds(source.indexById, source.selection)
  if (!bounds || !source.selection) return null
  // A stale index must never silently export a different range.
  for (const id of [source.selection.anchorLineId, source.selection.focusLineId]) {
    if (source.project.lines[source.indexById.get(id) ?? -1]?.id !== id) return null
  }
  return bounds
}

export function resolveExportProject(source: ExportSource, scope: ExportScope): VNProject {
  if (scope === "all") return source.project
  const bounds = resolveExportBounds(source)
  if (!bounds) throw new Error("没有有效的整行选区，请重新选择导出范围。")
  return { ...source.project, lines: source.project.lines.slice(bounds.start, bounds.end + 1) }
}

export function exportFilename(title: string, scope: ExportScope, kind: "renpy" | "html") {
  const name = sanitizeFilenamePart(title)
  if (scope === "selection") return `${name}-选区${kind === "renpy" ? ".rpy.txt" : "-PDF阅读稿.html"}`
  return `${name}${kind === "renpy" ? ".rpy.txt" : ".preview.html"}`
}

export function selectionPrintTitle(title: string) {
  return `${sanitizeFilenamePart(title)}-选区-PDF阅读稿`
}
