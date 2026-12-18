/**
 * Every agreement that has named this student at the school, each version
 * and status, newest first, with a status filter the server applies. The
 * route needs billing:manage, so the account page shows this card only to
 * people who may manage billing; agreements turned off (404) hide it.
 */
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Select } from '@edforge/ui'
import { readApiError } from '@edforge/api-client/errors'
import { useStudentAgreements } from '@edforge/finance-services'
import type { AgreementStatus } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { schoolDateParts } from '@edforge/date-utils'
import { schoolDateOptions } from '../../../utils/format-date'
import { FinanceWordMark } from '../../shared'
import { planWord } from '../../../lib/finance-words'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

const STATUSES: readonly AgreementStatus[] = ['active', 'draft', 'expired', 'cancelled', 'superseded']

export function AccountAgreementHistory({ schoolId, studentId, settings }: {
  schoolId: string
  studentId: string
  settings: ResolvedSettings
}) {
  const { t, i18n } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentAccount.agreementHistory.${key}`, vals(o))
  const dates = { ...schoolDateOptions(settings, i18n.language), secondary: true }
  const [status, setStatus] = useState<AgreementStatus | 'all'>('all')
  const query = useStudentAgreements(schoolId, studentId, status === 'all' ? undefined : status)
  const refusal = query.isError ? readApiError(query.error).status : undefined
  if (refusal === 404) return null

  const items = [...(query.data ?? [])].sort((a, b) =>
    a.effectiveFrom === b.effectiveFrom ? (b.termsVersion ?? 0) - (a.termsVersion ?? 0) : a.effectiveFrom < b.effectiveFrom ? 1 : -1,
  )

  return (
    <section aria-label={k('title')} className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <h2 className="flex-1 text-sm font-semibold text-[rgb(var(--text-primary))]">{k('title')}</h2>
        <Select
          size="sm"
          className="w-36"
          value={status}
          onChange={(value) => setStatus((value as AgreementStatus | 'all' | null) ?? 'all')}
          options={[{ value: 'all', label: k('all') }, ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]}
          aria-label={k('filter')}
        />
      </div>
      {query.isLoading ? (
        <p role="status" className="px-4 py-3 text-sm text-[rgb(var(--text-tertiary))]">{k('loading')}</p>
      ) : query.isError ? (
        <p role="alert" className="px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          {refusal === 403 ? k('forbidden') : k('failed')}{' '}
          {refusal !== 403 && (
            <button type="button" className="font-semibold underline" onClick={() => void query.refetch()}>{k('retry')}</button>
          )}
        </p>
      ) : items.length === 0 ? (
        <p className="px-4 py-3 text-sm text-[rgb(var(--text-tertiary))]">{status === 'all' ? k('none') : k('noneStatus')}</p>
      ) : (
        <ul>
          {items.map((a) => {
            const from = schoolDateParts(a.effectiveFrom, 'medium', dates)
            const to = schoolDateParts(a.effectiveTo, 'medium', dates)
            return (
              <li key={a.id} className="border-t border-[rgb(var(--border-primary))] first:border-t-0">
                <Link
                  to="/agreements/$agreementId"
                  params={{ agreementId: a.id }}
                  className="flex items-start gap-3 px-4 py-2.5 text-sm hover:bg-[rgb(var(--background-tertiary))]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-[rgb(var(--text-primary))]">{a.title}</span>
                    <span className="block text-xs text-[rgb(var(--text-secondary))]">
                      {t('agreement.effectivePeriod', { from: from?.primary ?? '—', to: to?.primary ?? '—' })}
                    </span>
                    {from?.secondary && to?.secondary && (
                      <span className="block text-xs text-[rgb(var(--text-tertiary))]">{`${from.secondary} – ${to.secondary}`}</span>
                    )}
                    {a.termsVersion != null && (
                      <span className="block text-xs text-[rgb(var(--text-tertiary))]">{t('agreement.termsVersion', vals({ version: a.termsVersion }))}</span>
                    )}
                  </span>
                  <FinanceWordMark word={planWord(a.status, t)} />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
