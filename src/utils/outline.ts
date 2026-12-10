import { recordEditorWork } from "./editorWork"
import type { ScriptLine } from "../types"
import { getHeadingLevel } from "./lineTypes"
import type { ScriptStructure } from "./scriptStructure"

export type OutlineNode = { id: string; title: string; depth: number; level?: number; kind: "heading" | "menu" | "option"; children: OutlineNode[] }
export type OutlineTopology = Map<string, { kind: OutlineNode["kind"]; expandable: boolean }>

export function buildOutlineTree(lines: ScriptLine[], structure: ScriptStructure): OutlineNode[] {
  recordEditorWork("outlineBuild")
  const roots: OutlineNode[] = []
  const headings: { level: number; node: OutlineNode }[] = []
  const optionOwners = new Map<number, string>()
  structure.blocks.filter((block) => block.kind === "menu").forEach((block) => block.options.forEach((index) => optionOwners.set(index, block.id)))
  const menuNodes = new Map<string, OutlineNode>()
  lines.forEach((line, index) => {
    const level = getHeadingLevel(line.speaker)
    if (level) {
      while (headings.length && headings[headings.length - 1].level >= level) headings.pop()
      const node: OutlineNode = { id: line.id, title: line.content || "未命名标题", depth: level - 1, level, kind: "heading", children: [] }
      ;(headings[headings.length - 1]?.node.children ?? roots).push(node)
      headings.push({ level, node })
    } else if (line.speaker.trim() === "#menu") {
      const parent = headings[headings.length - 1]
      const node: OutlineNode = { id: line.id, title: `◇ ${line.content || "未命名 Menu"}`, depth: parent ? parent.level : 0, kind: "menu", children: [] }
      ;(parent?.node.children ?? roots).push(node)
      menuNodes.set(line.id, node)
    } else if (line.speaker.trim() === "#option") {
      const ownerId = optionOwners.get(index)
      const parent = ownerId ? menuNodes.get(ownerId) : undefined
      const node: OutlineNode = { id: line.id, title: line.content || "未命名选项", depth: parent ? parent.depth + 1 : 0, kind: "option", children: [] }
      ;(parent?.children ?? roots).push(node)
    }
  })
  return roots
}

export function getOutlineTopology(tree: OutlineNode[]): OutlineTopology {
  const nodes: OutlineTopology = new Map()
  const visit = (node: OutlineNode) => {
    nodes.set(node.id, { kind: node.kind, expandable: node.children.length > 0 })
    node.children.forEach(visit)
  }
  tree.forEach(visit)
  return nodes
}

export function reconcileOutlineCollapsed(previous: OutlineTopology, next: OutlineTopology, collapsed: Set<string>): Set<string> {
  const result = new Set([...collapsed].filter((id) => next.has(id)))
  next.forEach((node, id) => {
    const before = previous.get(id)
    // Remember a new Menu even before its first Option creates an arrow.
    if ((node.kind === "menu" && before?.kind !== "menu") || (node.expandable && !before?.expandable)) result.add(id)
  })
  return result.size === collapsed.size && [...result].every((id) => collapsed.has(id)) ? collapsed : result
}
