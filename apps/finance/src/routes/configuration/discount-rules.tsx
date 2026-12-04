/**
 * Discount rules: the sibling discounts invoice generation takes off fees.
 * The band counts the current year's rules; the list groups every rule in
 * force by academic year; a row opens the quick look, which edits or deletes
 * it. New rule and Edit open their own pages. The URL holds the open row.
 * Route: /finance/configuration/discount-rules.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, cn } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import { useAcademicYears, useDeleteDiscountRule, useDiscountRules } from '@edforge/finance-services'
import type { DiscountRule } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { schoolDateOptions } from '../../utils/format-date'
import { useYearLabel } from '../../hooks/useYearLabel'
import type { DiscountRulesSearch } from '../../lib/finance'
import { DiscountRulesBand } from '../../components/configuration/discount-rules/DiscountRulesBand'
import { DiscountRulesList } from '../../components/configuration/discount-rules/DiscountRulesList'
import { DiscountRuleQuickLook } from '../../components/configuration/discount-rules/DiscountRuleQuickLook'
import { DeleteDiscountRuleDialog } from '../../components/configuration/discount-rules/DeleteDiscountRuleDialog'
import { yearGroups } from '../../components/configuration/discount-rules/discount-rule-model'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import { SetupFrame } from '../../components/configuration/SetupFrame'

export default function DiscountRulesPage() {
  const { t, i18n } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`discountRules.${key}`, vals(o))
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as DiscountRulesSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const dates = schoolDateOptions(settings, i18n.language)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const canCreate = usePermission('create', 'billing', schoolId)
  const canEdit = usePermission('edit', 'billing', schoolId)
  const canDelete = usePermission('delete', 'billing', schoolId)

  const set = (patch: Partial<DiscountRulesSearch>) =>
    void navigate({ to: '/configuration/discount-rules', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })

  const rulesQuery = useDiscountRules(schoolId)
  const yearsQuery = useAcademicYears(schoolId)
  const remove = useDeleteDiscountRule(schoolId)
  const [deleting, setDeleting] = useState<DiscountRule | null>(null)

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data])
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const groups = useMemo(() => yearGroups(rules, years), [rules, years])
  const current = years.find((y) => y.isCurrent)
  const { label: labelOf } = useYearLabel()
  const selected = search.sel ? rules.find((r) => r.id === search.sel) : undefined
  const money = (n: number) => (settingsReady ? formatWhole(n) : '—')
  const ready = rulesQuery.isSuccess && !yearsQuery.isLoading
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)
  const onNew = canCreate ? () => void navigate({ to: '/configuration/discount-rules/new' }) : undefined

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('studentAccount.selectSchool')}</div>
  return (
    <SetupFrame title={k('title')}>
      <DiscountRulesBand
        rules={current ? rules.filter((r) => r.academicYearId === current.yearId) : rules}
        yearName={current ? labelOf(current) : undefined}
        loading={!ready}
        onNew={onNew}
      />
      {yearsQuery.isError && <InlineAlert variant="warning">{k('empty.yearsError')}</InlineAlert>}

      {rulesQuery.isError ? (
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {k('empty.error')}
            <button type="button" className="font-semibold underline" onClick={() => void rulesQuery.refetch()}>{k('empty.retry')}</button>
          </span>
        </InlineAlert>
      ) : !ready ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
      ) : (
        <div className={cn(selected && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <DiscountRulesList
            groups={groups}
            rules={rules}
            money={money}
            selectedId={search.sel}
            compact={!!selected}
            onOpen={(rule) => set({ sel: rule.id })}
            empty={
              <>
                <p>{k('empty.none')}</p>
                {onNew && <button type="button" className="mt-3 font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={onNew}>{k('new')}</button>}
              </>
            }
          />
          {selected && (
            <div className="xl:sticky xl:top-4">
              <DiscountRuleQuickLook
                key={selected.id}
                rule={selected}
                rules={rules}
                year={years.find((y) => y.yearId === selected.academicYearId)}
                dates={dates}
                money={money}
                onClose={() => set({ sel: undefined })}
                returnFocus={() => focusRow(selected.id)}
                onEdit={canEdit ? () => void navigate({ to: '/configuration/discount-rules/$ruleId/edit', params: { ruleId: selected.id } }) : undefined}
                onDelete={canDelete ? () => setDeleting(selected) : undefined}
              />
            </div>
          )}
        </div>
      )}

      {deleting && (
        <DeleteDiscountRuleDialog
          rule={deleting}
          isPending={remove.isPending}
          onConfirm={async () => {
            await remove.mutateAsync(deleting.id)
            toast.success(k('delete.success', { name: deleting.name }))
            setDeleting(null)
            set({ sel: undefined })
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </SetupFrame>
  )
}
