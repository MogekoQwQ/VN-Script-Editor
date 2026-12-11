import { useRef, type ReactNode } from "react"
import type { LocalProjectLoadResult } from "../utils/projectStorage"

type Props = {
  permissionControls?: ReactNode
  readOnly?: boolean
  recovery: Extract<LocalProjectLoadResult, { kind: "invalid" | "unavailable" }>
  statusText: string
  onBackup: () => void
  onCreate: () => void
  onReset: () => void
  onImport: (file: File) => Promise<void>
}

export function RecoveryPanel({ permissionControls, recovery, statusText, onBackup, onCreate, onReset, onImport, readOnly = false }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  return <main className="recovery-shell">
    <section className="panel recovery-panel" aria-labelledby="recovery-title">
      <h1 id="recovery-title">本地项目恢复失败</h1>
      {permissionControls}
      <p>{recovery.kind === "unavailable"
        ? "无法读取浏览器本地存储。当前已暂停项目写入，请检查浏览器存储权限后重试。"
        : "本地数据已保留，但无法恢复为当前支持的项目。已暂停编辑和自动保存，请先下载原始数据备份。"}</p>
      {recovery.kind === "invalid" && recovery.detail && <p role="alert">{recovery.detail}</p>}
      <p>如需继续，可明确选择新建、导入或示例项目来替换本地数据。替换成功后恢复编辑。</p>
      <div className="panel-actions">
        {recovery.kind === "invalid" && <button type="button" onClick={onBackup}>下载原始数据备份</button>}
        <button type="button" onClick={() => window.location.reload()}>重新尝试恢复</button>
      </div>
      <fieldset disabled={readOnly} className="readonly-controls panel-actions">
        <button type="button" onClick={onCreate}>新建项目并替换</button>
        <button type="button" onClick={() => fileInput.current?.click()}>导入项目并替换</button>
        <button type="button" onClick={onReset}>使用示例项目替换</button>
      </fieldset>
      <input disabled={readOnly} ref={fileInput} className="panel-file-input" type="file" accept=".json,.vns,.vns.json,application/json"
        onChange={async event => {
          const input = event.currentTarget
          const file = input.files?.[0]
          input.value = ""
          if (file) await onImport(file)
        }} />
      <p role="status" aria-live="polite">{statusText}</p>
    </section>
  </main>
}
