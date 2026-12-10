import type { WriterState } from "../utils/singleWriter"

type Props = {
  state: WriterState
  externalChanged: boolean
  onAcquire: () => void
  onReload: () => void
  onRelease: () => void
  onExport: () => void
}
export function WriterAccessNotice({ state, externalChanged, onAcquire, onReload, onRelease, onExport }: Props) {
  const messages: Record<WriterState, string> = {
    checking: "正在确认本地项目写入权限，当前只读。",
    writer: "当前窗口持有项目写入权。",
    readonly: "本窗口只读。其他窗口可能正在编辑，可阅读、查找及导出当前版本。",
    unavailable: "无法使用独占写入锁，本窗口只读。请使用支持 Web Locks 的桌面 Chromium 和 HTTPS 或 localhost。",
    conflict: externalChanged
      ? "检测到本地项目发生外部变化，已暂停编辑和保存。当前窗口内容保留，请先导出备份。"
      : "退出前保存失败，已暂停编辑和保存。当前窗口内容保留，请先导出备份。",
    paused: "项目写入已暂停，恢复时将重新读取最新保存。"
  }
  return <aside className="writer-access-notice" role={state === "conflict" ? "alert" : "status"}>
    <p>{messages[state]}</p>
    {externalChanged && state !== "conflict" && <p>本地保存已更新，本窗口仍显示此前载入的版本。</p>}
    <div className="panel-actions">
      {state === "writer" ? <button type="button" onClick={onRelease}>保存并释放编辑权</button> : <>
        <button type="button" disabled={state === "checking"} onClick={onAcquire}>重新读取并申请编辑权</button>
        <button type="button" onClick={onReload}>重新读取最新保存</button>
      </>}
      {state === "conflict" && <button type="button" onClick={onExport}>导出当前窗口备份</button>}
    </div>
  </aside>
}
