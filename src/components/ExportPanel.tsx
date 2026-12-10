import { useMemo, useState } from "react"
import type { VNProject } from "../types"
import { buildPrintableHtml, openPrintWindow } from "../utils/exportPdfHtml"
import { exportRenpy } from "../utils/exportRenpy"
import { sanitizeFilenamePart } from "../utils/filenames"
import { parseScriptStructure, type ScriptStructure } from "../utils/scriptStructure"
import { loadEditorUiState } from "../utils/editorUiStorage"
import { useEditorUiCache } from "../hooks/useEditorUiCache"

type ExportPanelProps = {
  structure?: ScriptStructure
  readOnly?: boolean
  project: VNProject
  onExportHeadingsChange: (enabled: boolean) => void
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

function buildDownloadName(title: string, suffix: string) {
  return `${sanitizeFilenamePart(title)}${suffix}`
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

export function ExportPanel({ structure, project, onExportHeadingsChange, readOnly = false }: ExportPanelProps) {
  const [includePdfHeadings, setIncludePdfHeadings] = useState(() => loadEditorUiState().includePdfHeadings)
  const [includePdfNotes, setIncludePdfNotes] = useState(() => loadEditorUiState().includePdfNotes)
  useEditorUiCache({ includePdfHeadings, includePdfNotes })
  const [renpyStatus, setRenpyStatus] = useState("")
  const [pdfStatus, setPdfStatus] = useState("")
  const currentStructure = useMemo(() => structure ?? parseScriptStructure(project.lines), [structure, project.lines])
  const structureWarnings = useMemo(() => currentStructure.issues.filter(issue => issue.warning), [currentStructure])

  const buildRenpyOutput = () =>
    exportRenpy(project, {
      exportHeadings: project.settings.exportHeadings,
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
    downloadTextFile(
      buildRenpyOutput(),
      buildDownloadName(project.title, ".rpy.txt"),
      "text/plain;charset=utf-8"
    )
    setRenpyStatus(TEXT.downloaded)
    } catch (error) {
      setRenpyStatus(error instanceof Error ? error.message : "导出失败")
    }
  }

  const handleOpenPdfPreview = () => {
    const didOpen = openPrintWindow(project, {
      includeHeadings: includePdfHeadings,
      includeNotes: includePdfNotes
    })

    setPdfStatus(didOpen ? TEXT.previewOpened : TEXT.popupBlocked)
  }

  const handleDownloadHtmlPreview = () => {
    downloadTextFile(
      buildPrintableHtml(project, {
        includeHeadings: includePdfHeadings,
        includeNotes: includePdfNotes
      }),
      buildDownloadName(project.title, ".preview.html"),
      "text/html;charset=utf-8"
    )
    setPdfStatus(TEXT.downloaded)
  }

  return (
    <div className="export-panel">
      <div className="export-group">
        <label className="panel-field">
          <span className="panel-field-label">{TEXT.headings}</span>
          <input
            type="checkbox"
            disabled={readOnly}
            checked={project.settings.exportHeadings}
            onChange={(event) => onExportHeadingsChange(event.target.checked)}
          />
        </label>

        <div className="panel-actions">
          <button type="button" onClick={handleCopyRenpy}>
            {TEXT.copyRenpy}
          </button>
          <button type="button" onClick={handleDownloadRenpy}>
            {TEXT.downloadRenpy}
          </button>
        </div>

        <div className="export-status" style={{ whiteSpace: "pre-wrap" }}>{renpyStatus || " "}{structureWarnings.map((issue) => <div key={issue.line}>第 {issue.line} 行：{issue.message}</div>)}</div>
      </div>

      <div className="export-group">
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

        <div className="panel-actions">
          <button type="button" onClick={handleOpenPdfPreview}>
            {TEXT.openPdf}
          </button>
          <button type="button" onClick={handleDownloadHtmlPreview}>
            {TEXT.downloadHtml}
          </button>
        </div>

        <div className="export-status">{pdfStatus || " "}</div>
      </div>
    </div>
  )
}
