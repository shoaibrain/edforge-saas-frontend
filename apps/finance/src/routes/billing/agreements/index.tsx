/**
 * Agreements: the special terms families agreed with the school, read by
 * standing, not by month. One line under the title (in force, agreed money
 * and what needs doing, each to-do narrowing the list), then
 * the shared table (standing presets, the fee it replaces, list or cards)
 * with the quick look beside it. Every figure comes from the school's
 * agreements through `lib/finance`; the URL holds the view.
 * Route: /finance/agreements.
 *
 * Agreements is a linked page, not a place (P-3 `agreements`, S10-04): it
 * opens from the Finance overview, its head leads back with "‹ Finance" at
 * every width and holds New agreement, and the sidebar keeps Overview lit.
 */
import { carryName } from '@edforge/config/carried-name'
import { useCallback, useMemo } from 'react'
import { Plus } from 'lucide-react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { Button, DataTable, EmptyState, InlineAlert, PageHero, TableBeside, useIsPhone, useTableUrlState, type ListSearch, type TableView } from '@edforge/ui'
import { useAcademicYears, useSchoolAgreements } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { calendarKind, dayLabel, type AgreementsSearch } from '../../../lib/finance'
import { feeTypeLabel } from '../../../components/shared/fee-types'
import { SummaryLine } from '../../../components/shared/SummaryLine'
import { AgreementQuickLook } from '../../../components/billing/agreements-list/AgreementQuickLook'
import { agreementsSheet } from '../../../components/billing/agreements-list/agreements-sheet'
import { buildAgreementsView, type AgreementChip, type AgreementFlag, type AgreementRow } from '../../../components/billing/agreements-list/agreement-view'

const TODO: readonly AgreementFlag[] = ['draft', 'behind', 'not_billed', 'ending', 'test']

export default function AgreementsListPage() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementsList.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const phone = useIsPhone()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as AgreementsSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  // Anyone who views billing reads the agreements; only who manages billing starts one (Round 4, C-08).
  const managesBilling = usePermission('manage', 'billing', schoolId)
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const day = (iso: string) => dayLabel(iso, calendar, lang)

  const go = useCallback(
    (next: ListSearch & Partial<AgreementsSearch>) => void navigate({ to: '/agreements', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )

  const query = useSchoolAgreements(schoolId)
  const years = useAcademicYears(schoolId)
  const year = (years.data ?? []).find((y) => y.isCurrent) ?? years.data?.[0]
  const ready = settingsReady && query.isSuccess
  const money = (n: number) => (ready ? formatWhole(n) : '—')

  const items = useMemo(() => query.data?.items ?? [], [query.data])
  const fees = useMemo(() => [...new Set(items.flatMap((a) => a.coveredFeeTypes))].sort().map((f) => ({ value: f, label: feeTypeLabel(t, f) })), [items, t])
  const sheet = agreementsSheet({ k, money, day, fees })
  // A to-do under the title looks across every standing; a preset or a search puts it away.
  const tableGo = useCallback((next: ListSearch) => go({ ...next, ...(search.flag && (next.q !== search.q || next.chip !== search.chip) ? { flag: undefined } : {}) }), [go, search.flag, search.q, search.chip])
  const url = useTableUrlState(search as Record<string, unknown>, tableGo, sheet)
  const q = url.query.q?.trim() || undefined
  const chip = url.preset as AgreementChip | undefined
  const fee = url.filter('fee')
  const view = useMemo(
    () => buildAgreementsView({ items, search: { q, chip, fee, flag: search.flag }, today, yearStart: year?.startDate?.slice(0, 10) ?? `${today.slice(0, 4)}-01-01`, calendar }),
    [items, q, chip, fee, search.flag, today, year?.startDate, calendar],
  )
  const rows = view.rows
  const filtered = !!q || !!search.flag || !!fee || (chip !== undefined && chip !== 'all')

  const openRow = !phone && search.sel ? view.all.find((r) => r.agreement.id === search.sel) : undefined
  const focusRow = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)?.focus())
  const openAgreement = (r: AgreementRow) => void navigate({ to: '/agreements/$agreementId', params: { agreementId: r.agreement.id } })
  const onOpen = (r: AgreementRow | undefined) => {
    if (r && phone) return openAgreement(r)
    const was = search.sel
    go({ sel: r && r.agreement.id !== was ? r.agreement.id : undefined })
    if (!r && was) focusRow(was)
  }

  const counts = q || fee || search.flag ? undefined : { '': view.chips.in_force, draft: view.chips.draft, ended: view.chips.ended, all: view.chips.all }
  const state = !ready ? (query.isError ? 'error' : 'loading') : rows.length > 0 ? null : filtered ? 'filtered' : 'empty'
  const retry = () => void query.refetch()
  const stateView =
    state === 'error' ? (
      <InlineAlert variant="danger">
        <span className="flex flex-wrap items-center justify-between gap-3">
          {k('empty.error')}
          <Button variant="outline" size="sm" onClick={retry}>{k('empty.retry')}</Button>
        </span>
      </InlineAlert>
    ) : state === 'empty' ? (
      <EmptyState className="rounded-2xl bg-background-secondary" title={k('empty.none')} />
    ) : state === 'filtered' ? (
      <EmptyState
        className="rounded-2xl bg-background-secondary"
        title={k('empty.filtered')}
        action={<Button variant="outline" size="sm" onClick={() => go({ q: undefined, flag: undefined, fee: undefined, chip: 'all' })}>{k('empty.clear')}</Button>}
      />
    ) : undefined

  const b = view.band
  const summary = [
    k('line.inForce', { count: b.agreements, children: b.children }),
    k('line.agreed', { amount: money(b.agreed) }),
    ...TODO.filter((f) => view.flags[f] > 0).map((f) => ({
      label: k(`todo.${f}`, { count: view.flags[f] }),
      pressed: search.flag === f,
      onPress: () => go({ flag: search.flag === f ? undefined : f, chip: 'all', q: undefined, sel: undefined }),
    })),
  ]

  const viewMode: TableView = search.view === 'cards' ? 'cards' : 'list'

  return (
    <div className="flex flex-col gap-5 p-6">
      <PageHero
        variant="page"
        className="pb-0 md:pb-0"
        back={{ label: k('back'), href: '/finance', onClick: () => void navigate({ to: '/' }), everyWidth: true }}
        title={k('title')}
        description={ready ? <SummaryLine parts={summary} /> : undefined}
        descriptionBelow
        summary={ready ? <p className="m-0 text-sm text-[rgb(var(--text-secondary))]"><SummaryLine parts={summary} /></p> : undefined}
        primary={managesBilling ? { label: k('newAgreement'), icon: <Plus className="h-4 w-4" aria-hidden="true" />, onClick: () => void navigate({ to: '/agreements/create' }) } : undefined}
      />
      <TableBeside
        kind="quick"
        side={
          openRow ? (
            <AgreementQuickLook
              key={openRow.agreement.id}
              row={openRow}
              calendar={calendar}
              lang={lang}
              money={money}
              onClose={() => onOpen(undefined)}
              returnFocus={() => focusRow(openRow.agreement.id)}
              onOpen={() => openAgreement(openRow)}
              onPay={() => {
                const kid = openRow.kids[0]
                void navigate({ to: '/payments/record', search: kid ? { studentId: kid.studentId } : {}, state: carryName(kid?.name) })
              }}
              onBill={() => {
                const kid = openRow.kids[0]
                void navigate({ to: '/invoices/generate', search: kid ? { studentId: kid.studentId } : {}, state: carryName(kid?.name) })
              }}
            />
          ) : undefined
        }
      >
        <DataTable
          sheet={sheet}
          rows={rows}
          url={url}
          counts={counts}
          total={counts ? view.chips[chip ?? 'in_force'] : undefined}
          openId={openRow?.agreement.id}
          onOpen={onOpen}
          view={viewMode}
          onView={(v) => go({ view: v === 'cards' ? 'cards' : undefined })}
          state={state}
          onRetry={retry}
          stateView={stateView}
        />
      </TableBeside>
    </div>
  )
}
