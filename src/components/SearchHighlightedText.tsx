import { Fragment } from "react"
import type { SearchMatch } from "../utils/search"

export function SearchHighlightedText({ text, matches, field }: {
  text: string
  matches: SearchMatch[]
  field: SearchMatch["field"]
}) {
  const ranges = matches.filter((match) => match.field === field)
  if (ranges.length === 0) return <>{text}</>
  let offset = 0
  return <>{ranges.map((match) => {
    const before = text.slice(offset, match.start)
    offset = match.end
    return <Fragment key={match.start}>{before}<mark className="search-text-highlight">{text.slice(match.start, match.end)}</mark></Fragment>
  })}{text.slice(offset)}</>
}
