import type { ScriptLine } from "../types"

export type SearchMatch = { lineId: string; field: "speaker" | "content"; start: number; end: number }
export type SearchScope = { speaker: boolean; content: boolean }
export type SearchOptions = { fullMatch: boolean; caseSensitive: boolean }
export const DEFAULT_SEARCH_SCOPE: SearchScope = { speaker: true, content: true }
export const DEFAULT_SEARCH_OPTIONS: SearchOptions = { fullMatch: false, caseSensitive: false }

function literalPattern(query: string, options: SearchOptions) {
  // RegExp is only an implementation detail: every query metacharacter is escaped.
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return new RegExp(literal, options.caseSensitive ? "gu" : "giu")
}

function ranges(value: string, pattern: RegExp, fullMatch: boolean): Array<{ start: number; end: number }> {
  pattern.lastIndex = 0
  const result: Array<{ start: number; end: number }> = []
  let match: RegExpExecArray | null
  while ((match = pattern.exec(value)) !== null) {
    const end = match.index + match[0].length
    // Do not use $, which can also match before a trailing newline.
    if (!fullMatch || (match.index === 0 && end === value.length)) result.push({ start: match.index, end })
    if (fullMatch) break
  }
  return result
}

export function findTextMatches(value: string, query: string, options: SearchOptions = DEFAULT_SEARCH_OPTIONS) {
  return query ? ranges(value, literalPattern(query, options), options.fullMatch) : []
}

export function replaceAllOccurrences(value: string, query: string, replacement: string, options: SearchOptions = DEFAULT_SEARCH_OPTIONS) {
  const matches = findTextMatches(value, query, options)
  let cursor = 0, next = ""
  for (const match of matches) {
    next += value.slice(cursor, match.start) + replacement
    cursor = match.end
  }
  return { value: matches.length ? next + value.slice(cursor) : value, count: matches.length }
}

export function findMatches(lines: ScriptLine[], query: string, scope: SearchScope = DEFAULT_SEARCH_SCOPE, options: SearchOptions = DEFAULT_SEARCH_OPTIONS): SearchMatch[] {
  if (!query) return []
  const pattern = literalPattern(query, options)
  return lines.flatMap(line => (["speaker", "content"] as const).flatMap(field => scope[field]
    ? ranges(line[field], pattern, options.fullMatch).map(match => ({ lineId: line.id, field, ...match })) : []))
}
