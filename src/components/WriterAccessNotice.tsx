import type { WriterState } from "../utils/singleWriter"
import { InfoTooltip } from "./InfoTooltip"

type Props = { state: WriterState; externalChanged: boolean }

export function writerSaveStatusText(state: WriterState): string {
  if (state === "checking") return "正在检查保存状态"
  return state === "conflict" ? "写入冲突" : "只读模式"
}

function writerNoticeText(state: WriterState, externalChanged: boolean): string | null {
  if (state === "writer" || state === "checking") return null
  if (state === "readonly") return "项目正在其他窗口中编辑，请关闭该窗口后重试。"
  if (state === "unavailable") return "当前浏览器无法启用写入保护，项目已以只读模式打开。请使用支持 Web Locks 的桌面 Chromium，并通过 HTTPS 或 localhost 访问。"
  if (state === "conflict") return externalChanged
    ? "写入冲突：检测到本地项目发生外部变化，已停止编辑和自动保存。当前窗口内容保留，请先导出项目备份，再刷新页面重试。"
    : "写入冲突：退出前保存失败，已停止编辑和自动保存。当前窗口内容保留，请先导出项目备份，再刷新页面重试。"
  return "项目暂时只读，自动保存已暂停。返回此窗口或刷新页面后重试。"
}

export function WriterAccessNotice({ state, externalChanged }: Props) {
  const text = writerNoticeText(state, externalChanged)
  return text ? <p className={`panel-hint save-access-notice ${state === "conflict" || state === "unavailable" ? "save-error-text" : ""}`}
    role={state === "conflict" || state === "unavailable" ? "alert" : "status"}>{text}</p> : null
}

export type SaveAttention = { text: string; severity: "info" | "error" }

export function getSaveAttention(state: WriterState, externalChanged: boolean, hasFailure: boolean): SaveAttention | null {
  if (state === "writer" && hasFailure) return { text: "本地保存失败，最新修改尚未保存。请在保存面板重试或导出备份。", severity: "error" }
  if ((state === "writer" && !externalChanged) || state === "checking") return null
  const text = writerNoticeText(state, externalChanged) ?? "本地保存已更新，请刷新页面后重试。"
  return { text, severity: state === "conflict" || state === "unavailable" ? "error" : "info" }
}

export function SaveAttentionIndicator({ attention }: { attention: SaveAttention | null }) {
  return attention ? <InfoTooltip label={attention.text} text={attention.text}
    buttonProps={{ className: `info-tooltip-trigger save-attention is-${attention.severity}` }}>!</InfoTooltip> : null
}
