/**
 * Fee setup (F-9, review screen "Fee setup"): where the school says what it
 * charges and how families may pay. Three parts on one page: Fees (by
 * class: a class, then its fees, each with how often, who pays and how
 * much), Discounts (the ones that apply on their own apart from the ones
 * someone grants), and Ways to pay (every method by name; online ones show
 * whether they are connected and on).
 *
 * Route: /finance/configuration/fee-structures. The old discount-rules and
 * payment-gateways URLs land on its tabs (the shell's legacy table). Staff
 * who manage billing only: a vice principal has no way in. The URL holds the
 * state (validateFeesSearch).
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Banknote } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, EmptyState, ErrorState, GroupedListSkeleton, SegmentedControl, cn, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { useCurrency } from '@edforge/types/use-currency'
import type { DiscountRule } from '@edforge/types'
import { useAcademicYears, useDeleteDiscountRule, useDiscountRules, useFeeStructureUsage, useFeeStructures, useGatewayConfigs, useSaveGatewayConfig } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolGradeOptions } from '../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../hooks/useYearLabel'
import { appliesToGrade, calendarKind, catalogEntries, usageById, type CatalogEntry, type FeesSearch } from '../../lib/finance'
import { schoolDateOptions } from '../../utils/format-date'
import { financeErrorMessage } from '../../lib/finance-error-messages'
import { methodName } from '../../lib/finance-words'
import { gradeLabelOf } from '../../components/billing/generate-invoice/labels'
import { FeeQuickLook, type FeeAction } from '../../components/configuration/fees-page/FeeQuickLook'
import { FeeActionDialog } from '../../components/configuration/fees-page/FeeActionDialog'
import { FeeAssignmentsDrawer } from '../../components/configuration/fee-assignments/FeeAssignmentsDrawer'
import { DiscountRuleQuickLook } from '../../components/configuration/discount-rules/DiscountRuleQuickLook'
import { DeleteDiscountRuleDialog } from '../../components/configuration/discount-rules/DeleteDiscountRuleDialog'
import { SetupFrame } from '../../components/configuration/SetupFrame'
import { FeesPanel } from '../../components/configuration/fee-setup/FeesPanel'
import { DiscountsPanel } from '../../components/configuration/fee-setup/DiscountsPanel'
import { WaysToPayPanel } from '../../components/configuration/fee-setup/WaysToPayPanel'
import { ConnectMethodSheet } from '../../components/configuration/fee-setup/ConnectMethodSheet'
import type { OnlineMethod } from '../../components/configuration/fee-setup/gateway-fields'

type Tab = 'fees' | NonNullable<FeesSearch['tab']>

export default function FeeStructuresPage() {
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feeSetup.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as FeesSearch
  const tab: Tab = search.tab ?? 'fees'
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const calendar = calendarKind(settings.calendarSystem)
  const dates = schoolDateOptions(settings, i18n.language)
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => (settingsReady ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const canManage = usePermission('manage', 'billing', schoolId || undefined)
  const canCreate = usePermission('create', 'billing', schoolId || undefined)
  const canEdit = usePermission('edit', 'billing', schoolId || undefined)
  const canDelete = usePermission('delete', 'billing', schoolId || undefined)
  const change = online

  const set = (patch: Partial<FeesSearch>) =>
    void navigate({ to: '/configuration/fee-structures', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: labelOf } = useYearLabel()
  const feesQuery = useFeeStructures(schoolId)
  const usageQuery = useFeeStructureUsage(schoolId, year?.name)
  const usage = usageQuery.data && !usageQuery.data.truncated ? usageById(usageQuery.data.items) : null
  const { gradeCodes } = useSchoolGradeOptions(schoolId)
  // Each tab reads only what it draws: the Fees tab opens without the discount rules.
  const rulesQuery = useDiscountRules(tab === 'discounts' ? schoolId : '')
  const removeRule = useDeleteDiscountRule(schoolId)
  const gatewaysQuery = useGatewayConfigs(canManage && tab === 'methods' ? schoolId : '')
  const saveGateway = useSaveGatewayConfig(schoolId)
  const gateways = Array.isArray(gatewaysQuery.data) ? gatewaysQuery.data : []

  const [action, setAction] = useState<{ row: CatalogEntry; action: Exclude<FeeAction, 'edit' | 'price' | 'assign'> } | null>(null)
  const [deleting, setDeleting] = useState<DiscountRule | null>(null)
  const [connecting, setConnecting] = useState<OnlineMethod | null>(null)
  const [toggling, setToggling] = useState<OnlineMethod | null>(null)

  const entries = useMemo(() => {
    const all = Array.isArray(feesQuery.data) ? feesQuery.data : []
    const yearFees = year ? all.filter((f) => f.academicYearId === year.yearId || (!f.academicYearId && f.academicYear === year.name)) : all
    return catalogEntries(yearFees, usage)
  }, [feesQuery.data, year, usageQuery.data]) // eslint-disable-line react-hooks/exhaustive-deps -- usage follows usageQuery.data
  const liveFees = entries.filter((e) => e.standing !== 'test' && e.standing !== 'retired')
  const firstWithFees = gradeCodes.find((g) => liveFees.some((e) => appliesToGrade(e.fee, g)))
  const grade = search.grade && gradeCodes.includes(search.grade) ? search.grade : firstWithFees ?? gradeCodes[0] ?? ''
  const selected = search.sel ? entries.find((e) => e.fee.id === search.sel) : undefined
  const assigning = search.assign ? entries.find((e) => e.fee.id === search.assign && e.fee.assignmentMode === 'opt_in')?.fee : undefined
  const rules = useMemo(() => (rulesQuery.data ?? []).filter((r) => !year || r.academicYearId === year.yearId), [rulesQuery.data, year])
  const rule = search.rule ? rules.find((r) => r.id === search.rule) : undefined

  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)
  const addFee = () => void navigate({ to: '/configuration/fee-structures/new' })

  const saveMethod = async (method: OnlineMethod, data: { isEnabled: boolean; isTestMode: boolean; credentials: Record<string, string> }, done: string) => {
    const name = methodName(method, t)
    try {
      await saveGateway.mutateAsync({ gateway: method, config: data })
      toast.success(done)
      return true
    } catch (err) {
      toast.error(financeErrorMessage(err, t) ?? k('methods.saveFailed', { name }))
      return false
    }
  }

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('studentAccount.selectSchool')}</div>
  if (!canManage) {
    return (
      <SetupFrame title={k('title')}>
        <EmptyState size="page" title={k('noAccess.title')} description={k('noAccess.body')} />
      </SetupFrame>
    )
  }

  const head = !phone && (
    <div className="flex flex-col gap-1">
      <h1 className="large-title m-0 text-[rgb(var(--text-primary))]">{k('title')}</h1>
      {year && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('year', { year: labelOf(year) })}</p>}
    </div>
  )
  const retry = (refetch: () => unknown) => (
    <Button variant="secondary" onClick={() => void refetch()}>
      {k('retry')}
    </Button>
  )

  const feesReady = settingsReady && feesQuery.isSuccess && !yearsQuery.isLoading
  const feesBody = feesQuery.isError ? (
    <ErrorState title={k('loadFailed')} description={k('loadFailedBody')} action={retry(feesQuery.refetch)} />
  ) : !feesReady ? (
    <div className="flex flex-col gap-4" aria-busy="true">
      <GroupedListSkeleton label={k('loading')} rows={6} />
    </div>
  ) : liveFees.length === 0 && entries.length === 0 ? (
    <EmptyState
      size="page"
      icon={<Banknote className="h-6 w-6" aria-hidden="true" />}
      title={k('empty.title')}
      description={k('empty.body')}
      action={
        canCreate && (
          <Button disabled={!change} onClick={addFee}>
            {gradeCodes[0] ? k('empty.action', { grade: gradeLabel(gradeCodes[0]) }) : k('empty.actionAny')}
          </Button>
        )
      }
    />
  ) : (
    <div className={cn(selected && 'grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]')}>
      <FeesPanel
        entries={entries}
        grades={gradeCodes}
        grade={grade}
        gradeLabel={gradeLabel}
        money={money}
        selectedId={search.sel}
        canChange={canCreate && change}
        onGrade={(g) => set({ grade: g, sel: undefined })}
        onOpen={(e) => set({ sel: e.fee.id })}
        onAdd={addFee}
      />
      {selected && (
        <div className="xl:sticky xl:top-4">
          <FeeQuickLook
            key={selected.fee.id}
            row={selected}
            schoolId={schoolId}
            grades={gradeCodes}
            calendar={calendar}
            lang={lang}
            money={money}
            gradeLabel={gradeLabel}
            onClose={() => set({ sel: undefined })}
            returnFocus={() => focusRow(selected.fee.id)}
            onAction={(a) =>
              !change
                ? undefined
                : a === 'assign'
                  ? set({ assign: selected.fee.id })
                  : a === 'edit' || a === 'price'
                    ? void navigate({ to: a === 'edit' ? '/configuration/fee-structures/$feeId/edit' : '/configuration/fee-structures/$feeId/price', params: { feeId: selected.fee.id } })
                    : setAction({ row: selected, action: a })
            }
          />
        </div>
      )}
    </div>
  )

  const discountsBody = rulesQuery.isError ? (
    <ErrorState title={k('discounts.loadFailed')} description={k('loadFailedBody')} action={retry(rulesQuery.refetch)} />
  ) : !rulesQuery.isSuccess || !settingsReady ? (
    <GroupedListSkeleton label={k('loading')} rows={4} />
  ) : (
    <div className={cn(rule && 'grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]')}>
      <DiscountsPanel
        rules={rules}
        money={money}
        selectedId={search.rule}
        onOpen={(r) => set({ rule: r.id })}
        onAdd={canCreate && change ? () => void navigate({ to: '/configuration/discount-rules/new' }) : undefined}
      />
      {rule && (
        <div className="xl:sticky xl:top-4">
          <DiscountRuleQuickLook
            key={rule.id}
            rule={rule}
            rules={rules}
            year={years.find((y) => y.yearId === rule.academicYearId)}
            dates={dates}
            money={money}
            onClose={() => set({ rule: undefined })}
            onEdit={canEdit && change ? () => void navigate({ to: '/configuration/discount-rules/$ruleId/edit', params: { ruleId: rule.id } }) : undefined}
            onDelete={canDelete && change ? () => setDeleting(rule) : undefined}
          />
        </div>
      )}
    </div>
  )

  const gatewaysRefused = readApiError(gatewaysQuery.error).status === 403
  const methodsBody = gatewaysQuery.isError && !gatewaysRefused ? (
    <ErrorState title={k('methods.loadFailed')} description={k('loadFailedBody')} action={retry(gatewaysQuery.refetch)} />
  ) : gatewaysQuery.isLoading ? (
    <GroupedListSkeleton label={k('loading')} rows={5} />
  ) : (
    <WaysToPayPanel
      configs={gateways}
      busy={toggling}
      disabled={!change || gatewaysRefused}
      onConnect={setConnecting}
      onToggle={(m, on) => {
        const config = gateways.find((c) => c.gateway === m)
        if (!config) return
        const name = methodName(m, t)
        setToggling(m)
        void saveMethod(m, { isEnabled: on, isTestMode: config.isTestMode, credentials: {} }, on ? k('methods.turnedOn', { name }) : k('methods.turnedOff', { name })).finally(() => setToggling(null))
      }}
    />
  )

  return (
    <SetupFrame title={k('title')} ownTitle>
      {head}
      {!online && (
        <p role="status" className="m-0 rounded-xl bg-[rgb(var(--background-tertiary))] px-4 py-2.5 text-sm text-[rgb(var(--text-secondary))]">
          {k('offline')}
        </p>
      )}
      <SegmentedControl
        aria-label={k('tabs.label')}
        className={cn('border-transparent', phone ? 'w-full' : 'self-start')}
        value={tab}
        onChange={(v) => set({ tab: v === 'fees' ? undefined : (v as FeesSearch['tab']), sel: undefined, rule: undefined })}
        tabs={[
          { id: 'fees', label: k('tabs.fees') },
          { id: 'discounts', label: k('tabs.discounts') },
          { id: 'methods', label: k('tabs.methods') },
        ]}
      />
      {tab === 'fees' ? feesBody : tab === 'discounts' ? discountsBody : methodsBody}

      {assigning && <FeeAssignmentsDrawer fee={assigning} schoolId={schoolId} onClose={() => set({ assign: undefined })} />}
      {action && (
        <FeeActionDialog
          row={action.row}
          action={action.action}
          schoolId={schoolId}
          money={money}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null)
            if (action.action === 'delete') set({ sel: undefined })
          }}
        />
      )}
      {deleting && (
        <DeleteDiscountRuleDialog
          rule={deleting}
          isPending={removeRule.isPending}
          onConfirm={async () => {
            await removeRule.mutateAsync(deleting.id)
            toast.success(t('discountRules.delete.success', { name: deleting.name }))
            setDeleting(null)
            set({ rule: undefined })
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      {connecting && (
        <ConnectMethodSheet
          method={connecting}
          name={methodName(connecting, t)}
          config={gateways.find((c) => c.gateway === connecting) ?? null}
          saving={saveGateway.isPending}
          onClose={() => setConnecting(null)}
          onSave={(data) => {
            const name = methodName(connecting, t)
            void saveMethod(connecting, data, k('methods.saved', { name })).then((ok) => ok && setConnecting(null))
          }}
        />
      )}
    </SetupFrame>
  )
}
