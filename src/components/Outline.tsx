import { memo, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { ScriptLine } from "../types"
import { buildOutlineTree, getOutlineTopology, reconcileOutlineCollapsed, type OutlineNode } from "../utils/outline"
import type { ScriptStructure } from "../utils/scriptStructure"
import { loadEditorUiState } from "../utils/editorUiStorage"
import { useEditorUiCache } from "../hooks/useEditorUiCache"

type OutlineProps = { lines: ScriptLine[]; structure: ScriptStructure; activeLineId: string | null; onSelectLine: (lineId: string) => void; isCollapsed: boolean; onToggleCollapsed: () => void }
function OutlineComponent({ lines, structure, activeLineId, onSelectLine, isCollapsed, onToggleCollapsed }: OutlineProps) {
  const tree = useMemo(() => buildOutlineTree(lines, structure), [lines, structure])
  const topology = useMemo(() => getOutlineTopology(tree), [tree])
  const previousTopology = useRef(topology)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    const validIds = new Set(structure.blocks.map((block) => block.id))
    return new Set(loadEditorUiState().collapsedOutlineIds.filter((id) => validIds.has(id)))
  })
  const effectiveCollapsed = useMemo(() => reconcileOutlineCollapsed(previousTopology.current, topology, collapsed), [topology, collapsed])
  useLayoutEffect(() => {
    previousTopology.current = topology
    if (effectiveCollapsed !== collapsed) setCollapsed(effectiveCollapsed)
  }, [topology, effectiveCollapsed, collapsed])
  useEditorUiCache({ collapsedOutlineIds: [...effectiveCollapsed] })
  const renderNode = (node: OutlineNode): React.ReactNode => <div key={node.id}>
    <div className={`outline-tree-row ${activeLineId === node.id ? "is-active" : ""}`} style={{ paddingLeft: `calc(${node.depth} * var(--outline-indent, 0.75rem))` }}>
      {node.children.length ? <button type="button" className="outline-toggle" aria-expanded={!effectiveCollapsed.has(node.id)} aria-label="展开或折叠目录" onClick={() => setCollapsed((previous) => { const next = new Set(previous); if (next.has(node.id)) next.delete(node.id); else next.add(node.id); return next })}>{effectiveCollapsed.has(node.id) ? "▸" : "▾"}</button> : <span className="outline-toggle" />}
      <button type="button" className={`outline-item ${node.level ? `outline-level-${node.level}` : ""}`} onClick={() => onSelectLine(node.id)}><span className="outline-text">{node.title}</span></button>
    </div>
    {!effectiveCollapsed.has(node.id) ? node.children.map(renderNode) : null}
  </div>
  return <aside className={`panel panel-outline ${isCollapsed ? "is-collapsed" : ""}`}>
    <div className="panel-header panel-collapse-header"><h2>目录</h2>
      <button type="button" className="panel-collapse-toggle" aria-label={isCollapsed ? "展开目录" : "收起目录"} aria-expanded={!isCollapsed} aria-controls="outline-content" onClick={onToggleCollapsed}>
        <span className="collapse-arrow-side" aria-hidden="true">{isCollapsed ? "›" : "‹"}</span><span className="collapse-arrow-top" aria-hidden="true">{isCollapsed ? "▾" : "▴"}</span><span className="panel-restore-label">目录</span>
      </button>
    </div>
    <div id="outline-content" className="outline-list" hidden={isCollapsed}>{tree.length ? tree.map(renderNode) : <p className="empty-state">当前还没有可显示的标题或 Menu。</p>}</div>
  </aside>
}
export const Outline = memo(OutlineComponent)
