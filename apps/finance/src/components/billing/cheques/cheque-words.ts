/**
 * The amount in words as a cheque writes it ("Fourteen thousand four hundred
 * only"), grouped the way the school groups its figures: lakh and crore for
 * south-asian numbers, million and billion otherwise. Whole units only; the
 * cheque's box keeps the exact figure.
 */
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function belowHundred(n: number): string {
  if (n < 20) return ONES[n]!
  const tens = TENS[Math.floor(n / 10)]!
  return n % 10 ? `${tens}-${ONES[n % 10]}` : tens
}

function belowThousand(n: number): string {
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  return [hundreds ? `${ONES[hundreds]} hundred` : '', rest ? belowHundred(rest) : ''].filter(Boolean).join(' ')
}

type Scale = readonly [number, string]

const SOUTH_ASIAN: readonly Scale[] = [[10_000_000, 'crore'], [100_000, 'lakh'], [1_000, 'thousand']]
const INTERNATIONAL: readonly Scale[] = [[1_000_000_000, 'billion'], [1_000_000, 'million'], [1_000, 'thousand']]

function spell(n: number, scales: readonly Scale[]): string {
  if (n === 0) return ''
  const [scale, ...smaller] = scales
  if (!scale) return belowThousand(n)
  const [size, name] = scale
  const head = Math.floor(n / size)
  const rest = n % size
  return [head ? `${spell(head, scales)} ${name}` : '', spell(rest, smaller)].filter(Boolean).join(' ')
}

export function amountInWords(amount: number, grouping: 'south_asian' | 'international'): string {
  const whole = Math.floor(Math.abs(amount))
  const words = whole === 0 ? 'zero' : spell(whole, grouping === 'south_asian' ? SOUTH_ASIAN : INTERNATIONAL)
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} only`
}
