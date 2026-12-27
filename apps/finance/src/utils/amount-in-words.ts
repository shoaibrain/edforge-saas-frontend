/**
 * Amount in words for receipts and payment screens, in the Indian numbering
 * system (crore / lakh / thousand): "… Rupees Only", or "… Rupees and …
 * Paisa Only" when the amount has paisa. The paisa are spelled, never rounded
 * away (1,250.50 is "… Fifty Rupees and Fifty Paisa Only").
 *
 * English and Nepali forms (FIN-3.17). Nepali spells every number below one
 * hundred with its own word, so it uses a table, not tens + ones.
 * Amounts are rounded to the nearest paisa; a negative amount keeps its sign.
 */

export type AmountWordsLocale = 'en' | 'ne'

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

// 0–99 in Nepali; index = the number.
const NE_BELOW_100 = [
  '', 'एक', 'दुई', 'तीन', 'चार', 'पाँच', 'छ', 'सात', 'आठ', 'नौ',
  'दश', 'एघार', 'बाह्र', 'तेह्र', 'चौध', 'पन्ध्र', 'सोह्र', 'सत्र', 'अठार', 'उन्नाइस',
  'बीस', 'एक्काइस', 'बाइस', 'तेइस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताइस', 'अठ्ठाइस', 'उनन्तीस',
  'तीस', 'एकतीस', 'बत्तीस', 'तेत्तीस', 'चौँतीस', 'पैँतीस', 'छत्तीस', 'सैँतीस', 'अठतीस', 'उनन्चालीस',
  'चालीस', 'एकचालीस', 'बयालीस', 'त्रिचालीस', 'चवालीस', 'पैँतालीस', 'छयालीस', 'सतचालीस', 'अठचालीस', 'उनन्पचास',
  'पचास', 'एकाउन्न', 'बाउन्न', 'त्रिपन्न', 'चउन्न', 'पचपन्न', 'छपन्न', 'सन्ताउन्न', 'अन्ठाउन्न', 'उनन्साठी',
  'साठी', 'एकसट्ठी', 'बयसट्ठी', 'त्रिसट्ठी', 'चौसट्ठी', 'पैँसट्ठी', 'छयसट्ठी', 'सतसट्ठी', 'अठसट्ठी', 'उनन्सत्तरी',
  'सत्तरी', 'एकहत्तर', 'बहत्तर', 'त्रिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छयहत्तर', 'सतहत्तर', 'अठहत्तर', 'उनासी',
  'असी', 'एकासी', 'बयासी', 'त्रियासी', 'चौरासी', 'पचासी', 'छयासी', 'सतासी', 'अठासी', 'उनान्नब्बे',
  'नब्बे', 'एकानब्बे', 'बयानब्बे', 'त्रियानब्बे', 'चौरानब्बे', 'पन्चानब्बे', 'छयानब्बे', 'सन्तानब्बे', 'अन्ठानब्बे', 'उनान्सय',
]

interface Lexicon {
  below100: (n: number) => string
  hundred: string
  thousand: string
  lakh: string
  crore: string
  zero: string
  rupee: (rupees: number) => string
  paisa: string
  and: string
  only: string
  minus: string
}

const EN: Lexicon = {
  below100: (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '')),
  hundred: 'Hundred',
  thousand: 'Thousand',
  lakh: 'Lakh',
  crore: 'Crore',
  zero: 'Zero',
  rupee: (rupees) => (rupees === 1 ? 'Rupee' : 'Rupees'),
  paisa: 'Paisa',
  and: 'and',
  only: 'Only',
  minus: 'Minus',
}

const NE: Lexicon = {
  below100: (n) => NE_BELOW_100[n],
  hundred: 'सय',
  thousand: 'हजार',
  lakh: 'लाख',
  crore: 'करोड',
  zero: 'शून्य',
  rupee: () => 'रुपैयाँ',
  paisa: 'पैसा',
  and: '',
  only: 'मात्र',
  minus: 'माइनस',
}

function threeDigits(n: number, l: Lexicon): string {
  const hundreds = n >= 100 ? `${l.below100(Math.floor(n / 100))} ${l.hundred}` : ''
  const rest = n % 100 ? l.below100(n % 100) : ''
  return [hundreds, rest].filter(Boolean).join(' ')
}

function rupeesInWords(rupees: number, l: Lexicon): string {
  let n = rupees
  const parts: string[] = []
  const crore = Math.floor(n / 10_000_000)
  n %= 10_000_000
  const lakh = Math.floor(n / 100_000)
  n %= 100_000
  const thousand = Math.floor(n / 1_000)
  n %= 1_000

  if (crore) parts.push(`${threeDigits(crore, l)} ${l.crore}`)
  if (lakh) parts.push(`${threeDigits(lakh, l)} ${l.lakh}`)
  if (thousand) parts.push(`${threeDigits(thousand, l)} ${l.thousand}`)
  if (n) parts.push(threeDigits(n, l))
  return parts.join(' ')
}

export function amountInWords(amount: number, locale: AmountWordsLocale = 'en'): string {
  if (!Number.isFinite(amount)) return ''
  const l = locale === 'ne' ? NE : EN
  // Whole paisa without the float error of `x * 100` (1.005 is 101 paisa, not 100).
  const totalPaisa = Math.round(Number((Math.abs(amount) * 100).toPrecision(12)))
  const rupees = Math.floor(totalPaisa / 100)
  const paisa = totalPaisa % 100

  const words: string[] = []
  if (rupees === 0 && paisa === 0) {
    words.push(l.zero, l.rupee(0))
  } else {
    if (rupees > 0) words.push(rupeesInWords(rupees, l), l.rupee(rupees))
    if (rupees > 0 && paisa > 0 && l.and) words.push(l.and)
    if (paisa > 0) words.push(l.below100(paisa), l.paisa)
  }
  words.push(l.only)
  const sentence = words.join(' ')
  return totalPaisa > 0 && amount < 0 ? `${l.minus} ${sentence}` : sentence
}

const SCALES = ['', 'thousand', 'million', 'billion']

/** A dollar amount in words, thousands and millions, as a US receipt prints it: "Seven thousand nine hundred fifty dollars". */
export function dollarsInWords(amount: number): string {
  const paisa = Math.round(Math.abs(amount) * 100)
  const whole = Math.floor(paisa / 100)
  const cents = paisa % 100
  const groups: string[] = []
  for (let n = whole, i = 0; n > 0; n = Math.floor(n / 1000), i++) {
    const g = n % 1000
    if (!g) continue
    const hundreds = g >= 100 ? `${ONES[Math.floor(g / 100)]} hundred` : ''
    const rest = g % 100 ? EN.below100(g % 100) : ''
    groups.unshift([hundreds, rest, SCALES[i]].filter(Boolean).join(' '))
  }
  const words = (groups.join(' ') || 'zero').toLowerCase().replace(/^./, (c) => c.toUpperCase())
  const tail = cents ? ` and ${EN.below100(cents).toLowerCase()} ${cents === 1 ? 'cent' : 'cents'}` : ''
  return `${amount < 0 ? 'Minus ' : ''}${words} ${whole === 1 ? 'dollar' : 'dollars'}${tail}`
}
