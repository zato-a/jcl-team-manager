import { useCallback, useEffect, useState } from 'react'
import type {
  ActiveTeam, AppSettings, ArchivedSeason, Lineup, Player, Team,
} from '../types'
import { ROSTER_MAX, STORAGE_KEYS } from '../types'
import { JCL_RULES, getActiveSchedule } from '../data/schedule'
import { migrateV1ToV2 } from '../lib/migration'
import { deriveSeasonName } from '../lib/seasonName'

// =========================================
// デフォルト値
// =========================================

const DEFAULT_SETTINGS: AppSettings = {
  leagueName: '',
  minAppearances: JCL_RULES.defaultMinAppearances,
  maxAbsences: 2,
  fargoLimit: JCL_RULES.maxFargoTotal,
  bonusFemale: JCL_RULES.bonusFemale,
  bonusUnder25: JCL_RULES.bonusUnder25,
  bonusUnder25Female: JCL_RULES.bonusUnder25Female,
}

// =========================================
// localStorage I/O
// =========================================

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function saveJson<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value))
}

// =========================================
// Fargo 計算ユーティリティ
// =========================================
export function calcFargoTotal(players: Player[]): number {
  return players.reduce((s, p) => s + p.fargoRate, 0)
}

export function calcPenalty(total: number, limit: number): number {
  return Math.max(0, total - limit)
}

export function calcBonus(players: Player[], settings: AppSettings): number {
  return players.reduce((s, p) => {
    if (p.gender === 'female' && p.isUnder25) return s + settings.bonusUnder25Female
    if (p.gender === 'female') return s + settings.bonusFemale
    if (p.isUnder25) return s + settings.bonusUnder25
    return s
  }, 0)
}

// =========================================
// カスタムフック
// =========================================
export function useStore() {
  // 初回マウント時にマイグレーション
  useState(() => {
    migrateV1ToV2()
  })

  const [pool, setPoolState] = useState<Player[]>(() => loadJson<Player[]>(STORAGE_KEYS.pool, []))
  const [activeTeam, setActiveTeamState] = useState<ActiveTeam | null>(() =>
    loadJson<ActiveTeam | null>(STORAGE_KEYS.active, null),
  )
  const [archives, setArchivesState] = useState<ArchivedSeason[]>(() =>
    loadJson<ArchivedSeason[]>(STORAGE_KEYS.archives, []),
  )
  const [settings, setSettingsState] = useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson<Partial<AppSettings>>(STORAGE_KEYS.settings, {}),
  }))

  // -- persistence --
  const setPool = useCallback((next: Player[]) => {
    setPoolState(next)
    saveJson(STORAGE_KEYS.pool, next)
  }, [])

  const setActiveTeam = useCallback((next: ActiveTeam | null) => {
    setActiveTeamState(next)
    if (next) saveJson(STORAGE_KEYS.active, next)
    else localStorage.removeItem(STORAGE_KEYS.active)
  }, [])

  const setArchives = useCallback((next: ArchivedSeason[]) => {
    setArchivesState(next)
    saveJson(STORAGE_KEYS.archives, next)
  }, [])

  const setSettings = useCallback((next: AppSettings) => {
    setSettingsState(next)
    saveJson(STORAGE_KEYS.settings, next)
  }, [])

  // =========================================
  // 派生値: 旧 API 互換
  // =========================================
  const team: Team | null = activeTeam?.team ?? null
  const lineups: Lineup[] = activeTeam?.lineups ?? []
  const rosterIds: string[] = activeTeam?.rosterIds ?? []
  // 「players」は旧コードでは「チームの登録選手」を指していた。互換のためロスター（プールから rosterIds で抽出）を返す
  const roster: Player[] = rosterIds
    .map(id => pool.find(p => p.id === id))
    .filter((p): p is Player => Boolean(p))
  // activeTeam 未登録時は pool 全体を「登録選手」として扱う（UIが何も表示できなくなるのを防ぐ）
  const players: Player[] = activeTeam ? roster : pool

  // =========================================
  // チーム
  // =========================================
  const setTeam = useCallback((t: Team | null) => {
    if (t === null) {
      setActiveTeam(null)
      return
    }
    setActiveTeamState(prev => {
      const next: ActiveTeam = prev
        ? { ...prev, team: t }
        : { team: t, rosterIds: [], lineups: [], seasonName: deriveSeasonName() }
      saveJson(STORAGE_KEYS.active, next)
      return next
    })
  }, [setActiveTeam])

  const updateActiveTeam = useCallback((patch: Partial<ActiveTeam>) => {
    setActiveTeamState(prev => {
      if (!prev) return prev
      const next = { ...prev, ...patch }
      saveJson(STORAGE_KEYS.active, next)
      return next
    })
  }, [])

  // =========================================
  // プール CRUD
  // =========================================
  const addPlayer = useCallback((p: Omit<Player, 'id'>) => {
    const id = crypto.randomUUID()
    const nextPlayer: Player = { ...p, id }
    setPool([...pool, nextPlayer])
    // 既存挙動の互換: activeTeam があり、ロスターに空きがあるか既存運用で >8 を許容している場合は自動追加
    if (activeTeam && rosterIds.length < ROSTER_MAX) {
      const nextActive: ActiveTeam = { ...activeTeam, rosterIds: [...rosterIds, id] }
      setActiveTeam(nextActive)
    }
  }, [pool, setPool, activeTeam, rosterIds, setActiveTeam])

  const updatePlayer = useCallback((p: Player) => {
    setPool(pool.map(x => x.id === p.id ? p : x))
  }, [pool, setPool])

  const deletePlayer = useCallback((id: string) => {
    setPool(pool.filter(x => x.id !== id))
    if (!activeTeam) return
    // ロスター・ラインナップからも削除
    const nextRoster = rosterIds.filter(x => x !== id)
    const nextLineups = activeTeam.lineups.map(l => ({
      ...l,
      playerIds: l.playerIds.filter(pid => pid !== id),
      doublePlayerId: l.doublePlayerId === id ? undefined : l.doublePlayerId,
    }))
    setActiveTeam({ ...activeTeam, rosterIds: nextRoster, lineups: nextLineups })
  }, [pool, setPool, activeTeam, rosterIds, setActiveTeam])

  const bulkUpdatePlayers = useCallback((updates: Player[]) => {
    if (updates.length === 0) return
    const map = new Map(updates.map(p => [p.id, p]))
    setPool(pool.map(p => map.get(p.id) ?? p))
  }, [pool, setPool])

  // =========================================
  // ロスター操作
  // =========================================
  const addToRoster = useCallback((playerId: string): { ok: boolean; reason?: 'full' | 'duplicate' | 'noTeam' } => {
    if (!activeTeam) return { ok: false, reason: 'noTeam' }
    if (rosterIds.includes(playerId)) return { ok: false, reason: 'duplicate' }
    if (rosterIds.length >= ROSTER_MAX) return { ok: false, reason: 'full' }
    setActiveTeam({ ...activeTeam, rosterIds: [...rosterIds, playerId] })
    return { ok: true }
  }, [activeTeam, rosterIds, setActiveTeam])

  const removeFromRoster = useCallback((playerId: string) => {
    if (!activeTeam) return
    const nextRoster = rosterIds.filter(x => x !== playerId)
    const nextLineups = activeTeam.lineups.map(l => ({
      ...l,
      playerIds: l.playerIds.filter(pid => pid !== playerId),
      doublePlayerId: l.doublePlayerId === playerId ? undefined : l.doublePlayerId,
    }))
    setActiveTeam({ ...activeTeam, rosterIds: nextRoster, lineups: nextLineups })
  }, [activeTeam, rosterIds, setActiveTeam])

  // =========================================
  // ラインナップ CRUD
  // =========================================
  const upsertLineup = useCallback((lineup: Omit<Lineup, 'id' | 'penalty' | 'bonus'> & { id?: string }) => {
    if (!activeTeam) return
    const selectedPlayers = roster.filter(p => lineup.playerIds.includes(p.id))
    const total = calcFargoTotal(selectedPlayers)
    const complete: Lineup = {
      id: lineup.id ?? crypto.randomUUID(),
      matchId: lineup.matchId,
      playerIds: lineup.playerIds,
      result: lineup.result,
      doublePlayerId: lineup.doublePlayerId,
      penalty: calcPenalty(total, settings.fargoLimit),
      bonus: calcBonus(selectedPlayers, settings),
    }
    const exists = lineups.find(l => l.matchId === lineup.matchId)
    const nextLineups = exists
      ? lineups.map(l => l.matchId === lineup.matchId ? complete : l)
      : [...lineups, complete]
    setActiveTeam({ ...activeTeam, lineups: nextLineups })
  }, [activeTeam, roster, lineups, settings, setActiveTeam])

  const deleteLineup = useCallback((matchId: string) => {
    if (!activeTeam) return
    setActiveTeam({ ...activeTeam, lineups: lineups.filter(l => l.matchId !== matchId) })
  }, [activeTeam, lineups, setActiveTeam])

  // =========================================
  // Derived
  // =========================================
  const getLineup = useCallback((matchId: string) =>
    lineups.find(l => l.matchId === matchId),
    [lineups],
  )

  const getAppearanceCount = useCallback((playerId: string) => {
    const schedule = getActiveSchedule()
    return lineups.reduce((sum, l) => {
      if (!l.playerIds.includes(playerId)) return sum
      const match = schedule.find(m => m.id === l.matchId)
      if (match?.isPlayoff) return sum
      if (l.doublePlayerId === playerId) return sum
      return sum + 1
    }, 0)
  }, [lineups])

  // =========================================
  // アーカイブ
  // =========================================
  const archiveCurrentSeason = useCallback(() => {
    if (!activeTeam) return null
    const snapshot: ArchivedSeason = {
      id: crypto.randomUUID(),
      archivedAt: new Date().toISOString(),
      seasonName: activeTeam.seasonName,
      team: { ...activeTeam.team },
      // ロスターに含まれる選手のスナップショット（プールから抽出）
      players: rosterIds
        .map(id => pool.find(p => p.id === id))
        .filter((p): p is Player => Boolean(p))
        .map(p => ({ ...p })),
      rosterIds: [...rosterIds],
      lineups: activeTeam.lineups.map(l => ({ ...l })),
      schedule: getActiveSchedule().map(s => ({ ...s })),
      settings: { ...settings },
    }
    setArchives([snapshot, ...archives])
    // 新シーズン開始: ラインナップだけリセット。チーム名・ロスター・シーズン名は維持（次シーズン用に新規 PDFインポート時に更新される想定）
    setActiveTeam({ ...activeTeam, lineups: [] })
    return snapshot
  }, [activeTeam, rosterIds, pool, archives, setArchives, settings, setActiveTeam])

  const deleteArchive = useCallback((id: string) => {
    setArchives(archives.filter(a => a.id !== id))
  }, [archives, setArchives])

  // =========================================
  // 全データ I/O
  // =========================================
  const exportAll = useCallback(() => {
    return {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      pool,
      activeTeam,
      archives,
      settings,
      schedule: getActiveSchedule(),
    }
  }, [pool, activeTeam, archives, settings])

  const importAll = useCallback((data: {
    pool?: Player[]
    activeTeam?: ActiveTeam | null
    archives?: ArchivedSeason[]
    settings?: Partial<AppSettings>
  }) => {
    if (data.pool) setPool(data.pool)
    if (data.activeTeam !== undefined) setActiveTeam(data.activeTeam)
    if (data.archives) setArchives(data.archives)
    if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings })
  }, [setPool, setActiveTeam, setArchives, setSettings])

  // sessionStorage 関連用に1度 mount 時の処理
  useEffect(() => {
    localStorage.setItem('jcl:exported_at', localStorage.getItem('jcl:exported_at') ?? '')
  }, [])

  return {
    // 旧API（後方互換）
    team,
    setTeam,
    players,
    lineups,
    settings,
    setSettings,
    addPlayer,
    updatePlayer,
    bulkUpdatePlayers,
    deletePlayer,
    upsertLineup,
    deleteLineup,
    getLineup,
    getAppearanceCount,

    // 新API
    pool,
    roster,
    rosterIds,
    addToRoster,
    removeFromRoster,
    updateActiveTeam,
    activeTeam,
    archives,
    archiveCurrentSeason,
    deleteArchive,
    exportAll,
    importAll,
  }
}

export type Store = ReturnType<typeof useStore>
