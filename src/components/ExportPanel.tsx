import { useMemo, useState } from "react"
import type { VNProject } from "../types"
import { buildPrintableHtml, openPrintWindow } from "../utils/exportPdfHtml"
import { exportRenpy } from "../utils/exportRenpy"
import { exportFilename, resolveExportBounds, resolveExportProject, selectionPrintTitle, type ExportScope, type ExportSource } from "../utils/exportRange"
import { parseScriptStructure, type ScriptStructure } from "../utils/scriptStructure"
import { loadEditorUiState } from "../utils/editorUiStorage"
import { useEditorUiCache } from "../hooks/useEditorUiCache"

type ExportPanelProps = {
  structure?: ScriptStructure
  readOnly?: boolean
  project: VNProject
  onExportHeadingsChange: (enabled: boolean) => void
  selection?: ExportSource["selection"]
  indexById?: ExportSource["indexById"]
  getExportSource?: () => ExportSource
  scope?: ExportScope
  onScopeChange?: (scope: ExportScope) => void
}

const TEXT = {
  headings: "导出标题注释",
  includeHeadings: "包含标题",
  includeNotes: "包含备注",
  copyRenpy: "复制 Ren'Py",
  downloadRenpy: "下载 .rpy.txt",
  openPdf: "打开 PDF 阅读稿",
  downloadHtml: "下载 HTML 阅读稿",
  copied: "已复制",
  copyFailed: "复制失败",
  downloaded: "下载已生成",
  previewOpened: "已打开阅读稿预览页。",
  popupBlocked: "浏览器阻止了新窗口，请允许弹出窗口后重试。"
}

function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function ExportPanel({ structure, project, onExportHeadingsChange, readOnly = false,
  selection = null, indexById = new Map(), getExportSource, scope = "all", onScopeChange }: ExportPanelProps) {
  const [includePdfHeadings, setIncludePdfHeadings] = useState(() => loadEditorUiState().includePdfHeadings)
  const [includePdfNotes, setIncludePdfNotes] = useState(() => loadEditorUiState().includePdfNotes)
  useEditorUiCache({ includePdfHeadings, includePdfNotes })
  const [renpyStatus, setRenpyStatus] = useState("")
  const [pdfStatus, setPdfStatus] = useState("")
  const currentStructure = useMemo(() => structure ?? parseScriptStructure(project.lines), [structure, project.lines])
  const structureWarnings = useMemo(() => currentStructure.issues.filter(issue => issue.warning), [currentStructure])
  const bounds = resolveExportBounds({ project, selection, indexById })
  const unavailable = scope === "selection" && !bounds
  const changeScope = (next: ExportScope) => {
    setRenpyStatus("")
    setPdfStatus("")
    onScopeChange?.(next)
  }
  const getTarget = () => resolveExportProject(getExportSource?.() ?? { project, selection, indexById }, scope)
  const printOptions = (target: VNProject) => ({
    includeHeadings: includePdfHeadings, includeNotes: includePdfNotes,
    ...(scope === "selection" ? { documentTitle: selectionPrintTitle(target.title) } : {})
  })

  const buildRenpyOutput = (target = getTarget()) =>
    exportRenpy(target, {
      exportHeadings: target.settings.exportHeadings,
      fragment: scope === "selection",
      includeBlankLinesAroundHeadings: false
    })

  const handleCopyRenpy = async () => {
    try {
      await navigator.clipboard.writeText(buildRenpyOutput())
      setRenpyStatus(TEXT.copied)
    } catch (error) {
      setRenpyStatus(error instanceof Error ? error.message : TEXT.copyFailed)
    }
  }

  const handleDownloadRenpy = () => {
    try {
      const target = getTarget()
      downloadTextFile(
        buildRenpyOutput(target),
        exportFilename(target.title, scope, "renpy"),
        "text/plain;charset=utf-8"
      )
      setRenpyStatus(TEXT.downloaded)
    } catch (error) {
      setRenpyStatus(error instanceof Error ? error.message : "导出失败")
    }
  }

  const handleOpenPdfPreview = () => {
    try {
      const target = getTarget()
      const didOpen = openPrintWindow(target, printOptions(target))
      setPdfStatus(didOpen ? TEXT.previewOpened : TEXT.popupBlocked)
    } catch (error) { setPdfStatus(error instanceof Error ? error.message : "导出失败") }
  }

  const handleDownloadHtmlPreview = () => {
    try {
      const target = getTarget()
      downloadTextFile(
        buildPrintableHtml(target, printOptions(target)),
        exportFilename(target.title, scope, "html"),
        "text/html;charset=utf-8"
      )
      setPdfStatus(TEXT.downloaded)
    } catch (error) { setPdfStatus(error instanceof Error ? error.message : "导出失败") }
  }

  return (
    <div className="export-panel">
      <div className="export-group">
        <div className="panel-form-row"><span className="panel-field-label">导出范围</span>
        <div className="search-scope" role="group" aria-label="导出范围">
          <label><input type="radio" name="export-scope" checked={scope === "all"} onChange={() => changeScope("all")} />全文</label>
          <label><input type="radio" name="export-scope" checked={scope === "selection"} disabled={!bounds} onChange={() => changeScope("selection")} />选区</label>
        </div></div>
        {scope === "selection" && <div className="export-status" role="status">{bounds ? `第 ${bounds.start + 1}–${bounds.end + 1} 行，共 ${bounds.count} 行` : "选区已失效，请重新选择整行范围或切换为全文。"}</div>}
      </div>
      <div className="export-group panel-group">
        <h3 className="panel-group-title">Ren’Py 脚本</h3>
        <label className="panel-field">
          <span className="panel-field-label">{TEXT.headings}</span>
          <input
            type="checkbox"
            disabled={readOnly}
            checked={project.settings.exportHeadings}
            onChange={(event) => onExportHeadingsChange(event.target.checked)}
          />
        </label>

        <div className="panel-actions panel-actions-equal">
          <button type="button" onClick={handleCopyRenpy} disabled={unavailable}>
            {TEXT.copyRenpy}
          </button>
          <button type="button" onClick={handleDownloadRenpy} disabled={unavailable}>
            {TEXT.downloadRenpy}
          </button>
        </div>

        {(renpyStatus || (scope === "all" && structureWarnings.length > 0)) && <div className="export-status" style={{ whiteSpace: "pre-wrap" }}>{renpyStatus}{scope === "all" && structureWarnings.map((issue) => <div key={issue.line}>第 {issue.line} 行：{issue.message}</div>)}</div>}
      </div>

      <div className="export-group panel-group">
        <h3 className="panel-group-title">阅读稿</h3>
        <label className="panel-field">
          <span className="panel-field-label">{TEXT.includeHeadings}</span>
          <input
            type="checkbox"
            checked={includePdfHeadings}
            onChange={(event) => setIncludePdfHeadings(event.target.checked)}
          />
        </label>

        <label className="panel-field">
          <span className="panel-field-label">{TEXT.includeNotes}</span>
          <input
            type="checkbox"
            checked={includePdfNotes}
            onChange={(event) => setIncludePdfNotes(event.target.checked)}
          />
        </label>

        <div className="panel-actions panel-actions-equal">
          <button type="button" onClick={handleOpenPdfPreview} disabled={unavailable}>
            {TEXT.openPdf}
          </button>
          <button type="button" onClick={handleDownloadHtmlPreview} disabled={unavailable}>
            {TEXT.downloadHtml}
          </button>
        </div>

        {pdfStatus && <div className="export-status">{pdfStatus}</div>}
      </div>
    </div>
  )
}
