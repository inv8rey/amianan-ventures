/** Funding amounts for opportunities: formatting for cards and reading amounts out of pasted text. */

export type FundingCurrency = 'PHP' | 'USD'
export const FUNDING_CURRENCIES: FundingCurrency[] = ['PHP', 'USD']
const SYMBOL: Record<FundingCurrency, string> = { PHP: '₱', USD: '$' }

/** "₱500,000", "₱1.5 million", "$20,000". Returns '' when there is no amount. */
export function formatFunding(amount: number | string | null | undefined, currency: string | null | undefined = 'PHP') {
  const n = Number(amount)
  if (!amount || !Number.isFinite(n) || n <= 0) return ''
  const symbol = SYMBOL[(currency as FundingCurrency)] ?? '₱'
  if (n >= 1_000_000) {
    const m = n / 1_000_000
    return `${symbol}${m.toLocaleString('en-US', { maximumFractionDigits: m >= 100 ? 0 : 2 })} million`
  }
  return `${symbol}${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
}

/** Read a typed amount such as "500,000", "1.5M", "300k", or "₱2 million" into a number. */
export function parseFundingInput(value: string): number | null {
  const m = value.replace(/,/g, '').trim().match(/(\d+(?:\.\d+)?)\s*(million|mil|m|thousand|k|b|billion)?\b/i)
  if (!m) return null
  const unit = (m[2] || '').toLowerCase()
  const mult = unit.startsWith('b') ? 1e9 : unit === 'm' || unit.startsWith('mil') ? 1e6 : unit === 'k' || unit === 'thousand' ? 1e3 : 1
  const n = Math.round(parseFloat(m[1]) * mult)
  return n > 0 ? n : null
}

/**
 * Find the largest grant amount mentioned in a call for applications.
 * Looks for a currency marker (₱, PHP, P, Php, $, USD) next to a number.
 */
export function findFundingInText(text: string): { amount: number; currency: FundingCurrency } | null {
  const re = /(₱|PHP|Php|P(?=\s?\d)|\$|USD)\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*([Mm]illion|MILLION|[Mm]il\b|[Mm]\b|[Tt]housand|[Kk]\b|[Bb]illion|[Bb]\b)?/g
  let best: { amount: number; currency: FundingCurrency } | null = null
  for (const m of text.matchAll(re)) {
    const amount = parseFundingInput(`${m[2]}${m[3] ? ' ' + m[3] : ''}`)
    if (!amount || amount < 1000) continue // skip fees and small figures
    const currency: FundingCurrency = m[1] === '$' || m[1] === 'USD' ? 'USD' : 'PHP'
    if (!best || amount > best.amount) best = { amount, currency }
  }
  return best
}
