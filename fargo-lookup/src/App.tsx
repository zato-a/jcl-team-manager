import { useMemo, useRef, useState } from 'react'
import { lookupMany, type LookupResult } from './fargo'
import {
  readSheet,
  guessNameColumn,
  extractNames,
  downloadResults,
  type SheetData,
} from './excel'

export default function App() {
  const [fileName, setFileName] = useState('')
  const [sheet, setSheet] = useState<SheetData | null>(null)
  const [nameCol, setNameCol] = useState(0)
  const [results, setResults] = useState<LookupResult[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [running, setRunning] = useState(false)
  const [banner, setBanner] = useState<string>('')
  const abortRef = useRef<AbortController | null>(null)

  const names = useMemo(
    () => (sheet ? extractNames(sheet, nameCol) : []),
    [sheet, nameCol],
  )

  async function onFile(file: File | undefined) {
    if (!file) return
    setBanner('')
    setResults([])
    setProgress(null)
    try {
      const s = await readSheet(file)
      if (s.headers.length === 0) {
        setBanner('シートを読み取れませんでした。1行目にヘッダー、2行目以降にデータがあるか確認してください。')
        return
      }
      setSheet(s)
      setNameCol(guessNameColumn(s.headers))
      setFileName(file.name)
    } catch {
      setBanner('ファイルの読み込みに失敗しました。xlsx / xls / csv を指定してください。')
    }
  }

  async function run() {
    if (names.length === 0) return
    setRunning(true)
    setBanner('')
    setResults([])
    const ac = new AbortController()
    abortRef.current = ac
    setProgress({ done: 0, total: names.length })
    const acc: LookupResult[] = []
    try {
      await lookupMany(names, {
        delayMs: 200,
        signal: ac.signal,
        onProgress: (done, total, latest) => {
          acc.push(latest)
          setProgress({ done, total })
          setResults([...acc])
        },
      })
      const errs = acc.filter((r) => r.status === 'error').length
      if (errs > 0 && errs === acc.length) {
        setBanner(
          '全件で取得に失敗しました。ブラウザからAPIへ到達できていない可能性があります（CORS/ネットワーク遮断）。社内ネットワークやVPN、拡張機能のブロックをご確認ください。',
        )
      } else if (errs > 0) {
        setBanner(`${errs}件でエラーが発生しました（結果表の「状態」列を確認してください）。`)
      }
    } catch {
      setBanner('取得を中断しました。')
    } finally {
      setRunning(false)
      abortRef.current = null
    }
  }

  function stop() {
    abortRef.current?.abort()
  }

  const okCount = results.filter((r) => r.status === 'ok').length
  const totalCandidates = results.reduce((s, r) => s + r.candidates.length, 0)
  const multiHit = results.filter((r) => r.candidates.length > 1).length

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">FargoRate 一括取得</h1>
        <p className="mt-1 text-sm text-slate-400">
          選手名の入ったExcel(またはCSV)を読み込むと、各選手のFargoRateと信頼性(robustness)を
          FairMatchのAPIから取得します。同名が複数いる場合は候補を全件表示します。
        </p>
      </header>

      {banner && (
        <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          {banner}
        </div>
      )}

      {/* 1. ファイル選択 */}
      <section className="mb-6">
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void onFile(e.dataTransfer.files?.[0])
          }}
          className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-600 bg-slate-800/40 px-6 py-10 text-center transition hover:border-blue-500 hover:bg-slate-800/70"
        >
          <span className="text-slate-300">
            {fileName ? `読み込み済み: ${fileName}` : 'ここにExcelをドロップ、またはクリックして選択'}
          </span>
          <span className="mt-1 text-xs text-slate-500">.xlsx / .xls / .csv 対応</span>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </label>
      </section>

      {/* 2. 列選択 & 実行 */}
      {sheet && (
        <section className="mb-6 flex flex-wrap items-end gap-4">
          <div>
            <label className="mb-1 block text-sm text-slate-400">名前の列</label>
            <select
              value={nameCol}
              onChange={(e) => setNameCol(Number(e.target.value))}
              disabled={running}
              className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm"
            >
              {sheet.headers.map((h, i) => (
                <option key={i} value={i}>
                  {h}
                </option>
              ))}
            </select>
          </div>
          <div className="text-sm text-slate-400">
            対象: <span className="font-bold text-slate-200">{names.length}</span> 名
          </div>
          {!running ? (
            <button
              onClick={() => void run()}
              disabled={names.length === 0}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-blue-500 disabled:opacity-40"
            >
              取得開始
            </button>
          ) : (
            <button
              onClick={stop}
              className="rounded-lg bg-red-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-red-500"
            >
              中断
            </button>
          )}
          {results.length > 0 && !running && (
            <button
              onClick={() => downloadResults(results)}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-emerald-500"
            >
              Excelダウンロード
            </button>
          )}
        </section>
      )}

      {/* 3. 進捗 */}
      {progress && (
        <section className="mb-6">
          <div className="mb-1 flex justify-between text-xs text-slate-400">
            <span>取得中… {progress.done} / {progress.total}</span>
            <span>
              OK {okCount} ／ 候補計 {totalCandidates}
              {multiHit > 0 ? ` ／ 複数ヒット ${multiHit}` : ''}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700">
            <div
              className="h-full bg-blue-500 transition-all"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
          </div>
        </section>
      )}

      {/* 4. 結果表 */}
      {results.length > 0 && (
        <section className="overflow-x-auto rounded-xl border border-slate-700">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-3 py-2">入力名</th>
                <th className="px-3 py-2">状態</th>
                <th className="px-3 py-2">氏名</th>
                <th className="px-3 py-2 text-right">FargoRate</th>
                <th className="px-3 py-2 text-right">信頼性</th>
                <th className="px-3 py-2">所在地</th>
                <th className="px-3 py-2">readableId</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {results.flatMap((r) => {
                if (r.status !== 'ok' || r.candidates.length === 0) {
                  return [
                    <tr key={`${r.query}-none`} className="bg-slate-900/40">
                      <td className="px-3 py-2 font-medium">{r.query}</td>
                      <td className="px-3 py-2 text-amber-300" colSpan={6}>
                        {r.status === 'notfound' ? '該当なし' : `エラー: ${r.error ?? ''}`}
                      </td>
                    </tr>,
                  ]
                }
                const multi = r.candidates.length > 1
                return r.candidates.map((c, i) => (
                  <tr
                    key={`${r.query}-${i}`}
                    className={multi ? 'bg-yellow-500/5' : undefined}
                  >
                    <td className="px-3 py-2 font-medium">
                      {i === 0 ? r.query : ''}
                      {multi && i === 0 && (
                        <span className="ml-2 rounded bg-yellow-500/20 px-1.5 py-0.5 text-xs text-yellow-300">
                          {r.candidates.length}件
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-400">
                      {multi ? `候補${i + 1}` : 'OK'}
                    </td>
                    <td className="px-3 py-2">{c.name}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">
                      {c.fargoRate ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-300">
                      {c.robustness ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-400">{c.location || '—'}</td>
                    <td className="px-3 py-2 text-slate-500 tabular-nums">
                      {c.readableId ?? '—'}
                    </td>
                  </tr>
                ))
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
