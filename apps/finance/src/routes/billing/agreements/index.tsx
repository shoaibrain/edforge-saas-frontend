/**
 * Agreements: the special terms families agreed with the school, read by
 * standing, not by month. One band (in force, agreed money, to do), the
 * toolbar, the standing chips, then the list or the term map with a quick
 * look beside it. Every figure comes from the school's agreements through
 * `lib/finance`; the URL holds the view. Route: /finance/agreements.
 *
 * Agreements is a linked page, not a place (P-3 `agreements`, S10-04): it
 * opens from the Finance overview, its head leads back with "‹ Finance" at
 * every width and holds New agreement, and the sidebar keeps Overview lit.
 */
import { carryName } from '@edforge/config/carried-name'
import { useMemo, useRef } from 'react'
import { Plus } from 'lucide-react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { usePermission } from '@edforge/abac'
import { InlineAlert, NoAccess, PageHero, PillSelect, SearchPill, Tabs, cn } from '@edforge/ui'
import { useAcademicYears, useSchoolAgreements } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { calendarKind, dayLabel, withPageReset, type AgreementsSearch, type PageSize } from '../../../lib/finance'
import { feeTypeLabel } from '../../../components/shared/fee-types'
import { AgreementsBand } from '../../../components/billing/agreements-list/AgreementsBand'
import { AgreementsList } from '../../../components/billing/agreements-list/AgreementsList'
import { AgreementQuickLook } from '../../../components/billing/agreements-list/AgreementQuickLook'
import { buildAgreementsView, type AgreementChip, type AgreementFlag, type AgreementRow } from '../../../components/billing/agreements-list/agreement-view'
import { CHIP, CHIP_OFF, CHIP_SELECTED } from '../../../components/shared/chip-styles'

const CHIPS: AgreementChip[] = ['in_force', 'draft', 'ended', 'all']

export default function AgreementsListPage() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementsList.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as AgreementsSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const can = useCanMoney(schoolId)
  // Anyone who views billing reads the agreements; only who manages billing starts one (Round 4, C-08).
  const managesBilling = usePermission('manage', 'billing', schoolId)
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })

  const set = (patch: Partial<AgreementsSearch>) =>
    void navigate({ to: '/agreements', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) }), replace: true })
  const listTop = useRef<HTMLDivElement>(null)

  const query = useSchoolAgreements(schoolId)
  const years = useAcademicYears(schoolId)
  const year = (years.data ?? []).find((y) => y.isCurrent) ?? years.data?.[0]
  const ready = settingsReady && query.isSuccess
  const money = (n: number) => (ready ? formatWhole(n) : '—')

  const items = useMemo(() => query.data?.items ?? [], [query.data])
  const view = useMemo(
    () => buildAgreementsView({ items, search, today, yearStart: year?.startDate?.slice(0, 10) ?? `${today.slice(0, 4)}-01-01`, calendar }),
    [items, search, today, year?.startDate, calendar],
  )
  const fees = useMemo(() => [...new Set(items.flatMap((a) => a.coveredFeeTypes))].sort(), [items])
  const selected = search.sel ? view.all.find((r) => r.agreement.id === search.sel) : undefined
  const chip: AgreementChip = search.chip ?? 'in_force'
  const searching = !!search.q?.trim()
  const showing = searching
    ? k('showing.search')
    : search.flag
      ? k('showing.flag', { what: k(`todo.${search.flag}`) })
      : k('showing.chip', { what: k(`chips.${chip}`).toLowerCase() })
  const filtered = searching || !!search.flag || !!search.fee || chip !== 'in_force'

  const open = (r: AgreementRow) => set({ sel: r.agreement.id })
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)

  const head = (
    <PageHero
      variant="page"
      className="pb-0 md:pb-0"
      back={{ label: k('back'), href: '/finance', onClick: () => void navigate({ to: '/' }), everyWidth: true }}
      title={k('band')}
      primary={managesBilling ? { label: k('newAgreement'), icon: <Plus className="h-4 w-4" aria-hidden="true" />, onClick: () => void navigate({ to: '/agreements/create' }) } : undefined}
    />
  )

  // A refusal is not a failed load: trying again can't change it.
  if ((query.error as { response?: { status?: number } } | null)?.response?.status === 403) return <NoAccess />

  if (query.isError) {
    return (
      <div className="flex flex-col gap-5 p-6">
        {head}
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {k('empty.error')}
            <button type="button" className="font-semibold underline" onClick={() => void query.refetch()}>{k('empty.retry')}</button>
          </span>
        </InlineAlert>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      {head}
      <AgreementsBand
        view={view}
        search={search}
        todayLabel={dayLabel(today, calendar, lang)}
        money={money}
        loading={!ready}
        onFlag={(flag: AgreementFlag) => set({ flag: search.flag === flag ? undefined : flag, q: undefined, sel: undefined })}
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-full sm:w-80" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined, sel: undefined, flag: undefined })} placeholder={k('toolbar.search')} />
        <PillSelect
          label={k('toolbar.fee')}
          value={search.fee ?? ''}
          active={!!search.fee}
          options={[{ value: '', label: k('toolbar.anyFee') }, ...fees.map((f) => ({ value: f, label: feeTypeLabel(t, f) }))]}
          onChange={(v) => set({ fee: v || undefined })}
        />
        <span className="flex-1" />
        <PillSelect
          label={k('toolbar.sort')}
          value={search.sort ?? ''}
          options={[
            { value: '', label: k('toolbar.sortStanding') },
            { value: 'owed', label: k('toolbar.sortOwed') },
            { value: 'ends', label: k('toolbar.sortEnds') },
            { value: 'newest', label: k('toolbar.sortNewest') },
          ]}
          onChange={(v) => set({ sort: (v || undefined) as AgreementsSearch['sort'] })}
        />
        <Tabs
          variant="segmented"
          aria-label={k('toolbar.view')}
          value={search.view ?? 'list'}
          onChange={(v) => set({ view: v === 'map' ? 'map' : undefined, sel: search.sel })}
          tabs={[
            { id: 'list', label: k('toolbar.list') },
            { id: 'map', label: k('toolbar.map') },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={k('chips.label')} className="flex flex-wrap gap-2">
          {CHIPS.map((c) => {
            const on = !searching && !search.flag && chip === c
            return (
              <button key={c} type="button" aria-pressed={on} className={cn(CHIP, on ? CHIP_SELECTED : CHIP_OFF)} onClick={() => set({ chip: c === 'in_force' ? undefined : c, flag: undefined, q: undefined, sel: undefined })}>
                {k(`chips.${c}`)} <b className="font-semibold tabular-nums">{ready ? view.chips[c] : '—'}</b>
              </button>
            )
          })}
        </div>
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{showing}</span>
      </div>

      {!ready ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
      ) : (
        <div ref={listTop} className={cn('scroll-mt-4', selected && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <AgreementsList
            rows={view.rows}
            view={search.view === 'map' ? 'map' : 'list'}
            compact={!!selected}
            calendar={calendar}
            lang={lang}
            money={money}
            selectedId={search.sel}
            onOpen={open}
            page={search.page}
            size={search.size ?? 50}
            onPage={(page) => {
              set({ page: page > 1 ? page : undefined })
              listTop.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
            }}
            onSize={(size) => set({ size: size === 50 ? undefined : (size as PageSize) })}
            emptyText={items.length === 0 ? k('empty.none') : k('empty.filtered')}
            onClear={filtered ? () => set({ q: undefined, flag: undefined, fee: undefined, chip: 'all' }) : undefined}
          />
          {selected && (
            <div className="xl:sticky xl:top-4">
              <AgreementQuickLook
                schoolId={schoolId}
                key={selected.agreement.id}
                row={selected}
                calendar={calendar}
                lang={lang}
                money={money}
                onClose={() => set({ sel: undefined })}
                returnFocus={() => focusRow(selected.agreement.id)}
                onOpen={() => void navigate({ to: '/agreements/$agreementId', params: { agreementId: selected.agreement.id } })}
                onPay={!can('take-payment') ? undefined : () => {
                  const kid = selected.kids[0]
                  void navigate({ to: '/payments/record', search: kid ? { studentId: kid.studentId } : {}, state: carryName(kid?.name) })
                }}
                onBill={!can('bill-students') ? undefined : () => {
                  const kid = selected.kids[0]
                  void navigate({ to: '/invoices/generate', search: kid ? { studentId: kid.studentId } : {}, state: carryName(kid?.name) })
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
