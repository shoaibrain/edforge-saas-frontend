/**
 * Email address helpers for the sign-in and password-reset forms.
 *
 * EdForge Cognito usernames are email addresses. `<input type="email">` and
 * `z.string().email()` both accept shapes no school mailbox has (`a@b`,
 * `name@school`, `a..b@x.com`), which then fail at Cognito as
 * "Incorrect email or password" and send people hunting for a typo in their
 * password. This check rejects those up front:
 *
 *   - exactly one `@`, a 1–64 character local part, at most 254 characters total
 *   - local part: the RFC 5322 "atext" characters, dots only between characters
 *   - domain: two or more dot-separated labels of letters, digits and inner
 *     hyphens (max 63 each), ending in an alphabetic TLD or a punycode `xn--` TLD
 *   - no whitespace, quoted local parts or IP-literal domains
 *
 * Internationalized domains must be entered in punycode (`xn--…`), which is
 * also what Cognito stores.
 */

const MAX_EMAIL_LENGTH = 254
const MAX_LOCAL_LENGTH = 64
const MAX_LABEL_LENGTH = 63

const LOCAL_PART = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/
const DOMAIN_LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/
const TOP_LEVEL_DOMAIN = /^(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{1,59})$/

/** Zero-width characters that sneak in when an address is pasted from a document or chat. */
const INVISIBLE_CHARACTERS = /[\u200B-\u200D\u2060\uFEFF]/g

/**
 * Removes pasted zero-width characters and surrounding whitespace.
 * Case is preserved: whether Cognito treats usernames case-insensitively is a
 * user-pool setting, so the form must not decide it.
 */
export function normalizeEmail(raw: string): string {
  return raw.replace(INVISIBLE_CHARACTERS, '').trim()
}

/** True when `raw` (after {@link normalizeEmail}) is a deliverable-looking email address. */
export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw)
  if (!email || email.length > MAX_EMAIL_LENGTH) return false

  const at = email.indexOf('@')
  if (at <= 0 || at !== email.lastIndexOf('@')) return false

  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  if (local.length > MAX_LOCAL_LENGTH || !LOCAL_PART.test(local)) return false

  const labels = domain.split('.')
  if (labels.length < 2) return false
  if (!labels.every((label) => label.length <= MAX_LABEL_LENGTH && DOMAIN_LABEL.test(label))) {
    return false
  }

  return TOP_LEVEL_DOMAIN.test(labels[labels.length - 1])
}
