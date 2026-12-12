import { type KeyboardEvent, type Ref } from "react"
import { DEFAULT_SEARCH_OPTIONS, type SearchOptions, type SearchScope } from "../utils/search"

type SearchReplacePanelProps = {
  readOnly?: boolean
  searchScope: SearchScope
  searchOptions?: SearchOptions
  onSearchOptionsChange?: (options: SearchOptions) => void
  onSearchScopeChange: (scope: SearchScope) => void
  searchQuery: string
  replaceValue: string
  matchCount: number
  currentMatchIndex: number
  statusText: string
  searchInputRef?: Ref<HTMLInputElement>
  onSearchQueryChange: (value: string) => void
  onReplaceValueChange: (value: string) => void
  onPreviousMatch: () => void
  onNextMatch: () => void
  onReplaceCurrent: () => void
  onReplaceAll: () => void
  onFocusChange: (focused: boolean) => void
}

const TEXT = {
  find: "\u67e5\u627e",
  replace: "\u66ff\u6362",
  previous: "\u4e0a\u4e00\u4e2a",
  next: "\u4e0b\u4e00\u4e2a",
  replaceCurrent: "\u66ff\u6362\u5f53\u524d",
  replaceAll: "\u5168\u90e8\u66ff\u6362",
  countEmpty: "0 / 0"
}

export function SearchReplacePanel({
  readOnly = false,
  searchScope,
  searchOptions = DEFAULT_SEARCH_OPTIONS,
  onSearchOptionsChange,
  onSearchScopeChange,
  searchQuery,
  replaceValue,
  matchCount,
  currentMatchIndex,
  statusText,
  searchInputRef,
  onSearchQueryChange,
  onReplaceValueChange,
  onPreviousMatch,
  onNextMatch,
  onReplaceCurrent,
  onReplaceAll,
  onFocusChange
}: SearchReplacePanelProps) {
  const hasMatches = matchCount > 0
  const canReplace = searchQuery !== "" && hasMatches
  const counterText = hasMatches
    ? `${currentMatchIndex + 1} / ${matchCount}`
    : TEXT.countEmpty

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === "Enter") {
      event.preventDefault()

      if (event.shiftKey) {
        onPreviousMatch()
      } else {
        onNextMatch()
      }
    }

    if (event.key === "Escape") {
      event.currentTarget.blur()
    }
  }

  const handleReplaceKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === "Enter") {
      event.preventDefault()
      onReplaceCurrent()
    }

    if (event.key === "Escape") {
      event.currentTarget.blur()
    }
  }

  return (
    <div
      className="search-panel"
      onFocusCapture={() => onFocusChange(true)}
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget as Node | null

        if (nextTarget && event.currentTarget.contains(nextTarget)) {
          return
        }

        onFocusChange(false)
      }}
    >
      <div className="panel-form-row"><span className="panel-field-label">查找范围</span>
      <div className="search-scope" role="group" aria-label="查找范围">
        <label><input type="checkbox" checked={searchScope.speaker} onChange={(event) => onSearchScopeChange({ ...searchScope, speaker: event.target.checked })} />说话人</label>
        <label><input type="checkbox" checked={searchScope.content} onChange={(event) => onSearchScopeChange({ ...searchScope, content: event.target.checked })} />内容</label>
      </div></div>
      <div className="panel-form-row"><span className="panel-field-label">匹配选项</span>
      <div className="search-scope" role="group" aria-label="匹配选项">
        <label><input type="checkbox" checked={searchOptions.fullMatch} onChange={event => onSearchOptionsChange?.({ ...searchOptions, fullMatch: event.target.checked })} />完整匹配</label>
        <label><input type="checkbox" checked={searchOptions.caseSensitive} onChange={event => onSearchOptionsChange?.({ ...searchOptions, caseSensitive: event.target.checked })} />区分大小写</label>
      </div></div>
      <div className="panel-field search-input-row panel-form-row">
        <span className="panel-field-label">{TEXT.find}</span>
        <input
          ref={searchInputRef}
          type="text"
          aria-label="查找"
          value={searchQuery}
          onChange={(event) => onSearchQueryChange(event.target.value)}
          onKeyDown={handleSearchKeyDown}
        />
      </div>

      <div className="panel-actions search-actions panel-content-column">
        <button type="button" onClick={onPreviousMatch} disabled={!hasMatches}>
          {TEXT.previous}
        </button>
        <button type="button" onClick={onNextMatch} disabled={!hasMatches}>
          {TEXT.next}
        </button>
        <span className="search-match-count">{counterText}</span>
      </div>

      <div className="panel-field search-input-row panel-form-row">
        <span className="panel-field-label">{TEXT.replace}</span>
        <input
          type="text"
          aria-label="替换"
          value={replaceValue}
          onChange={(event) => onReplaceValueChange(event.target.value)}
          onKeyDown={handleReplaceKeyDown}
        />
      </div>

      <div className="panel-actions panel-actions-equal panel-content-column">
        <button type="button" onClick={onReplaceCurrent} disabled={readOnly || !canReplace}>
          {TEXT.replaceCurrent}
        </button>
        <button type="button" onClick={onReplaceAll} disabled={readOnly || !canReplace}>
          {TEXT.replaceAll}
        </button>
      </div>

      {statusText && <div className="export-status">{statusText}</div>}
    </div>
  )
}
