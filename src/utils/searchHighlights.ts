import type { SearchMatch } from "./search"

export const SEARCH_HIGHLIGHT_NAME = "vn-search-text"

export function supportsSearchHighlights(): boolean {
  return typeof Highlight !== "undefined" && typeof CSS !== "undefined" && Boolean(CSS.highlights)
}

export function addSearchHighlights(node: Text, matches: Pick<SearchMatch, "start" | "end">[]): () => void {
  if (!supportsSearchHighlights() || matches.length === 0) return () => {}
  const ranges = matches.flatMap(({ start, end }) => {
    if (start < 0 || end <= start || end > node.length) return []
    const range = node.ownerDocument.createRange()
    range.setStart(node, start)
    range.setEnd(node, end)
    return [range]
  })
  if (ranges.length === 0) return () => {}
  const registry = CSS.highlights
  const highlight = registry.get(SEARCH_HIGHLIGHT_NAME) ?? new Highlight()
  ranges.forEach((range) => highlight.add(range))
  registry.set(SEARCH_HIGHLIGHT_NAME, highlight)
  return () => {
    ranges.forEach((range) => highlight.delete(range))
    if (highlight.size === 0 && registry.get(SEARCH_HIGHLIGHT_NAME) === highlight) registry.delete(SEARCH_HIGHLIGHT_NAME)
  }
}
