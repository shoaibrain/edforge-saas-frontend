/**
 * Cognito user-pool password policy, mirrored client-side so people see which
 * rules a new password still misses before Cognito rejects it.
 *
 * Shared by the first-sign-in "Set a new password" step (LoginPage) and the
 * reset step on ForgotPasswordPage. Labels are i18n keys in the `auth`
 * namespace with English fallbacks.
 */

export interface PasswordRule {
  key: 'length' | 'upper' | 'lower' | 'digit' | 'special'
  /** i18n key in the `auth` namespace */
  labelKey: string
  /** English fallback for the label */
  fallback: string
  test: (password: string) => boolean
}

export const PASSWORD_MIN_LENGTH = 8

export const PASSWORD_RULES: readonly PasswordRule[] = [
  { key: 'length', labelKey: 'passwordRules.length', fallback: 'At least 8 characters', test: (p) => p.length >= PASSWORD_MIN_LENGTH },
  { key: 'upper', labelKey: 'passwordRules.upper', fallback: 'Uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { key: 'lower', labelKey: 'passwordRules.lower', fallback: 'Lowercase letter', test: (p) => /[a-z]/.test(p) },
  { key: 'digit', labelKey: 'passwordRules.digit', fallback: 'Number', test: (p) => /[0-9]/.test(p) },
  { key: 'special', labelKey: 'passwordRules.special', fallback: 'Special character', test: (p) => /[^A-Za-z0-9]/.test(p) },
]

export function passwordMeetsPolicy(password: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(password))
}
