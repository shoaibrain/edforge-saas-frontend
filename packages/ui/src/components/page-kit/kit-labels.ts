import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { localDigits } from '@edforge/date-utils'

/**
 * The words the page kit shows on its own, read from `common.pageKit.*`
 * (bundled at startup) with English fallbacks, and counts in the reader's
 * digits ("३" under Nepali).
 */
export function useKitText() {
  const { t, i18n } = useTranslation('common')
  const lang = i18n.language
  return useMemo(
    () => ({
      lang,
      n: (value: number) => localDigits(value, lang),
      summary: t('pageKit.summary', { defaultValue: 'Summary' }),
    }),
    [t, lang],
  )
}
