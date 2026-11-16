/**
 * New agreement page (FB-2.9, redesigned).
 *
 * Route: /finance/agreements/create (finance router basepath `/finance`).
 * One page with a live summary (AgreementCreateForm). `?from=<agreementId>`
 * prefills it from a cancelled or expired agreement: the form reads that
 * agreement, so the URL carries no names or phone numbers.
 */

import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import { AgreementCreateForm } from '../../../components/billing/agreements/AgreementCreateForm'

export interface CreateAgreementSearch {
  /** The agreement to start from. */
  from?: string
}

export default function CreateAgreementPage() {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const search = useSearch({ strict: false }) as CreateAgreementSearch

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {t('agreement.selectSchool')}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <Link
        to="/agreements"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--text-secondary))] transition-colors hover:text-[rgb(var(--text-primary))]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('agreement.detail.back')}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">{t('agreement.wizard.title')}</h1>
        <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('agreement.form.description')}</p>
      </div>
      <AgreementCreateForm
        schoolId={schoolId}
        fromAgreementId={search.from}
        onComplete={(agreementId) => navigate({ to: '/agreements/$agreementId', params: { agreementId } })}
      />
    </div>
  )
}
