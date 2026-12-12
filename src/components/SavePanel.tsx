import { useRef, type ChangeEvent, type ReactNode } from "react"
import { AutosaveFailureNotice } from "./AutosaveFailureNotice"

type SavePanelProps = {
  saveNotice?: ReactNode
  readOnly?: boolean
  projectTitle: string
  statusText: string
  operationStatusText: string
  canRetrySave: boolean
  onRetrySave: () => void
  onProjectTitleChange: (title: string) => void
  onExportProjectFile: () => void
  onImportProjectFile: (file: File) => void | Promise<void>
  onCreateBlankProject: () => void
  onResetToDefaultProject: () => void
}

const TEXT = {
  projectName: "\u9879\u76EE\u540D\u79F0",
  status: "\u4fdd\u5b58\u72b6\u6001",
  export: "导出项目",
  import: "导入项目",
  blank: "新建项目",
  reset: "重置示例"
}

export function SavePanel({
  saveNotice,
  readOnly = false,
  projectTitle,
  statusText,
  operationStatusText,
  canRetrySave,
  onRetrySave,
  onProjectTitleChange,
  onExportProjectFile,
  onImportProjectFile,
  onCreateBlankProject,
  onResetToDefaultProject
}: SavePanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    event.currentTarget.value = ""
    await onImportProjectFile(file)
  }

  return (
    <div className="save-panel">
      <label className="panel-field">
        <span className="panel-field-label">{TEXT.projectName}</span>
        <input disabled={readOnly} type="text" value={projectTitle} onChange={(event) => onProjectTitleChange(event.target.value)} />
      </label>
      <div className="stats-list">
        <div className="stats-row">
          <span className="save-status-label">{TEXT.status}</span>
          <strong role="status" aria-live="polite" className="stats-value save-status-text">{statusText}</strong>
        </div>
      </div>

      {saveNotice}
      {!readOnly && canRetrySave && <AutosaveFailureNotice />}
      {operationStatusText && <p className="panel-hint save-operation-text" role="status">{operationStatusText}</p>}
      {!readOnly && canRetrySave && <div className="panel-actions"><button type="button" onClick={onRetrySave}>重试本地保存</button></div>}
      <div className="panel-actions panel-actions-equal">
        <button type="button" onClick={onExportProjectFile}>
          {TEXT.export}
        </button>
        <button type="button" disabled={readOnly} onClick={() => fileInputRef.current?.click()}>
          {TEXT.import}
        </button>
        <button type="button" disabled={readOnly} onClick={onCreateBlankProject}>
          {TEXT.blank}
        </button>
        <button type="button" disabled={readOnly} onClick={onResetToDefaultProject}>
          {TEXT.reset}
        </button>
      </div>

      <input
        ref={fileInputRef}
        className="panel-file-input"
        disabled={readOnly}
        type="file"
        accept=".json,.vns,.vns.json,application/json"
        onChange={handleFileChange}
      />
    </div>
  )
}
