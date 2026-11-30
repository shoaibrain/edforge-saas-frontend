import { useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { localDigits } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'

/** `go(href)` is a press handler that routes in-app, query string included. */
export function useGo(): (href: string) => () => void {
  const navigate = useNavigate()
  return useCallback((href: string) => () => void navigate({ href }), [navigate])
}

/** A count in the UI language's digits. */
export function useNum(): (n: number) => string {
  const { i18n } = useTranslation()
  return useCallback((n: number) => localDigits(n, i18n.language), [i18n.language])
}
