import type { Store } from '../store/useStore'
import type { TeamSharePayload } from '../lib/teamShare'
import { isSameTeamName } from '../lib/teamCompare'

interface Props {
  payload: TeamSharePayload
  store: Store
  onDone: () => void
}

/**
 * QRから取り込んだチーム共有データを現在の状態と突き合わせ、
 * インポート可否を判定してダイアログを出す。
 */
export function TeamShareImportDialog({ payload, store, onDone }: Props) {
  const currentTeamName = store.activeTeam?.team.name ?? null
  const incomingName = payload.team.name

  const acceptImport = (overrideTeamName?: string) => {
    // ロスター選手をプールにマージ（同IDは差し替え）
    const incomingIds = new Set(payload.players.map(p => p.id))
    const mergedPool = [
      ...store.pool.filter(p => !incomingIds.has(p.id)),
      ...payload.players,
    ]
    const nextTeam = overrideTeamName
      ? { ...payload.team, name: overrideTeamName }
      : payload.team
    store.importAll({
      pool: mergedPool,
      activeTeam: {
        team: nextTeam,
        rosterIds: payload.rosterIds,
        lineups: payload.lineups,
        seasonName: payload.seasonName,
      },
    })
    onDone()
  }

  // 1. チーム未登録 → 同チーム扱いでインポート
  if (!currentTeamName) {
    return (
      <Backdrop>
        <Card>
          <h3 className="text-base font-bold text-slate-100">チーム共有データを受信</h3>
          <p className="text-sm text-slate-300">
            「<span className="text-slate-100 font-medium">{incomingName}</span>」のデータを取り込みますか？
          </p>
          <Meta payload={payload} />
          <div className="flex gap-2">
            <Button kind="ghost" onClick={onDone}>キャンセル</Button>
            <Button kind="primary" onClick={() => acceptImport()}>取り込む</Button>
          </div>
        </Card>
      </Backdrop>
    )
  }

  // 2. 同名チーム（ゆるい比較）→ 上書き確認
  if (isSameTeamName(currentTeamName, incomingName)) {
    return (
      <Backdrop>
        <Card>
          <h3 className="text-base font-bold text-slate-100">チーム共有データを受信</h3>
          <p className="text-sm text-slate-300">
            同じチーム「<span className="font-medium">{incomingName}</span>」のデータです。<br />
            現在のロスター・ラインナップを上書きしますか？
          </p>
          <Meta payload={payload} />
          <div className="flex gap-2">
            <Button kind="ghost" onClick={onDone}>キャンセル</Button>
            <Button kind="primary" onClick={() => acceptImport()}>上書きインポート</Button>
          </div>
        </Card>
      </Backdrop>
    )
  }

  // 3. 別チーム → 変更するか聞く
  return (
    <Backdrop>
      <Card>
        <h3 className="text-base font-bold text-amber-300">所属チームが違います</h3>
        <p className="text-sm text-slate-300">
          現在のチーム: <span className="font-medium text-slate-100">{currentTeamName}</span><br />
          送信元チーム: <span className="font-medium text-slate-100">{incomingName}</span>
        </p>
        <p className="text-xs text-slate-400">
          このまま取り込むと、現在のチーム名が「{incomingName}」に変更されます。
        </p>
        <Meta payload={payload} />
        <div className="flex gap-2 flex-col">
          <Button kind="primary" onClick={() => acceptImport()}>
            チームを変更してインポート
          </Button>
          <Button kind="ghost" onClick={onDone}>キャンセル</Button>
        </div>
      </Card>
    </Backdrop>
  )
}

function Meta({ payload }: { payload: TeamSharePayload }) {
  return (
    <div className="bg-slate-900 rounded p-3 text-xs text-slate-400 space-y-0.5">
      <div>シーズン: <span className="text-slate-200">{payload.seasonName || '未設定'}</span></div>
      <div>ロスター: {payload.players.length} 人 / ラインナップ: {payload.lineups.length} 件</div>
    </div>
  )
}

function Backdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      {children}
    </div>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-slate-800 rounded-2xl w-full max-w-sm border border-slate-700 p-5 space-y-4">
      {children}
    </div>
  )
}

function Button({ kind, onClick, children }: {
  kind: 'primary' | 'ghost'
  onClick: () => void
  children: React.ReactNode
}) {
  const cls = kind === 'primary'
    ? 'flex-1 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium'
    : 'flex-1 py-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm'
  return <button onClick={onClick} className={cls}>{children}</button>
}
