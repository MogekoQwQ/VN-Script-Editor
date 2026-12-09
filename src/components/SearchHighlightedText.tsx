import { Fragment, useEffect, useLayoutEffect, useRef } from "react"
import type { SearchMatch } from "../utils/search"
import { addSearchHighlights, supportsSearchHighlights } from "../utils/searchHighlights"

const usePaintEffect = typeof window === "undefined" ? useEffect : useLayoutEffect

export function SearchHighlightedText({ text, matches, field }: {
  text: string
  matches: SearchMatch[]
  field: SearchMatch["field"]
}) {
  const textRef = useRef<HTMLSpanElement>(null)
  const paintOnly = supportsSearchHighlights()
  usePaintEffect(() => {
    const node = textRef.current?.firstChild
    if (!paintOnly || !node || node.nodeType !== 3) return
    return addSearchHighlights(node as Text, matches.filter((match) => match.field === field))
  }, [paintOnly, text, matches, field])
  // Painting ranges leaves the text node intact, including its shaping and wrapping.
  if (paintOnly) return <span ref={textRef}>{text}</span>
  const ranges = matches.filter((match) => match.field === field)
  if (ranges.length === 0) return <>{text}</>
  let offset = 0
  return <>{ranges.map((match) => {
    const before = text.slice(offset, match.start)
    offset = match.end
    return <Fragment key={match.start}>{before}<mark className="search-text-highlight">{text.slice(match.start, match.end)}</mark></Fragment>
  })}{text.slice(offset)}</>
}
