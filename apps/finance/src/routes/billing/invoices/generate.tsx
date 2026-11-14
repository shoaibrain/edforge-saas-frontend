/**
 * Generate invoices — one page for both ways of billing: One student, or a
 * Batch of whole grades or picked students (`?mode=batch`).
 */

import { useCallback } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { SegmentedControl } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import { Batch, OneStudent } from '../../../components/billing/generate-invoice'

export default function GenerateInvoicesPage() {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const search = useSearch({ strict: false }) as { mode?: string; studentId?: string; studentName?: string }
  const mode = search.mode === 'batch' ? 'batch' : 'one'

  const setMode = (next: string) =>
    void navigate({
      to: '/invoices/generate',
      search: next === 'batch' ? { mode: 'batch' } : {},
      replace: true,
    })

  const dropDeepLink = useCallback(
    () => void navigate({ to: '/invoices/generate', search: {}, replace: true }),
    [navigate],
  )

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {t('generateInvoices.selectSchool')}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">{t('generateInvoices.title')}</h1>
          <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">
            {t(mode === 'batch' ? 'generateInvoices.descriptionBatch' : 'generateInvoices.descriptionOne')}
          </p>
        </div>
        <SegmentedControl
          aria-label={t('generateInvoices.modeAria')}
          value={mode}
          onChange={setMode}
          tabs={[
            { id: 'one', label: t('generateInvoices.modeOne') },
            { id: 'batch', label: t('generateInvoices.modeBatch') },
          ]}
        />
      </div>

      {mode === 'batch' ? (
        <Batch schoolId={schoolId} />
      ) : (
        <OneStudent
          schoolId={schoolId}
          initialStudent={search.studentId ? { studentId: search.studentId, studentName: search.studentName } : undefined}
          onDeepLinkUsed={dropDeepLink}
          onSwitchToBatch={() => setMode('batch')}
        />
      )}
    </div>
  )
}
