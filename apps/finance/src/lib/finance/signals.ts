/**
 * Things worth a second look. Each is a "may be", shown and filterable,
 * never blocking: only a person cancels an invoice or voids a payment.
 */

const TEST_WORDS = /\b(test|tests|testing|probe|smoke|demo|sample|dummy)\b/i
const TEST_PATTERNS = [/^zz\b/i, /\bimport_\d+/i, /#[a-z0-9]{5,}$/i]

/** A name (student, fee) that looks like trial data. Only a hint: the school clears it per record. */
export function looksLikeTest(name: string | null | undefined): boolean {
  if (!name) return false
  return TEST_WORDS.test(name) || TEST_PATTERNS.some((re) => re.test(name.trim()))
}
