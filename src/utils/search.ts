import type { ScriptLine } from "../types"

export type SearchMatch = {
  lineId: string
  field: "speaker" | "content"
  start: number
  end: number
}

export type SearchScope = { speaker: boolean; content: boolean }
export const DEFAULT_SEARCH_SCOPE: SearchScope = { speaker: true, content: true }

function collectMatches(
  lineId: string,
  field: "speaker" | "content",
  value: string,
  query: string
) {
  if (!query) {
    return []
  }

  const matches: SearchMatch[] = []
  const lowerValue = value.toLowerCase()
  const lowerQuery = query.toLowerCase()
  let searchFrom = 0

  while (searchFrom <= lowerValue.length - lowerQuery.length) {
    const matchIndex = lowerValue.indexOf(lowerQuery, searchFrom)

    if (matchIndex < 0) {
      break
    }

    matches.push({
      lineId,
      field,
      start: matchIndex,
      end: matchIndex + query.length
    })

    searchFrom = matchIndex + query.length
  }

  return matches
}

export function findMatches(lines: ScriptLine[], query: string, scope: SearchScope = DEFAULT_SEARCH_SCOPE): SearchMatch[] {
  if (!query) {
    return []
  }

  return lines.flatMap((line) => [
    ...(scope.speaker ? collectMatches(line.id, "speaker", line.speaker, query) : []),
    ...(scope.content ? collectMatches(line.id, "content", line.content, query) : [])
  ])
}
