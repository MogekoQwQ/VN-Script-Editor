import { useEffect, useMemo, useState } from "react"
import type { ScriptLine } from "../types"
import {
  applySpeakerConfirmation,
  parsePlainTextToLines,
  type HashMatchMode,
  type PlainTextPatternOptions,
  type SpeakerMatchMode
} from "../utils/importPlainText"
import { loadEditorUiState } from "../utils/editorUiStorage"
import { useEditorUiCache } from "../hooks/useEditorUiCache"
import { InfoTooltip } from "./InfoTooltip"
import { PreferenceDetails } from "./PreferenceDetails"

export type PlainTextInsertPayload = { lines: ScriptLine[]; characterIdHints: Record<string, string> }

type PlainTextInsertPanelProps = {
  onInsert: (payload: PlainTextInsertPayload) => boolean
  draft?: ReturnType<typeof usePlainTextInsertDraft>
}

const TEXT = {
  speakerMatch: "\u8BF4\u8BDD\u4EBA\u5339\u914D",
  chineseColon: "中文冒号",
  renpy: "Ren’Py",
  noMatch: "\u4E0D\u5339\u914D",
  hashMatch: "# \u5339\u914D",
  markdownHeading: "Markdown \u6807\u9898",
  noteAndInternalHeading: "备注 + 内部标记",
  extraOptions: "\u989D\u5916\u9009\u9879",
  skipEmptyLines: "\u8DF3\u8FC7\u7A7A\u884C",
  trimLines: "\u53BB\u9664\u9996\u5C3E\u7A7A\u683C",
  speakerConfirmation: "\u8BF4\u8BDD\u4EBA\u786E\u8BA4",
  clear: "\u6E05\u7A7A",
  insert: "\u63D2\u5165\u5230\u811A\u672C",
  empty: "\u6CA1\u6709\u53EF\u63D2\u5165\u7684\u6587\u672C\u3002",
  inserted: "\u5DF2\u63D2\u5165",
  inputLines: "\u8F93\u5165\u884C\u6570",
  importedLines: "\u5C06\u63D2\u5165",
  dialogueLines: "\u53F0\u8BCD\u884C\u6570",
  narrationLines: "\u65C1\u767D\u884C\u6570",
  speakerCount: "\u8BC6\u522B\u5230\u7684\u8BF4\u8BDD\u4EBA\u6570"
}

const speakerOptions: Array<[SpeakerMatchMode, string]> = [
  ["chinese-colon", TEXT.chineseColon], ["renpy", TEXT.renpy], ["none", TEXT.noMatch]
]
const hashOptions: Array<[HashMatchMode, string]> = [
  ["markdown-heading", TEXT.markdownHeading], ["note-and-internal-heading", TEXT.noteAndInternalHeading], ["none", TEXT.noMatch]
]

export function usePlainTextInsertDraft() {
  const [text, setText] = useState("")
  const [options, setOptions] = useState<PlainTextPatternOptions>(() => loadEditorUiState().plainTextOptions)
  useEditorUiCache({ plainTextOptions: options })
  const [excludedSpeakers, setExcludedSpeakers] = useState<Set<string>>(new Set())
  const [statusText, setStatusText] = useState("")
  const provisional = useMemo(() => parsePlainTextToLines(text, options), [text, options])
  const result = useMemo(() => applySpeakerConfirmation(provisional, excludedSpeakers), [provisional, excludedSpeakers])

  useEffect(() => {
    const available = new Set(provisional.speakerCandidates.map((candidate) => candidate.speaker))
    setExcludedSpeakers((current) => new Set([...current].filter((speaker) => available.has(speaker))))
  }, [provisional.speakerCandidates])

  return { text, setText, options, setOptions, excludedSpeakers, setExcludedSpeakers, statusText, setStatusText, provisional, result }
}

function StandalonePlainTextPanel({ onInsert }: PlainTextInsertPanelProps) {
  const draft = usePlainTextInsertDraft()
  return <PlainTextInsertPanel onInsert={onInsert} draft={draft} />
}

export function PlainTextInsertPanel({ onInsert, draft }: PlainTextInsertPanelProps) {
  return draft ? <PlainTextInsertContent onInsert={onInsert} draft={draft} /> : <StandalonePlainTextPanel onInsert={onInsert} />
}

function PlainTextInsertContent({ onInsert, draft }: PlainTextInsertPanelProps & { draft: ReturnType<typeof usePlainTextInsertDraft> }) {
  const { text, setText, options, setOptions, excludedSpeakers, setExcludedSpeakers, statusText, setStatusText, provisional, result } = draft
  const toggleExcluded = (speaker: string, checked: boolean) => setExcludedSpeakers((current) => {
    const next = new Set(current)
    if (checked) next.delete(speaker)
    else next.add(speaker)
    return next
  })

  const insert = () => {
    if (result.lines.length === 0) { setStatusText(TEXT.empty); return }
    if (!onInsert({ lines: result.lines, characterIdHints: result.characterIdHints })) return
    setStatusText(`${TEXT.inserted} ${result.lines.length} \u884C\u3002`)
    setText("")
    setExcludedSpeakers(new Set())
  }

  return <div className="plain-text-insert-panel">
    {provisional.speakerCandidates.length > 0 ? <fieldset className="plain-text-insert-options panel-group"><legend className="panel-group-title">{TEXT.speakerConfirmation}</legend>
      {provisional.speakerCandidates.map((candidate) => <label key={candidate.speaker} className="plain-text-insert-check"><input type="checkbox" checked={!excludedSpeakers.has(candidate.speaker)} onChange={(event) => toggleExcluded(candidate.speaker, event.target.checked)} /><span>{`${candidate.speaker}\uFF08${candidate.count} \u884C\uFF09`}</span></label>)}
    </fieldset> : null}
    <div className="plain-text-insert-preview">
      <div>{TEXT.inputLines}{"\uFF1A"}{result.stats.totalInputLines}</div><div>{TEXT.importedLines}{"\uFF1A"}{result.stats.importedLines}</div>
      <div>{TEXT.dialogueLines}{"\uFF1A"}{result.stats.dialogueLines}</div><div>{TEXT.narrationLines}{"\uFF1A"}{result.stats.narrationLines}</div>
      <div>{TEXT.speakerCount}{"\uFF1A"}{result.stats.speakerCount}</div>
    </div>
    <textarea className="plain-text-insert-textarea" aria-label="待插入的纯文本" placeholder="请输入文本" value={text} rows={7} onChange={(event) => { setText(event.target.value); setStatusText("") }} />
    <div className="panel-actions"><button type="button" onClick={insert} disabled={result.lines.length === 0}>{TEXT.insert}</button><button type="button" onClick={() => { setText(""); setStatusText(""); setExcludedSpeakers(new Set()) }}>{TEXT.clear}</button></div>
    <div className="plain-text-insert-status panel-hint" role="status">{statusText || (result.lines.length === 0 ? TEXT.empty : "")}</div>
    <PreferenceDetails className="plain-text-match-settings" preference="plainTextSettingsExpanded" title="匹配设置">
      <div className="plain-text-match-body">
        <fieldset className="plain-text-insert-options panel-group"><legend className="panel-group-title">{TEXT.speakerMatch}</legend>
          {speakerOptions.map(([value, label]) => <div key={value} className="plain-text-option">
            <label className="plain-text-insert-check"><input type="radio" name="speaker-match" checked={options.speakerMatch === value} onChange={() => setOptions((current) => ({ ...current, speakerMatch: value }))} /><span>{label}</span></label>
            {value !== "none" && <InfoTooltip label={`${label}格式示例`} text={value === "chinese-colon" ? "格式示例：A：B（说话人：正文）" : '格式示例：A "B" / "A" "B" / "B"。分别表示角色台词、带引号的角色名台词和旁白。'} />}
          </div>)}
        </fieldset>
        <fieldset className="plain-text-insert-options panel-group"><legend className="panel-group-title">{TEXT.hashMatch}</legend>
          {hashOptions.map(([value, label]) => <label key={value} className="plain-text-insert-check"><input type="radio" name="hash-match" checked={options.hashMatch === value} onChange={() => setOptions((current) => ({ ...current, hashMatch: value }))} /><span>{label}</span></label>)}
        </fieldset>
        <fieldset className="plain-text-insert-options panel-group"><legend className="panel-group-title">{TEXT.extraOptions}</legend>
          <label className="plain-text-insert-check"><input type="checkbox" checked={options.skipEmptyLines} onChange={(event) => setOptions((current) => ({ ...current, skipEmptyLines: event.target.checked }))} /><span>{TEXT.skipEmptyLines}</span></label>
          <label className="plain-text-insert-check"><input type="checkbox" checked={options.trimLines} onChange={(event) => setOptions((current) => ({ ...current, trimLines: event.target.checked }))} /><span>{TEXT.trimLines}</span></label>
        </fieldset>
      </div>
    </PreferenceDetails>
  </div>
}
