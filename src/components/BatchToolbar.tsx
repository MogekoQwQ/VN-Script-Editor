type BatchToolbarProps = {
  readOnly?: boolean
  hidden?: boolean
  notice?: string
  onSelectChapter?: () => void
  chapterEmpty?: boolean
  focusedCount: number
  onCopy: () => void
  onCut: () => void
  onPasteBelow: () => void
  onDelete: () => void
}

export function BatchToolbar({ readOnly = false, hidden, notice, onSelectChapter, chapterEmpty, focusedCount, onCopy, onCut, onPasteBelow, onDelete }: BatchToolbarProps) {
  return (
    <div className="batch-toolbar" style={{ visibility: hidden || focusedCount === 0 ? "hidden" : "visible" }} aria-hidden={hidden || focusedCount === 0} onPointerDown={(event) => event.preventDefault()}>
      <span className="batch-toolbar-summary">
        {focusedCount === 1 ? "\u5f53\u524d\u884c" : `\u5df2\u9009\u4e2d ${focusedCount} \u884c`}
        {notice ? <span className="fold-notice" role="status">{notice}</span> : null}
      </span>
      <div className="batch-toolbar-actions">
        {onSelectChapter ? <button type="button" tabIndex={-1} disabled={chapterEmpty} onClick={onSelectChapter}>选中章节内容</button> : null}
        <button type="button" tabIndex={-1} disabled={readOnly} onClick={onCut}>{"\u526a\u5207"}</button>
        <button type="button" tabIndex={-1} onClick={onCopy}>{"\u590d\u5236"}</button>
        <button type="button" tabIndex={-1} disabled={readOnly} onClick={onPasteBelow}>粘贴</button>
        <button type="button" tabIndex={-1} disabled={readOnly} onClick={onDelete}>{"\u5220\u9664"}</button>
      </div>
    </div>
  )
}
