/**
 * Money amounts as the finance screens type, read and prefill them.
 *
 * One rule set for every amount field: digits with at most two decimals, no
 * exponent, no sign. The backend refuses finer amounts, so a field that let
 * them through would only move the error to the server.
 *
 * Computed amounts (an amount still due, a refund ceiling, an allocation
 * slice) are rounded in whole paisa before they are shown or prefilled:
 * `4100.5 - 0.3` is 4100.199999999999 in floating point, and a field
 * prefilled with that text would be refused by its own sanitiser.
 */

const AMOUNT_TEXT = /^\d*(\.\d*)?$/

/** Devanagari digits (०–९), as a Nepali keyboard types them, read as 0–9. */
function asciiDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
}

/**
 * What an amount field keeps of a keystroke or paste. Commas are dropped and
 * decimals past the second are cut, never rounded, so the amount recorded is
 * one the operator typed. Devanagari digits (०–९) are read as 0–9. Anything
 * else (`1e5`, `-50`, `+5`, letters, a second point) leaves the field as it was.
 */
export function sanitizeAmountInput(raw: string, previous = ''): string {
  const value = asciiDigits(raw).replace(/,/g, '').trim()
  if (value === '') return ''
  if (!AMOUNT_TEXT.test(value)) return previous
  const [whole, fraction] = value.split('.')
  return fraction === undefined ? whole : `${whole}.${fraction.slice(0, 2)}`
}

/** A number of rupees as whole paisa, without the float error of `n * 100`. */
export function toPaisa(amount: number): number {
  if (!Number.isFinite(amount)) return 0
  const paisa = Math.round(Number((Math.abs(amount) * 100).toPrecision(12)))
  return amount < 0 ? -paisa : paisa
}

/** Rounded to the paisa, half away from zero. */
export function roundMoney(amount: number): number {
  return toPaisa(amount) / 100
}

/** The amount a field holds, to the paisa; 0 when it is empty or not a number. */
export function parseAmountInput(text: string | undefined): number {
  const n = Number.parseFloat(text ?? '')
  return Number.isFinite(n) ? roundMoney(n) : 0
}

/** The text to prefill a field with for a computed amount; empty unless above zero. */
export function amountInputValue(amount: number): string {
  const rounded = roundMoney(amount)
  return rounded > 0 ? String(rounded) : ''
}
