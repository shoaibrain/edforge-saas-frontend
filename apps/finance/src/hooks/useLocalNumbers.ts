import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'

/**
 * i18n values with every number in the UI language's digits. i18next reads
 * the text from `replace` while `count` stays a number and still picks the
 * plural form. English values pass through untouched.
 */
export function localValues(values: Record<string, unknown> | undefined, language: string | undefined): Record<string, unknown> | undefined {
  if (!values || !language || !/^ne(\b|[-_])/i.test(language)) return values
  const replace = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === 'number' ? localDigits(value, language) : value]))
  return { ...values, replace }
}

/** Counts, years and other numbers as the UI language writes them: Devanagari in Nepali, as money and dates already are. */
export function useLocalNumbers() {
  const { i18n } = useTranslation()
  const language = i18n?.language
  return useMemo(
    () => ({
      num: (value: number | string) => localDigits(value, language),
      vals: (values?: Record<string, unknown>) => localValues(values, language),
    }),
    [language],
  )
}
