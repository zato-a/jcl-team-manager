// シーズン名の決定ロジック。
// 優先順:
//   1. PDFから抽出された leagueName（例: "2026 Div1"）
//   2. アクティブスケジュールの最初の試合日から年度推定（例: "2026シーズン"）
//   3. 現在日付から年度推定
import type { ScheduleMatch } from '../types'

export function deriveSeasonName(
  leagueName?: string,
  schedule?: ScheduleMatch[],
): string {
  const trimmed = (leagueName ?? '').trim()
  if (trimmed) return trimmed

  // スケジュールがあれば最初の試合日のシーズン開始年から
  if (schedule && schedule.length > 0) {
    const first = [...schedule].sort((a, b) => a.dateISO.localeCompare(b.dateISO))[0]
    const year = seasonStartYearFromISO(first.dateISO)
    if (year) return `${year}シーズン`
  }

  // フォールバック: 現在日付から
  const now = new Date()
  const month = now.getMonth() + 1
  const seasonStartYear = month >= 4 ? now.getFullYear() : now.getFullYear() - 1
  return `${seasonStartYear}シーズン`
}

function seasonStartYearFromISO(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-/.exec(iso)
  if (!m) return null
  const year = parseInt(m[1], 10)
  const month = parseInt(m[2], 10)
  // JCLシーズン: 4月開幕 → 1〜3月なら前年度扱い
  return month >= 4 ? year : year - 1
}
