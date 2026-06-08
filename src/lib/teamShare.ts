// チーム単位の共有データのエンコード/デコード。
// 圧縮: lz-string の URL-safe エンコード形式を使用。
// URL: https://.../jcl-team-manager/#share=<encoded>
import LZString from 'lz-string'
import type { Lineup, Player, Team } from '../types'

export const SHARE_URL_FRAGMENT_KEY = 'share'

/** QR で共有するチーム単位のペイロード */
export interface TeamSharePayload {
  v: 1                  // payload schema version
  t: 'team'             // type marker
  team: Team
  seasonName: string
  rosterIds: string[]
  players: Player[]     // ロスター選手のスナップショット
  lineups: Lineup[]
}

export function encodeTeamShare(payload: TeamSharePayload): string {
  const json = JSON.stringify(payload)
  return LZString.compressToEncodedURIComponent(json)
}

export function decodeTeamShare(encoded: string): TeamSharePayload | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(encoded)
    if (!json) return null
    const parsed = JSON.parse(json)
    if (
      typeof parsed !== 'object' || parsed === null ||
      parsed.v !== 1 || parsed.t !== 'team' ||
      !parsed.team || typeof parsed.team !== 'object' ||
      !Array.isArray(parsed.players) ||
      !Array.isArray(parsed.lineups) ||
      !Array.isArray(parsed.rosterIds)
    ) {
      return null
    }
    return parsed as TeamSharePayload
  } catch {
    return null
  }
}

/** 共有URLを構築 */
export function buildShareUrl(encoded: string): string {
  const base = window.location.origin + window.location.pathname
  return `${base}#${SHARE_URL_FRAGMENT_KEY}=${encoded}`
}

/** 現URLから共有ペイロードを取り出す（無ければnull） */
export function extractShareFromLocation(): string | null {
  const hash = window.location.hash
  if (!hash) return null
  // "#share=XXXX" or "#share=XXXX&other=..."
  const re = new RegExp(`(?:^#|&)${SHARE_URL_FRAGMENT_KEY}=([^&]+)`)
  const match = re.exec(hash)
  return match ? match[1] : null
}

/** URLフラグメントから共有部分を消す（インポート後の整理用） */
export function clearShareFromLocation() {
  const url = window.location.origin + window.location.pathname
  window.history.replaceState(null, '', url)
}
