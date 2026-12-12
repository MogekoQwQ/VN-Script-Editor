import type { WriterState } from "../utils/singleWriter"
import { InfoTooltip } from "./InfoTooltip"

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
  const labels: Record<WriterState, string> = { checking: "确认中", writer: "持有写入权", readonly: "只读", unavailable: "不可用（只读）", conflict: "写入冲突（只读）", paused: "已暂停（只读）" }
  return <div className="writer-access-controls">
    <div className="stats-row"><span className="save-status-label">编辑权限</span><strong className="stats-value" role="status">{labels[state]}</strong></div>
    {(state === "conflict" || state === "unavailable") && <p className="panel-hint" role="alert">{messages[state]}</p>}
    {externalChanged && state !== "conflict" && <p className="panel-hint">本地保存已更新，本窗口仍显示此前载入的版本。</p>}
    <div className="panel-actions">
      {state === "writer" ? <span className="permission-action"><button type="button" onClick={onRelease}>保存并释放编辑权</button><InfoTooltip label="关于保存并释放编辑权" text="保存当前项目并释放编辑权限，使其他窗口能够取得编辑权限。释放后，当前窗口将进入只读状态。" /></span> : <>
        <button type="button" disabled={state === "checking"} onClick={onAcquire}>重新读取并申请编辑权</button>
        <button type="button" onClick={onReload}>重新读取最新保存</button>
      </>}
      {state === "conflict" && <button type="button" onClick={onExport}>导出当前窗口备份</button>}
    </div>
  </div>
}

export type SaveAttention = { text: string; severity: "info" | "error" }

export function getSaveAttention(state: WriterState, externalChanged: boolean, hasFailure: boolean): SaveAttention | null {
  if (state === "writer" && hasFailure) return { text: "本地保存失败，最新修改尚未保存。请在保存面板重试或导出备份。", severity: "error" }
  if ((state === "writer" && !externalChanged) || state === "checking") return null
  const text = state === "conflict" ? "写入冲突：编辑与保存已暂停，请在保存面板备份当前窗口。"
    : state === "unavailable" ? "编辑权限不可用，当前只读。请在保存面板查看详情。"
    : externalChanged ? "本地保存已更新，当前窗口仍显示旧版本。请在保存面板重新读取。"
    : state === "paused" ? "编辑权限已暂停，当前只读。" : "当前窗口只读，自动保存已暂停。"
  return { text, severity: state === "conflict" || state === "unavailable" ? "error" : "info" }
}

export function SaveAttentionIndicator({ attention }: { attention: SaveAttention | null }) {
  return attention ? <InfoTooltip label={attention.text} text={attention.text}
    buttonProps={{ className: `info-tooltip-trigger save-attention is-${attention.severity}` }}>!</InfoTooltip> : null
}
