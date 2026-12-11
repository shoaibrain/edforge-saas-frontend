/**
 * English / नेपाली switch for the signed-out pages (sign in, password reset).
 * Two real buttons in a labelled group; each label is in its own script and
 * carries its own `lang`. The choice stays on this device and is never saved
 * to an account, because nobody is signed in yet.
 */

import { normalizePlatformLanguage, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { useSignedOutLanguage } from '../../hooks/useLanguagePreference'

const OPTIONS: ReadonlyArray<{ language: SupportedLanguage; label: string }> = [
  { language: 'en', label: 'English' },
  { language: 'ne', label: 'नेपाली' },
]

export function LanguageSwitch() {
  const { t, i18n } = useTranslation('auth')
  const setLanguage = useSignedOutLanguage()
  const current = normalizePlatformLanguage(i18n.language)

  return (
    <div className="si-lang" role="group" aria-label={t('language.label', 'Language')}>
      {OPTIONS.map(({ language, label }) => (
        <button
          key={language}
          type="button"
          lang={language}
          className="si-lang-option"
          aria-pressed={current === language}
          onClick={() => setLanguage(language)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
