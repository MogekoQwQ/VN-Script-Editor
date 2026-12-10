type Props = { onRetry: () => void; onExport: () => void }

// Outside collapsible panels; never takes focus from the active editing field.
export function AutosaveFailureNotice({ onRetry, onExport }: Props) {
  return <aside className="autosave-failure-notice" role="alert">
    <p>本地保存失败，最新修改尚未保存。可重试或导出项目备份。</p>
    <div className="panel-actions">
      <button type="button" onClick={onRetry}>重试保存</button>
      <button type="button" onClick={onExport}>导出项目备份</button>
    </div>
  </aside>
}
