/**
 * New agreement (Wave 2, G4).
 *
 * Route: /finance/agreements/create (finance router basepath `/finance`).
 * One page: who and who pays, the term, the fees it replaces with each
 * child's standard for the term, the price, and its name; on the right the
 * letter as the family reads it, the checks, and Approve and start or Save
 * as draft. `?from=<agreementId>` starts from that agreement's children,
 * payer and fees; the URL carries no names or phone numbers.
 */
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useCurrency } from '@edforge/types/use-currency'
import { useShellTaskBarShown } from '@edforge/ui'
import { useAppStore } from '../../../stores/app.store'
import { NoAccess } from '@edforge/ui'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useNewAgreement } from '../../../components/billing/agreement-new/useNewAgreement'
import { FeesSection, NameSection, PriceSection, TermSection, WhoSection } from '../../../components/billing/agreement-new/NewAgreementSections'
import { NewAgreementSide } from '../../../components/billing/agreement-new/NewAgreementSide'

export interface CreateAgreementSearch {
  /** The agreement to start from. */
  from?: string
}

export default function CreateAgreementPage() {
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const can = useCanMoney(schoolId)
  if (!schoolId) {
    return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('agreement.selectSchool')}</div>
  }
  if (!can('bill-students')) return <NoAccess />
  return <NewAgreement schoolId={schoolId} />
}

function NewAgreement({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useTranslation('payments')
  const n = (key: string) => t(`agreementNew.${key}`)
  const navigate = useNavigate()
  // On a phone or tablet the shell's task bar already has Cancel.
  const taskBar = useShellTaskBarShown()
  const search = useSearch({ strict: false }) as CreateAgreementSearch
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  // Paisa only where there are any.
  const money = (v: number) => format(v, { decimals: Math.round(v * 100) % 100 === 0 ? 0 : 2 })
  const m = useNewAgreement(schoolId, search.from, (agreementId) => void navigate({ to: '/agreements/$agreementId', params: { agreementId } }))

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <nav aria-label={n('crumbs')} className="text-sm text-[rgb(var(--text-tertiary))]">
        <Link to="/agreements" className="hover:text-[rgb(var(--text-primary))]">{t('agreementPage.back')}</Link>
        <span aria-hidden="true"> › </span>
        <span>{n('title')}</span>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">{n('title')}</h1>
          <p className="mt-1 max-w-2xl text-sm text-[rgb(var(--text-secondary))]">{n('lede')}</p>
        </div>
        {!taskBar && <Link to="/agreements" className="rounded-lg border border-[rgb(var(--border-primary))] px-4 py-2 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">{n('cancel')}</Link>}
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <form className="flex min-w-0 flex-[999_1_560px] flex-col gap-4" aria-label={n('title')} onSubmit={(e) => e.preventDefault()}>
          <WhoSection m={m} schoolId={schoolId} />
          <TermSection m={m} calendarSystem={settings.calendarSystem} lang={lang} />
          <FeesSection m={m} money={money} />
          <PriceSection m={m} money={money} currency={settings.currency} />
          <NameSection m={m} />
        </form>
        <NewAgreementSide m={m} money={money} lang={lang} />
      </div>
    </div>
  )
}
