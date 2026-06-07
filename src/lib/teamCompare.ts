// チーム名の「ゆるい」比較。
// QRインポート時の同一チーム判定に使用。
// 比較ルール: trim + 全半角空白除去 + 大文字小文字無視

function normalize(name: string): string {
  return name
    .trim()
    .replace(/[\s　]+/g, '')
    .toLowerCase()
}

export function isSameTeamName(a: string, b: string): boolean {
  if (!a || !b) return false
  return normalize(a) === normalize(b)
}
