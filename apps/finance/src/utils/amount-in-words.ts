/**
 * Indian-numbering-system amount-in-words for receipts:
 * crore / lakh / thousand, "… Rupees Only", or "… Rupees and … Paisa Only"
 * when the amount has paisa.
 *
 * Words are intentionally English in both locales — Nepali financial
 * documents conventionally spell amounts in English words; only the
 * surrounding label is localized (see `recordPayment.panel.inWords`).
 * Amounts are rounded to the nearest paisa; the paisa are spelled, never
 * rounded away (1,250.50 is "… Fifty Rupees and Fifty Paisa Only").
 */

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
]

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function twoDigits(n: number): string {
  if (n < 20) return ONES[n]
  return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '')
}

function threeDigits(n: number): string {
  const hundreds = n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ' ' : ''}` : ''
  return hundreds + (n % 100 ? twoDigits(n % 100) : '')
}

function rupeesInWords(rupees: number): string {
  let n = rupees
  const parts: string[] = []
  const crore = Math.floor(n / 10_000_000)
  n %= 10_000_000
  const lakh = Math.floor(n / 100_000)
  n %= 100_000
  const thousand = Math.floor(n / 1_000)
  n %= 1_000

  if (crore) parts.push(`${threeDigits(crore)} Crore`)
  if (lakh) parts.push(`${threeDigits(lakh)} Lakh`)
  if (thousand) parts.push(`${threeDigits(thousand)} Thousand`)
  if (n) parts.push(threeDigits(n))
  return parts.join(' ')
}

export function amountInWords(amount: number): string {
  if (!Number.isFinite(amount)) return ''
  // Whole paisa without the float error of `x * 100` (1.005 is 101 paisa, not 100).
  const totalPaisa = Math.round(Number((Math.abs(amount) * 100).toPrecision(12)))
  const rupees = Math.floor(totalPaisa / 100)
  const paisa = totalPaisa % 100

  if (rupees === 0 && paisa === 0) return 'Zero Rupees Only'
  if (rupees === 0) return `${twoDigits(paisa)} Paisa Only`
  if (paisa === 0) return `${rupeesInWords(rupees)} Rupees Only`
  return `${rupeesInWords(rupees)} Rupees and ${twoDigits(paisa)} Paisa Only`
}
