import { resolveLineBounds } from "./lineRange"
import type { ScriptLine, VNProject } from "../types"
import type { LineRangeSelection } from "./lineOperations"
import { isNarrationSpeaker, isRoleSpeaker } from "./lineTypes"

export type ProjectStats = {
  totalChars: number
  bodyChars: number
  totalLines: number
  bodyLines: number
}

function countContentChars(content: string) {
  return content.replace(/\s+/g, "").length
}

export type CharacterStats = { chars: number; lines: number }
export type StatsSnapshot = { total: ProjectStats; characters: ReadonlyMap<string, CharacterStats> }
export type RangeStats = { label: string; stats: ProjectStats }
const emptyStats = (): ProjectStats => ({ totalChars: 0, bodyChars: 0, totalLines: 0, bodyLines: 0 })
const keys = ["totalChars", "bodyChars", "totalLines", "bodyLines"] as const
type LineStats = { speaker: string | null; stats: ProjectStats }

// Cache text counts by immutable row identity; the numeric index supports cheap range queries.
export class ProjectStatsIndex {
  private source: ScriptLine[] | null = null
  private cache = new WeakMap<ScriptLine, LineStats>()
  private rows: LineStats[] = []
  private tree = new Float64Array(0)
  private characters = new Map<string, CharacterStats>()
  private total = emptyStats()
  private snapshot: StatsSnapshot = { total: emptyStats(), characters: new Map() }
  lastRecountedLines = 0

  private count(line: ScriptLine, previous?: LineStats, previousLine?: ScriptLine): LineStats {
    const cached = this.cache.get(line)
    if (cached) return cached
    const chars = previous && previousLine?.content === line.content
      ? previous.stats.totalChars : (this.lastRecountedLines++, countContentChars(line.content))
    const speaker = line.speaker.trim()
    const role = isRoleSpeaker(speaker)
    const body = role || isNarrationSpeaker(speaker)
    const record = { speaker: role ? speaker : null, stats: { totalChars: chars, bodyChars: body ? chars : 0, totalLines: 1, bodyLines: body ? 1 : 0 } }
    this.cache.set(line, record)
    return record
  }

  private add(index: number, row: LineStats, sign: number) {
    for (const key of keys) this.total[key] += sign * row.stats[key]
    if (row.speaker !== null) {
      const before = this.characters.get(row.speaker) ?? { chars: 0, lines: 0 }
      const next = { chars: before.chars + sign * row.stats.totalChars, lines: before.lines + sign }
      if (next.lines === 0) this.characters.delete(row.speaker)
      else this.characters.set(row.speaker, next)
    }
    for (let position = index + 1; position <= this.rows.length; position += position & -position) {
      keys.forEach((key, field) => { this.tree[position * 4 + field] += sign * row.stats[key] })
    }
  }

  update(lines: ScriptLine[]): StatsSnapshot {
    this.lastRecountedLines = 0
    if (lines === this.source) return this.snapshot
    const sameOrder = this.source?.length === lines.length && lines.every((line, index) => line.id === this.source![index].id)
    if (sameOrder) {
      lines.forEach((line, index) => {
        if (line === this.source![index]) return
        const before = this.rows[index]
        const after = this.count(line, before, this.source![index])
        this.add(index, before, -1)
        this.rows[index] = after
        this.add(index, after, 1)
      })
    } else {
      this.rows = lines.map((line) => this.count(line))
      this.tree = new Float64Array((lines.length + 1) * 4)
      this.total = emptyStats()
      this.characters = new Map()
      this.rows.forEach((row, index) => this.add(index, row, 1))
    }
    this.source = lines
    this.snapshot = { total: { ...this.total }, characters: new Map(this.characters) }
    return this.snapshot
  }

  range(start: number, end: number): ProjectStats {
    const result = emptyStats()
    const sum = (limit: number, sign: number) => {
      for (let position = limit; position > 0; position -= position & -position) {
        keys.forEach((key, field) => { result[key] += sign * this.tree[position * 4 + field] })
      }
    }
    sum(Math.min(this.rows.length, end + 1), 1)
    sum(Math.max(0, start), -1)
    return result
  }
}

export function getStatisticsRange(lines: ScriptLine[], selection: LineRangeSelection | null, indexes?: ReadonlyMap<string, number>) {
  if (indexes) {
    const bounds = resolveLineBounds(indexes, selection)
    return bounds && bounds.count > 1 ? { start: bounds.start, end: bounds.end, label: "选区统计" } : null
  }
  if (!selection) return null
  const anchor = lines.findIndex((line) => line.id === selection.anchorLineId)
  const focus = lines.findIndex((line) => line.id === selection.focusLineId)
  if (anchor < 0 || focus < 0) return null
  if (anchor === focus) return null
  return { start: Math.min(anchor, focus), end: Math.max(anchor, focus), label: "选区统计" }
}

export function calculateStats(project: VNProject): ProjectStats {
  return project.lines.reduce<ProjectStats>(
    (stats, line) => {
      const speaker = line.speaker.trim()
      const charCount = countContentChars(line.content)

      stats.totalChars += charCount
      stats.totalLines += 1

      if (isNarrationSpeaker(speaker) || isRoleSpeaker(speaker)) {
        stats.bodyChars += charCount
        stats.bodyLines += 1
      }

      return stats
    },
    {
      totalChars: 0,
      bodyChars: 0,
      totalLines: 0,
      bodyLines: 0
    }
  )
}
