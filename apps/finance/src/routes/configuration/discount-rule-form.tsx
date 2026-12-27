/**
 * New discount rule (/finance/configuration/discount-rules/new) and Edit
 * discount rule (/finance/configuration/discount-rules/:ruleId/edit). Edit
 * reads the rule itself; a deleted rule is not edited.
 */
import { Link, useParams } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert } from '@edforge/ui'
import { readApiError } from '@edforge/api-client/errors'
import { useDiscountRule } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { FeeSetupOnly } from '../../lib/money/FeeSetupOnly'
import { DiscountRuleFormPage } from '../../components/configuration/discount-rules/DiscountRuleFormPage'

export function NewDiscountRulePage() {
  return <FeeSetupOnly><DiscountRuleFormPage /></FeeSetupOnly>
}

export function EditDiscountRulePage() {
  return <FeeSetupOnly><EditDiscountRule /></FeeSetupOnly>
}

function EditDiscountRule() {
  const { t } = useTranslation('payments')
  const k = (key: string) => t(`discountRules.form.${key}`)
  const { ruleId } = useParams({ strict: false }) as { ruleId: string }
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const query = useDiscountRule(schoolId, ruleId)
  const back = <Link to="/configuration/discount-rules" className="font-semibold underline">{k('back')}</Link>

  if (query.isLoading) return <p role="status" className="p-6 text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
  if (query.isError) {
    const missing = readApiError(query.error).status === 404
    return (
      <div className="p-6">
        <InlineAlert variant={missing ? 'info' : 'danger'}>
          <span className="flex flex-wrap items-center gap-3">
            {missing ? k('notFound') : k('failedLoad')}
            {missing ? back : <button type="button" className="font-semibold underline" onClick={() => void query.refetch()}>{t('discountRules.empty.retry')}</button>}
          </span>
        </InlineAlert>
      </div>
    )
  }
  if (!query.data) return null
  if (!query.data.isActive) {
    return (
      <div className="p-6">
        <InlineAlert variant="info">
          <span className="flex flex-wrap items-center gap-3">{k('deleted')}{back}</span>
        </InlineAlert>
      </div>
    )
  }
  return <DiscountRuleFormPage key={query.data.id} rule={query.data} />
}
