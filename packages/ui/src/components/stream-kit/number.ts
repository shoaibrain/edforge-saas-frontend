import { useTranslation } from 'react-i18next'
import { localDigits } from '@edforge/date-utils'

/** Small counts (seats, minutes, a day of the month) in the reader's digits. */
export function useLocalNumber(): (value: number | string) => string {
  const { i18n } = useTranslation('common')
  return (value) => localDigits(String(value), i18n.language)
}
