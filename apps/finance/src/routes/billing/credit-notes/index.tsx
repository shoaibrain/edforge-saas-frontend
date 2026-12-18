/**
 * Credit notes: scholarships, grants and fee waivers granted to students,
 * applied to their invoices. The line under the title counts what is in
 * effect and left over every note of the school; the shared table's state presets
 * and kind filter go to the server; the list reads page by page as it
 * scrolls; a row opens the quick look, which applies or cancels the note. Create, apply and cancel refresh
 * the line and the list together. The URL holds the view.
 * Route: /finance/credit-notes.
 */
import { useCallback, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Button, DataTable, EmptyState, InlineAlert, PageHero, TableBeside, useTableUrlState, type ListSearch } from '@edforge/ui'
import { useIsConcessionApprover, usePermission } from '@edforge/abac'
import {
  useApplyCreditNote,
  useCancelCreditNote,
  useCreditNote,
  useCreditNotes,
  useInvoiceNumbers,
  useSchoolCreditNotes,
  useStudentNames,
  useUserDisplayNames,
} from '@edforge/finance-services'
import type { CreditNote } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { schoolDateOptions } from '../../../utils/format-date'
import { useChargeAdjustmentsEnabled } from '../../../lib/charge-adjustments'
import type { CreditNotesSearch } from '../../../lib/finance'
import { SummaryLine } from '../../../components/shared/SummaryLine'
import { creditNotesSheet } from '../../../components/billing/credit-notes/credit-notes-sheet'
import { CreditNoteQuickLook } from '../../../components/billing/credit-notes/CreditNoteQuickLook'
import { ApplyCreditNoteDialog } from '../../../components/billing/credit-notes/ApplyCreditNoteDialog'
import { CancelCreditNoteDialog } from '../../../components/billing/credit-notes/CancelCreditNoteDialog'
import { bandOf, canApply } from '../../../components/billing/credit-notes/credit-note-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export default function CreditNotesPage() {
  const { t, i18n } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`creditNotes.${key}`, vals(o))
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as CreditNotesSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const dates = schoolDateOptions(settings, i18n.language)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const approver = useIsConcessionApprover(schoolId)
  const canManage = usePermission('manage', 'billing', schoolId)
  const canDelete = usePermission('delete', 'billing', schoolId)
  const adjustmentsOn = useChargeAdjustmentsEnabled()

  const go = useCallback(
    (next: ListSearch) => void navigate({ to: '/credit-notes', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const school = useSchoolCreditNotes(schoolId)
  // The sheet's cells read the names once they are read below.
  let names: Record<string, string | undefined> = {}
  const sheet = creditNotesSheet({ k, money: (n) => (settingsReady ? formatWhole(n) : '—'), name: (id) => names[id], today, dates })
  const url = useTableUrlState(search as Record<string, unknown>, go, sheet)
  const status = url.preset as CreditNotesSearch['status']
  const type = url.filter('type') as CreditNotesSearch['type']
  const filtered = !!status || !!type
  const list = useCreditNotes(schoolId, { status, type })
  const fromList = list.items.find((n) => n.id === search.sel) ?? school.data?.items.find((n) => n.id === search.sel)
  const detail = useCreditNote(schoolId, search.sel, { enabled: !!search.sel && !fromList && !list.isLoading })
  const selected: CreditNote | undefined = fromList ?? detail.data
  names = useStudentNames(schoolId, [...list.items.map((n) => n.studentId), selected?.studentId]).names
  const approvers = useUserDisplayNames([selected?.approvedBy])
  const invoiceNumbers = useInvoiceNumbers(schoolId, (selected?.appliedToInvoices ?? []).map((a) => a.invoiceId))
  const apply = useApplyCreditNote(schoolId)
  const cancel = useCancelCreditNote(schoolId)
  const [applying, setApplying] = useState<CreditNote | null>(null)
  const [cancelling, setCancelling] = useState<CreditNote | null>(null)

  const ready = settingsReady && !!school.data
  const money = (n: number) => (settingsReady ? formatWhole(n) : '—')
  const band = useMemo(() => bandOf(school.data?.items ?? [], today), [school.data, today])
  const soFar = school.data && !school.data.complete ? ` ${k('line.soFar')}` : ''
  const summary = [
    `${k('line.active', { count: band.active, students: band.students })}${soFar}`,
    band.upcoming > 0 ? k('line.upcoming', { count: band.upcoming }) : '',
    band.granted > 0 ? `${k('line.left', { left: money(band.left), granted: money(band.granted) })}${soFar}` : '',
  ]
  const counts = useMemo(() => {
    if (!school.data?.complete || type) return undefined
    const out: Record<string, number> = { '': school.data.items.length }
    for (const n of school.data.items) out[n.status] = (out[n.status] ?? 0) + 1
    return out
  }, [school.data, type])

  const focusRow = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)?.focus())
  const onOpen = (n: CreditNote | undefined) => {
    const was = search.sel
    go({ sel: n && n.id !== was ? n.id : undefined })
    if (!n && was) focusRow(was)
  }

  const retry = () => void list.refetch()
  const failure = (words: string, onRetry: () => void) => (
    <InlineAlert variant="danger">
      <span className="flex flex-wrap items-center justify-between gap-3">
        {words}
        <Button variant="outline" size="sm" onClick={onRetry}>{k('empty.retry')}</Button>
      </span>
    </InlineAlert>
  )
  const state = list.isLoading || !settingsReady ? 'loading' : list.items.length > 0 ? null : list.error ? 'error' : filtered ? 'filtered' : 'empty'
  const stateView =
    state === 'error' ? (
      failure(k('empty.error'), retry)
    ) : state === 'empty' ? (
      <EmptyState className="rounded-2xl bg-background-secondary" title={k('empty.none')} />
    ) : state === 'filtered' ? (
      <EmptyState className="rounded-2xl bg-background-secondary" title={k('empty.filtered')} action={<Button variant="outline" size="sm" onClick={url.clear}>{k('empty.clear')}</Button>} />
    ) : undefined

  const quickLook = selected ? (
    <CreditNoteQuickLook
      key={selected.id}
      note={selected}
      studentName={names[selected.studentId]}
      approverName={approvers[selected.approvedBy]}
      invoiceNumbers={invoiceNumbers}
      today={today}
      dates={dates}
      money={money}
      onClose={() => onOpen(undefined)}
      returnFocus={() => focusRow(selected.id)}
      onApply={adjustmentsOn && canManage && canApply(selected, today) ? () => setApplying(selected) : undefined}
      onCancel={canDelete && selected.status === 'active' ? () => setCancelling(selected) : undefined}
    />
  ) : undefined

  return (
    <div className="flex flex-col gap-5 p-6">
      <PageHero
        variant="page"
        className="pb-0 md:pb-0"
        title={k('title')}
        description={ready ? <SummaryLine parts={summary} /> : undefined}
        descriptionBelow
        summary={ready ? <p className="m-0 text-sm text-[rgb(var(--text-secondary))]"><SummaryLine parts={summary} /></p> : undefined}
        primary={approver ? { label: k('new'), icon: <Plus className="h-4 w-4" aria-hidden="true" />, onClick: () => void navigate({ to: '/credit-notes/new' }) } : undefined}
      />
      {list.error && list.items.length > 0 && failure(k('empty.moreError'), list.loadMore)}
      <TableBeside kind="quick" side={quickLook} pushed={quickLook}>
        <DataTable
          sheet={sheet}
          rows={list.items}
          url={url}
          counts={counts}
          total={counts ? counts[status ?? ''] : undefined}
          openId={selected?.id}
          onOpen={onOpen}
          view={search.view === 'cards' ? 'cards' : 'list'}
          onView={(v) => go({ view: v === 'cards' ? 'cards' : undefined } as ListSearch)}
          sortOnDevice={false}
          state={state}
          onRetry={retry}
          stateView={stateView}
          foot={state ? undefined : list.hasMore ? k('footer.shownMore', { count: list.items.length }) : k('footer.shown', { count: list.items.length })}
          onEndReached={list.hasMore && !list.isFetchingNextPage && !list.error ? () => list.loadMore() : undefined}
          loadingMoreLabel={list.isFetchingNextPage ? k('footer.loading') : undefined}
        />
      </TableBeside>

      {applying && (
        <ApplyCreditNoteDialog
          schoolId={schoolId}
          target={{ from: 'note', note: applying }}
          today={today}
          dates={dates}
          money={money}
          isPending={apply.isPending}
          onConfirm={async (request, invoiceNumber) => {
            await apply.mutateAsync(request)
            toast.success(k('apply.success', { amount: money(request.amount), invoice: invoiceNumber }))
            setApplying(null)
          }}
          onClose={() => setApplying(null)}
        />
      )}
      {cancelling && (
        <CancelCreditNoteDialog
          note={cancelling}
          money={money}
          isPending={cancel.isPending}
          onConfirm={async () => {
            await cancel.mutateAsync(cancelling.id)
            toast.success(k('cancel.success'))
            setCancelling(null)
          }}
          onClose={() => setCancelling(null)}
        />
      )}
    </div>
  )
}
