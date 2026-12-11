type Props = { onShowSave: () => void }

// Outside collapsible panels; never takes focus from the active editing field.
export function AutosaveFailureNotice({ onShowSave }: Props) {
  const text = "本地保存失败，最新修改尚未保存。请重试或导出备份。"
  return <div className="workspace-notice is-error" role="alert">
    <span title={text}>{text}</span><button type="button" onClick={onShowSave}>查看保存</button>
  </div>
}
