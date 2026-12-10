import type { ScriptLine } from "../types"
import { getHeadingLevel } from "./lineTypes"
import { buildOutlineTree, type OutlineNode } from "./outline"
import { parseScriptStructure, type ScriptStructure, type ScriptBlock } from "./scriptStructure"
import { recordEditorWork } from "./editorWork"

export type DocumentOrder = { ids: string[]; indexById: Map<string, number> }
type Projection = { marker: string; nonempty: boolean; outline: boolean }
type Snapshot = { lines: ScriptLine[]; order: DocumentOrder; structure: ScriptStructure; outline: OutlineNode[] }
function sameBlocks(a: ScriptBlock[], b: ScriptBlock[]) {
  return a.length === b.length && a.every((v, i) => {
    const w = b[i]
    return v.id === w.id && v.start === w.start && v.end === w.end && v.kind === w.kind && v.level === w.level && v.complete === w.complete && v.options.length === w.options.length && v.options.every((n, j) => n === w.options[j])
  })
}

// Immutable rows are the only source; projections retain references, never independent editable text.
export class DocumentIndex {
  private previous?: Snapshot
  private projections = new WeakMap<ScriptLine, Projection>()
  private project(line: ScriptLine): Projection {
    let value = this.projections.get(line)
    if (!value) {
      const name = line.speaker.trim()
      const heading = getHeadingLevel(name)
      const marker = heading || ["#", "#menu", "#option", "#endmenu"].includes(name) ? name : ""
      value = { marker, nonempty: Boolean(line.content.trim()), outline: Boolean(heading) || name === "#menu" || name === "#option" }
      this.projections.set(line, value)
    }
    return value
  }
  update(lines: ScriptLine[]): Snapshot {
    const old = this.previous
    if (old?.lines === lines) return old
    let orderChanged = !old || lines.length !== old.lines.length
    let topologyChanged = orderChanged, diagnosticChanged = false, outlineChanged = orderChanged
    for (let i = 0; i < lines.length; i++) {
      const row = lines[i], before = old?.lines[i]
      if (before === row) continue
      const next = this.project(row), prior = before && this.project(before)
      if (row.id !== before?.id) orderChanged = true
      if (row.id !== before?.id || next.marker !== prior?.marker) topologyChanged = true
      if (next.nonempty !== prior?.nonempty) {
        const inMenu = old?.structure.blocks.some(block => block.kind === "menu" && i >= block.start && (!block.complete || i <= block.end))
        if (next.marker === "#option" || inMenu) diagnosticChanged = true
      }
      if ((next.outline || prior?.outline) && (row.id !== before?.id || row.content !== before?.content || next.marker !== prior?.marker)) outlineChanged = true
    }
    let order = old?.order
    if (!order || orderChanged) {
      recordEditorWork("orderIndex")
      const ids = lines.map(row => row.id)
      order = { ids, indexById: new Map(ids.map((id, i) => [id, i])) }
    }
    let structure = old?.structure
    if (!structure || topologyChanged || diagnosticChanged) {
      const parsed = parseScriptStructure(lines)
      structure = old && sameBlocks(old.structure.blocks, parsed.blocks) ? { ...parsed, blocks: old.structure.blocks } : parsed
    }
    const outline = !old || outlineChanged || old.structure.blocks !== structure.blocks ? buildOutlineTree(lines, structure) : old.outline
    return this.previous = { lines, order, structure, outline }
  }
}
