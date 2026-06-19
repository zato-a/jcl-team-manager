// v1 (jcl:players, jcl:lineups, jcl:team, jcl:settings) → v2 (jcl:v2:*) のマイグレーション。
// 起動時に1回だけ実行。
import type { ActiveTeam, AppSettings, ArchivedSeason, Lineup, Player, Team } from '../types'
import { SCHEMA_VERSION, STORAGE_KEYS } from '../types'
import { deriveSeasonName } from './seasonName'

const DEFAULT_SETTINGS_PARTIAL: Partial<AppSettings> = {
  leagueName: '',
  maxAbsences: 2,
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
}

/** 既に v2 か判定 */
export function isV2(): boolean {
  return localStorage.getItem(STORAGE_KEYS.schemaVersion) === String(SCHEMA_VERSION)
}

/**
 * v1 → v2 マイグレーション。
 * 既に v2 なら何もせず false を返す。マイグレーションを行ったら true を返す。
 */
export function migrateV1ToV2(): boolean {
  if (isV2()) return false

  const v1Players  = readJson<Player[]>(STORAGE_KEYS.v1Players) ?? []
  const v1Lineups  = readJson<Lineup[]>(STORAGE_KEYS.v1Lineups) ?? []
  const v1Settings = readJson<Partial<AppSettings>>(STORAGE_KEYS.v1Settings) ?? {}
  const v1Team     = readJson<Team>(STORAGE_KEYS.v1Team)

  // 完全に空の状態（初回起動）でもマーカーは付けておく。
  // pool: v1 の全選手をそのまま投入
  writeJson(STORAGE_KEYS.pool, v1Players)

  // activeTeam: 全選手をロスターに入れた状態で開始（8人超過警告は UI 側で出す）
  if (v1Team) {
    const active: ActiveTeam = {
      team: v1Team,
      rosterIds: v1Players.map(p => p.id),
      lineups: v1Lineups,
      seasonName: deriveSeasonName(v1Settings.leagueName),
    }
    writeJson(STORAGE_KEYS.active, active)
  }

  // settings: そのまま移植
  writeJson(STORAGE_KEYS.settings, { ...DEFAULT_SETTINGS_PARTIAL, ...v1Settings })

  // archives: 初期値は空配列
  const existingArchives = readJson<ArchivedSeason[]>(STORAGE_KEYS.archives) ?? []
  writeJson(STORAGE_KEYS.archives, existingArchives)

  // バージョンマーカー
  localStorage.setItem(STORAGE_KEYS.schemaVersion, String(SCHEMA_VERSION))
  return true
}
