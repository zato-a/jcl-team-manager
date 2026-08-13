import * as XLSX from 'xlsx'
import type { LookupResult } from './fargo'

// 読み込んだシートを「ヘッダー行 + データ行（列ごとの配列）」として保持する。
export interface SheetData {
  headers: string[] // 各列のヘッダー（空セルは "列1" 等で補う）
  rows: string[][] // 本文。各行は headers と同じ長さ
}

// 名前列を推測するためのキーワード。ヘッダーにこれらを含む列を優先する。
const NAME_HINTS = ['名前', '氏名', '選手', 'なまえ', 'name', 'player']

// xlsx / csv のファイルを読み、最初のシートを SheetData に変換する。
export async function readSheet(file: File): Promise<SheetData> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const first = wb.SheetNames[0]
  if (!first) return { headers: [], rows: [] }
  const ws = wb.Sheets[first]
  // 1行目をヘッダーとして扱う（header:1 で二次元配列に）。
  const aoa = XLSX.utils.sheet_to_json<(string | number | null)[]>(ws, {
    header: 1,
    blankrows: false,
    defval: '',
  })
  if (aoa.length === 0) return { headers: [], rows: [] }

  const rawHeaders = aoa[0] ?? []
  const width = Math.max(rawHeaders.length, ...aoa.map((r) => r.length))
  const headers: string[] = []
  for (let c = 0; c < width; c++) {
    const h = rawHeaders[c]
    headers.push(h != null && String(h).trim() !== '' ? String(h).trim() : `列${c + 1}`)
  }
  const rows = aoa.slice(1).map((r) => {
    const row: string[] = []
    for (let c = 0; c < width; c++) row.push(r[c] != null ? String(r[c]).trim() : '')
    return row
  })
  return { headers, rows }
}

// 名前が入っていそうな列のインデックスを推測する。見つからなければ 0。
export function guessNameColumn(headers: string[]): number {
  const idx = headers.findIndex((h) =>
    NAME_HINTS.some((k) => h.toLowerCase().includes(k.toLowerCase())),
  )
  return idx >= 0 ? idx : 0
}

// 指定列から、空でない名前の一覧を取り出す。
export function extractNames(sheet: SheetData, col: number): string[] {
  return sheet.rows.map((r) => r[col] ?? '').filter((v) => v.trim() !== '')
}

// 出力する1行ぶんの並び。ヘッダー文言はここで一元管理する。
const OUT_HEADERS = [
  '入力名',
  '状態',
  '候補No',
  '候補数',
  '氏名',
  'FargoRate',
  '信頼性',
  '素レート',
  '暫定レート',
  '所在地',
  'readableId',
  'membershipId',
] as const

const STATUS_LABEL: Record<LookupResult['status'], string> = {
  ok: 'OK',
  notfound: '該当なし',
  error: 'エラー',
}

// 取得結果を、候補を全件展開した行列に変換する。
// 1つの入力名に複数候補があれば、その件数ぶん行を作る（候補No 1..n）。
function toAoa(results: LookupResult[]): (string | number)[][] {
  const out: (string | number)[][] = [ [...OUT_HEADERS] ]
  for (const r of results) {
    if (r.status !== 'ok' || r.candidates.length === 0) {
      out.push([
        r.query,
        r.error ? `${STATUS_LABEL[r.status]}: ${r.error}` : STATUS_LABEL[r.status],
        '', '', '', '', '', '', '', '', '', '',
      ])
      continue
    }
    const n = r.candidates.length
    r.candidates.forEach((c, i) => {
      out.push([
        r.query,
        STATUS_LABEL.ok,
        i + 1,
        n,
        c.name,
        c.fargoRate ?? '',
        c.robustness ?? '',
        c.rawRating ?? '',
        c.provisionalRating ?? '',
        c.location ?? '',
        c.readableId ?? '',
        c.membershipId ?? '',
      ])
    })
  }
  return out
}

// 結果を .xlsx としてダウンロードさせる。
export function downloadResults(results: LookupResult[], filename = 'fargo-result.xlsx'): void {
  const ws = XLSX.utils.aoa_to_sheet(toAoa(results))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '結果')
  XLSX.writeFile(wb, filename)
}
