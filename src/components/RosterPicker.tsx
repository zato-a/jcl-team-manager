import { useState } from 'react'
import type { Player } from '../types'
import { ROSTER_MAX } from '../types'
import type { Store } from '../store/useStore'
import { PlayerModal } from './PlayerModal'

interface Props {
  store: Store
  onClose: () => void
}

export function RosterPicker({ store, onClose }: Props) {
  const { pool, rosterIds, addToRoster, removeFromRoster, addPlayer } = store
  const [showNewPlayer, setShowNewPlayer] = useState(false)
  const [editingPlayer, setEditingPlayer] = useState<Player | undefined>()

  const rosterSet = new Set(rosterIds)
  const sorted = [...pool].sort((a, b) => b.fargoRate - a.fargoRate)
  const remaining = Math.max(0, ROSTER_MAX - rosterIds.length)

  const togglePlayer = (id: string) => {
    if (rosterSet.has(id)) {
      removeFromRoster(id)
      return
    }
    const res = addToRoster(id)
    if (!res.ok && res.reason === 'full') {
      alert(`8人をオーバーしています。選手を削除してください`)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-slate-800 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[90vh] flex flex-col border-t sm:border border-slate-700">
        <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-100">ロスター編集</h3>
            <p className="text-xs text-slate-500">
              {rosterIds.length} / {ROSTER_MAX} 人
              {remaining > 0 && <span className="ml-2 text-slate-400">（あと{remaining}人追加可）</span>}
              {rosterIds.length > ROSTER_MAX && (
                <span className="ml-2 text-red-400">（{rosterIds.length - ROSTER_MAX}人オーバー）</span>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-sm text-slate-400 hover:text-slate-200"
          >
            完了
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {pool.length === 0 ? (
            <p className="text-center text-slate-500 py-8 text-sm">
              プールに選手がいません。「+ 新規追加」から登録してください。
            </p>
          ) : (
            sorted.map(p => {
              const inRoster = rosterSet.has(p.id)
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border transition-colors px-3 py-2.5 flex items-center gap-2 ${
                    inRoster
                      ? 'bg-blue-950/40 border-blue-700/60'
                      : 'bg-slate-900 border-slate-700'
                  }`}
                >
                  <button
                    onClick={() => togglePlayer(p.id)}
                    className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      inRoster
                        ? 'bg-blue-600 text-white hover:bg-blue-500'
                        : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                    }`}
                    aria-label={inRoster ? 'ロスターから外す' : 'ロスターに入れる'}
                  >
                    {inRoster ? '✓' : '+'}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium text-slate-100 text-sm">{p.name}</span>
                      {p.gender === 'female' && (
                        <span className="text-[10px] bg-pink-900/60 text-pink-300 px-1.5 py-0.5 rounded">女性</span>
                      )}
                      {p.isUnder25 && (
                        <span className="text-[10px] bg-green-900/60 text-green-300 px-1.5 py-0.5 rounded">U25</span>
                      )}
                    </div>
                    {p.notes && (
                      <div className="text-[10px] text-slate-500 truncate">{p.notes}</div>
                    )}
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-300 tabular-nums">{p.fargoRate}</span>
                    <button
                      onClick={() => setEditingPlayer(p)}
                      className="text-[10px] px-2 py-1 text-slate-500 hover:text-slate-300 hover:bg-slate-700 rounded transition-colors"
                    >
                      編集
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        <div className="border-t border-slate-700 px-4 py-3 space-y-2">
          <button
            onClick={() => setShowNewPlayer(true)}
            className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
          >
            + 新規追加（プールに登録）
          </button>
          <p className="text-[10px] text-slate-500 text-center">
            空きがあれば自動でロスターにも追加されます
          </p>
        </div>
      </div>

      {showNewPlayer && (
        <PlayerModal
          onSave={p => addPlayer(p)}
          onClose={() => setShowNewPlayer(false)}
        />
      )}

      {editingPlayer && (
        <PlayerModal
          player={editingPlayer}
          onSave={p => store.updatePlayer({ ...editingPlayer, ...p })}
          onClose={() => setEditingPlayer(undefined)}
        />
      )}
    </div>
  )
}
