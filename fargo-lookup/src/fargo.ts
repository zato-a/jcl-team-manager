// FairMatch (fairmatch.fargorate.com) が内部で叩いているバックエンドAPIを利用する。
// 認証なし・GETのみ。パラメータは `q` のみ有効（`query=`/`searchterm=` は 500 を返す）。
//   GET https://dashboard.fargorate.com/api/indexsearch?q=<選手名>
// レスポンスは { value: FargoPlayer[] }。同名が複数いれば value に複数件入る。

const BASE = 'https://dashboard.fargorate.com/api'

// APIが返す生のレスポンス。数値はすべて文字列で返ってくる点に注意（"575" 等）。
export interface FargoRawPlayer {
  id: string
  readableId: string | null // 表示用ID。ID直引き（/players/<readableId>）に使える
  membershipId: string | null // FargoRate ID（"9900…"）。readableId とは別物
  firstName: string
  lastName: string
  location: string | null
  rating: string | null // 素のレート
  robustness: string | null // 信頼性
  provisionalRating: string | null
  effectiveRating: string | null // 実効レート（表示・採用すべきレート）
}

// 1候補ぶんの正規化済みデータ。
export interface Candidate {
  name: string
  readableId: string | null
  membershipId: string | null
  location: string | null
  fargoRate: number | null // effectiveRating を優先し、無ければ rating
  robustness: number | null // 信頼性
  rawRating: number | null
  provisionalRating: number | null
}

// 入力名1件ぶんの取得結果。
export interface LookupResult {
  query: string
  status: 'ok' | 'notfound' | 'error'
  candidates: Candidate[]
  error?: string
}

function toNum(v: string | null | undefined): number | null {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function normalize(p: FargoRawPlayer): Candidate {
  const eff = toNum(p.effectiveRating)
  const raw = toNum(p.rating)
  return {
    name: `${p.firstName ?? ''} ${p.lastName ?? ''}`.trim(),
    readableId: p.readableId || null,
    membershipId: p.membershipId || null,
    location: p.location || null,
    fargoRate: eff ?? raw,
    robustness: toNum(p.robustness),
    rawRating: raw,
    provisionalRating: toNum(p.provisionalRating),
  }
}

// 選手名で検索し、ヒットした全候補を返す。
export async function lookupPlayer(
  query: string,
  signal?: AbortSignal,
): Promise<LookupResult> {
  const q = query.trim()
  if (!q) return { query, status: 'notfound', candidates: [] }

  const url = `${BASE}/indexsearch?q=${encodeURIComponent(q)}`
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!res.ok) {
      return { query, status: 'error', candidates: [], error: `HTTP ${res.status}` }
    }
    const data = (await res.json()) as { value?: FargoRawPlayer[] }
    const list = Array.isArray(data.value) ? data.value : []
    if (list.length === 0) return { query, status: 'notfound', candidates: [] }
    return { query, status: 'ok', candidates: list.map(normalize) }
  } catch (e) {
    // ネットワーク遮断・CORSブロックはここに落ちる。
    const msg = e instanceof Error ? e.message : String(e)
    return { query, status: 'error', candidates: [], error: msg }
  }
}

// APIへの負荷を抑えるため、指定間隔をあけつつ順番に取得する。
export async function lookupMany(
  queries: string[],
  opts: {
    delayMs?: number
    signal?: AbortSignal
    onProgress?: (done: number, total: number, latest: LookupResult) => void
  } = {},
): Promise<LookupResult[]> {
  const { delayMs = 200, signal, onProgress } = opts
  const results: LookupResult[] = []
  for (let i = 0; i < queries.length; i++) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError')
    const r = await lookupPlayer(queries[i], signal)
    results.push(r)
    onProgress?.(i + 1, queries.length, r)
    if (i < queries.length - 1 && delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }
  return results
}
