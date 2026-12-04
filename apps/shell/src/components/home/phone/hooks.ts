import { useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useCurrency } from '@edforge/types/use-currency'
import { localDigits } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useSettings } from '../../../lib/shell-context'

/** `go(href)` is a press handler that routes in-app, query string included. */
export function useGo(): (href: string) => () => void {
  const navigate = useNavigate()
  return useCallback((href: string) => () => void navigate({ href }), [navigate])
}

/** A count, or a clock time, in the UI language's digits. */
export function useNum(): (n: number | string) => string {
  const { i18n } = useTranslation()
  return useCallback((n: number | string) => localDigits(n, i18n.language), [i18n.language])
}

/** A whole amount in the school's currency and the UI language's digits: "NPR 1,84,500". */
export function useWholeMoney(): (amount: number) => string {
  const settings = useSettings()
  const { i18n } = useTranslation()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  return (amount: number) => localDigits(formatWhole(amount), i18n.language)
}
