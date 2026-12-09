import type { ProjectStats, RangeStats } from "../utils/stats"

type StatsPanelProps = {
  stats: ProjectStats
  rangeStats: RangeStats | null
  isRangeDragging: boolean
}

const LABELS = {
  total: "\u5168\u6587\u5b57\u6570",
  body: "\u6b63\u6587\u5b57\u6570",
  totalLines: "全文行数",
  bodyLines: "正文行数"
}

function StatsRows({ stats, range = false }: { stats: ProjectStats; range?: boolean }) {
  return (
    <div className="stats-list">
      <div className="stats-row">
        <span>{range ? "范围字数" : LABELS.total}</span>
        <strong className="stats-value">{stats.totalChars}</strong>
      </div>
      <div className="stats-row">
        <span>{LABELS.body}</span>
        <strong className="stats-value">{stats.bodyChars}</strong>
      </div>
      <div className="stats-row">
        <span>{range ? "范围行数" : LABELS.totalLines}</span>
        <strong className="stats-value">{stats.totalLines}</strong>
      </div>
      <div className="stats-row">
        <span>{LABELS.bodyLines}</span>
        <strong className="stats-value">{stats.bodyLines}</strong>
      </div>
    </div>
  )
}

export function StatsPanel({ stats, rangeStats, isRangeDragging }: StatsPanelProps) {
  return <details className="stats-details">
    <summary>统计信息</summary>
    <div className="writing-stats">
      <div className="project-stats"><StatsRows stats={stats} /></div>
      {isRangeDragging ? <div className="panel-hint">松开鼠标后更新范围统计</div> : rangeStats ?
        <div className="range-stats"><div className="panel-hint">{rangeStats.label}</div><StatsRows stats={rangeStats.stats} range /></div> : null}
    </div>
  </details>
}
