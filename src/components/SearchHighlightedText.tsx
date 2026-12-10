import { useEffect, useLayoutEffect, useRef } from "react"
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
  // Splitting shaped text with mark changes wrapping in Chromium at some widths.
  // Without paint-only highlights keep text intact; navigation/count/replacement remain available.
  return <>{text}</>
}
