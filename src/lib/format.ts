export function formatManYen(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—'
  return value.toLocaleString('ja-JP', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatPercent(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—'
  return value.toLocaleString('ja-JP', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatDuration(years: number, remainMonths: number): string {
  if (years <= 0 && remainMonths <= 0) return '0ヶ月'
  if (remainMonths === 0) return `${years}年`
  if (years === 0) return `${remainMonths}ヶ月`
  return `${years}年${remainMonths}ヶ月`
}

export function normalizeNumericInput(raw: string): string {
  return raw
    .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/,/g, '')
    .replace(/[^\d.]/g, '')
}

export function parseNumericInput(raw: string): number | null {
  const normalized = normalizeNumericInput(raw)
  if (normalized === '' || normalized === '.') return null
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}
