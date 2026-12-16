import { lateSeverity, SectionCard, ViewInLink } from '@edforge/ui'
import { navigateApp } from '@edforge/config/school-context-channel'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useFeesDue } from '../useFeesDue'

const WARN = 'text-[rgb(var(--state-warning-fg))]'
const DANGER = 'text-[rgb(var(--state-danger-fg))]'

/** What the family owes now and how late, as one figure and one line; the account in Finance has the rest. */
export function FeesSection({ studentId, settings, today }: { studentId: string; settings: ResolvedSettings; today: string }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const { loading, owed, late, hasAccount } = useFeesDue(studentId, today)
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.${key}`, o)
  if (loading) return null
  const title = k('page.fees.title')
  const account = `/finance/accounts/${encodeURIComponent(studentId)}`
  return (
    <SectionCard
      role="region"
      aria-label={title}
      title={title}
      footer={hasAccount ? <ViewInLink href={account} onPress={() => navigateApp(account)}>{k('page.fees.viewFinance')}</ViewInLink> : undefined}
    >
      {owed > 0 ? (
        <div>
          <p className="text-3xl font-semibold tabular-nums text-[rgb(var(--text-primary))]">{formatWhole(owed)}</p>
          <p className={`mt-1 text-base ${late && lateSeverity(late.days) === 'danger' ? DANGER : WARN}`}>
            {[t('studentProfile.glance.feesDue'), late ? k('late', { count: late.days, value: formatNumber(late.days) }) : ''].filter(Boolean).join(' · ')}
          </p>
        </div>
      ) : (
        <p className="text-base text-[rgb(var(--text-secondary))]">{k(hasAccount ? 'nothingOwed' : 'noAccount')}</p>
      )}
    </SectionCard>
  )
}
