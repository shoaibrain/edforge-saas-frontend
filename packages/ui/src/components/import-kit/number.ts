import { createContext, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { localDigits } from '@edforge/date-utils'

export type FormatNumber = (value: number) => string

export const ImportNumberContext = createContext<FormatNumber | null>(null)

export function useImportNumber(): FormatNumber {
  const format = useContext(ImportNumberContext)
  const { i18n } = useTranslation('common')
  return format ?? ((value: number) => localDigits(String(value), i18n.language))
}
