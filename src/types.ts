// =========================================
// JCL チームマネージャー データモデル
// =========================================

export type Gender = 'male' | 'female'

export interface Player {
  id: string
  name: string
  fargoRate: number
  fargoId?: string     // FargoRate上のreadableId（同名解決後に保存、次回更新時はID直引き）
  gender: Gender
  isUnder25: boolean
  notes?: string
}

/** 1試合のラインナップ記録（4人） */
export interface Lineup {
  id: string
  matchId: string
  playerIds: string[]
  penalty: number
  bonus: number
  result?: 'win' | 'loss' | 'draw'
  doublePlayerId?: string   // 重複出場（2回出場）選手のID（1人まで）
}

export interface Team {
  id: string
  name: string
  colorIndex: number   // COLOR_PALETTE のインデックス
}

export interface AppSettings {
  leagueName: string
  minAppearances: number
  maxAbsences: number
  fargoLimit: number
  bonusFemale: number
  bonusUnder25: number
  bonusUnder25Female: number
}

// =========================================
// スケジュール
// =========================================

export interface ScheduleMatch {
  id: string
  date: string       // "4月16日"
  dateISO: string    // "2026-04-16"
  home: string
  visiting: string
  location: string
  isPlayoff?: boolean
}

// =========================================
// シーズン運用（v2）
// =========================================

/** 1チームの現役シーズン状態 */
export interface ActiveTeam {
  team: Team
  rosterIds: string[]   // playerPool への参照、最大 ROSTER_MAX 人
  lineups: Lineup[]
  seasonName: string    // 例: "2026 Div1"。スケジュールPDFから抽出 or 年度推定
}

/** シーズン終了時のスナップショット（読み取り専用） */
export interface ArchivedSeason {
  id: string
  archivedAt: string    // ISO timestamp
  seasonName: string
  team: Team
  players: Player[]     // 参照ではなくスナップショット（プール側変更で過去が変わらないように）
  rosterIds: string[]
  lineups: Lineup[]
  schedule: ScheduleMatch[]
  settings: AppSettings
}

/** 1ロスター上限 */
export const ROSTER_MAX = 8

// =========================================
// 永続化キー（v2 で名前空間分け）
// =========================================
export const STORAGE_KEYS = {
  schemaVersion: 'jcl:schema_version',
  pool:          'jcl:v2:pool',
  active:        'jcl:v2:active',
  archives:      'jcl:v2:archives',
  settings:      'jcl:v2:settings',
  // 互換キー（マイグレーション元）
  v1Players:  'jcl:players',
  v1Lineups:  'jcl:lineups',
  v1Settings: 'jcl:settings',
  v1Team:     'jcl:team',
  schedule:   'jcl:custom_schedule',
} as const

export const SCHEMA_VERSION = 2

