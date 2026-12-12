// Detailed feedback belongs to SavePanel; its title/toolbar indicator remains visible when collapsed.
export function AutosaveFailureNotice() {
  const text = "本地保存失败，最新修改尚未保存。请重试或导出备份。"
  return <p className="panel-hint save-error-text" role="alert">{text}</p>
}
