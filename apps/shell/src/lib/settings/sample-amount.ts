/**
 * The sample fee on a receipt preview, as the workspace prints money:
 * currency code, then 1,25,000.00 (south_asian) or 125,000.00
 * (international), in the reader's digits.
 */
export const SAMPLE_AMOUNT = 125000

export function sampleAmount(currency: string, numberFormat: 'south_asian' | 'international' | string | undefined, language: string): string {
  const base = numberFormat === 'south_asian' ? 'en-IN' : 'en-US'
  const locale = language === 'ne' ? `${base}-u-nu-deva` : base
  return `${currency} ${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(SAMPLE_AMOUNT)}`
}
