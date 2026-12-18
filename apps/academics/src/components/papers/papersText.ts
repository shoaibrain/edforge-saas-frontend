import { useCallback } from 'react'
import { formatSchoolDate } from '@edforge/date-utils'
import { readApiError } from '@edforge/api-client'
import type { PaperKind } from '@edforge/api-client/school-life'
import { useAcademicsI18n } from '../../lib/i18n'

const CODES = ['DOCUMENT_ON_LEGAL_HOLD', 'REPLACEMENT_PENDING', 'REPLACEMENT_SUPERSEDED', 'DOCUMENT_REPLACED', 'LEGAL_HOLD_NOT_ALLOWED']

/** The papers screen's words and dates in the UI language. */
export function usePapersText() {
  const { t, i18n } = useAcademicsI18n()
  const lang = i18n.language
  const p = useCallback((key: string, o?: Record<string, unknown>) => t(`papers.${key}`, o), [t])
  const kind = useCallback((k: PaperKind) => t(`papers.kind.${k}`), [t])
  const date = useCallback((iso: string) => formatSchoolDate(iso, 'long', { language: lang }), [lang])
  const error = useCallback(
    (e: unknown) => {
      const code = readApiError(e).code
      return p(code && CODES.includes(code) ? `errors.${code}` : 'errors.generic')
    },
    [p],
  )
  return { p, kind, date, error, lang }
}
