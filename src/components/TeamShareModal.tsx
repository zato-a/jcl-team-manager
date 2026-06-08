import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import type { Store } from '../store/useStore'
import { buildShareUrl, encodeTeamShare, type TeamSharePayload } from '../lib/teamShare'

interface Props {
  store: Store
  onClose: () => void
}

// 標準QRバージョン40 + エラー訂正L の最大文字数（バイナリモード ~2.9KB、英数字モード ~4.3KB）。
// URL-safe base64 文字列なので英数字モード相当 → 安全側で 2300 文字を警告ライン、2900 で危険ラインとする
const SIZE_WARN = 2300
const SIZE_FAIL = 2900

export function TeamShareModal({ store, onClose }: Props) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const payload: TeamSharePayload | null = useMemo(() => {
    if (!store.activeTeam) return null
    const rosterPlayers = store.rosterIds
      .map(id => store.pool.find(p => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map(p => ({ ...p }))
    return {
      v: 1,
      t: 'team',
      team: { ...store.activeTeam.team },
      seasonName: store.activeTeam.seasonName,
      rosterIds: [...store.rosterIds],
      players: rosterPlayers,
      lineups: store.activeTeam.lineups.map(l => ({ ...l })),
    }
  }, [store.activeTeam, store.rosterIds, store.pool])

  const encoded = useMemo(() => (payload ? encodeTeamShare(payload) : ''), [payload])
  const shareUrl = useMemo(() => (encoded ? buildShareUrl(encoded) : ''), [encoded])
  const size = shareUrl.length

  useEffect(() => {
    let cancelled = false
    if (!shareUrl) return
    if (size > SIZE_FAIL) {
      setErr(`データが大きすぎてQRに収まりません（${size}文字）。プール選手や試合数を減らしてください。`)
      setQrDataUrl(null)
      return
    }
    setErr(null)
    QRCode.toDataURL(shareUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'L',
      color: { dark: '#e2e8f0', light: '#1e293b' },
    })
      .then(d => { if (!cancelled) setQrDataUrl(d) })
      .catch(e => { if (!cancelled) setErr(`QR生成失敗: ${String(e)}`) })
    return () => { cancelled = true }
  }, [shareUrl, size])

  if (!store.activeTeam) {
    return (
      <Modal onClose={onClose}>
        <Header onClose={onClose}>チーム共有</Header>
        <div className="p-4 text-sm text-slate-300">
          チームが登録されていません。先にチームを登録してください。
        </div>
      </Modal>
    )
  }

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      alert('URLをコピーしました')
    } catch {
      alert('コピーに失敗しました')
    }
  }

  return (
    <Modal onClose={onClose}>
      <Header onClose={onClose}>チーム共有 QR</Header>
      <div className="p-4 space-y-4">
        <div className="text-xs text-slate-400 space-y-0.5">
          <div>チーム: <span className="text-slate-200">{store.activeTeam.team.name}</span></div>
          <div>シーズン: <span className="text-slate-200">{store.activeTeam.seasonName || '未設定'}</span></div>
          <div>ロスター: {store.rosterIds.length}人 / ラインナップ: {store.activeTeam.lineups.length}件</div>
        </div>
        {err ? (
          <div className="bg-red-950/40 border border-red-800/60 rounded-lg p-3 text-xs text-red-300">
            {err}
          </div>
        ) : qrDataUrl ? (
          <div className="text-center space-y-2">
            <img src={qrDataUrl} alt="チーム共有 QR" className="w-72 h-72 mx-auto rounded-xl" />
            <div className="text-[10px] text-slate-500 tabular-nums">
              データサイズ: {size} 文字
              {size > SIZE_WARN && <span className="text-amber-400 ml-2">（容量に余裕がありません）</span>}
            </div>
          </div>
        ) : (
          <div className="text-center text-sm text-slate-500 py-8">QR生成中…</div>
        )}
        <div className="space-y-2">
          <button
            onClick={copyUrl}
            disabled={!shareUrl || !!err}
            className="w-full py-2 rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600 disabled:bg-slate-800 disabled:text-slate-500 text-sm"
          >
            🔗 URLをコピー
          </button>
          <p className="text-[10px] text-slate-500">
            受け手が同じチーム名なら現役データに上書き、未登録なら新規取り込み、別チームなら確認モーダルを表示します。
          </p>
        </div>
      </div>
    </Modal>
  )
}

// ---- 共通モーダル枠 ----
function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-slate-800 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-sm max-h-[90vh] overflow-y-auto border-t sm:border border-slate-700">
        {children}
      </div>
    </div>
  )
}

function Header({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="sticky top-0 bg-slate-800 border-b border-slate-700 px-4 py-3 flex items-center justify-between">
      <h3 className="font-semibold text-slate-100 truncate">{children}</h3>
      <button onClick={onClose} className="px-2 py-1 text-slate-400 hover:text-slate-200" aria-label="閉じる">✕</button>
    </div>
  )
}
