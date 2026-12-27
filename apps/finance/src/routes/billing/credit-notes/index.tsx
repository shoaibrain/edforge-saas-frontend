/**
 * Credit notes: scholarships, grants and fee waivers granted to students,
 * applied to their invoices. The band counts what is in effect, left and
 * applied over every note of the school; the toolbar filters by state and
 * kind on the server; the list reads page by page; a row opens the quick
 * look, which applies or cancels the note. Create, apply and cancel refresh
 * the band and the list together. The URL holds the view.
 * Route: /finance/credit-notes.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { ErrorState, InlineAlert, PillSelect, cn } from '@edforge/ui'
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
import { CREDIT_NOTE_STATUSES, CREDIT_NOTE_TYPES, calendarKind, dayLabel, type CreditNotesSearch } from '../../../lib/finance'
import { CreditNotesBand } from '../../../components/billing/credit-notes/CreditNotesBand'
import { CreditNotesList } from '../../../components/billing/credit-notes/CreditNotesList'
import { CreditNoteQuickLook } from '../../../components/billing/credit-notes/CreditNoteQuickLook'
import { ApplyCreditNoteDialog } from '../../../components/billing/credit-notes/ApplyCreditNoteDialog'
import { CancelCreditNoteDialog } from '../../../components/billing/credit-notes/CancelCreditNoteDialog'
import { bandOf, canApply } from '../../../components/billing/credit-notes/credit-note-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export default function CreditNotesPage() {
  const { t, i18n } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`creditNotes.${key}`, vals(o))
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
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

  const set = (patch: Partial<CreditNotesSearch>) =>
    void navigate({ to: '/credit-notes', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })

  const filters = { status: search.status, type: search.type }
  const filtered = !!search.status || !!search.type
  const school = useSchoolCreditNotes(schoolId)
  const list = useCreditNotes(schoolId, filters)
  const fromList = list.items.find((n) => n.id === search.sel) ?? school.data?.items.find((n) => n.id === search.sel)
  const detail = useCreditNote(schoolId, search.sel, { enabled: !!search.sel && !fromList && !list.isLoading })
  const selected: CreditNote | undefined = fromList ?? detail.data
  const students = useStudentNames(schoolId, [...list.items.map((n) => n.studentId), selected?.studentId])
  const names = { ...students.names, ...Object.fromEntries(students.failed.map((id) => [id, t('loadFailed.name')])) }
  const approvers = useUserDisplayNames([selected?.approvedBy])
  const invoiceNumbers = useInvoiceNumbers(schoolId, (selected?.appliedToInvoices ?? []).map((a) => a.invoiceId))
  const apply = useApplyCreditNote(schoolId)
  const cancel = useCancelCreditNote(schoolId)
  const [applying, setApplying] = useState<CreditNote | null>(null)
  const [cancelling, setCancelling] = useState<CreditNote | null>(null)

  const ready = settingsReady && !!school.data
  const money = (n: number) => (settingsReady ? formatWhole(n) : '—')
  const band = useMemo(() => bandOf(school.data?.items ?? [], today), [school.data, today])

  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)

  return (
    <div className="flex flex-col gap-5 p-6">
      <h1 className="sr-only">{k('title')}</h1>
      <CreditNotesBand
        failed={school.isError && !school.data}
        band={band}
        todayLabel={dayLabel(today, calendarKind(settings.calendarSystem), lang)}
        money={money}
        loading={!ready}
        partial={!!school.data && !school.data.complete}
        applies={adjustmentsOn && canManage}
        onNew={approver ? () => void navigate({ to: '/credit-notes/new' }) : undefined}
      />
      {school.isError && !school.data && <ErrorState size="inline" title={t('loadFailed.creditTotals')} onRetry={() => void school.refetch()} />}
      {students.failed.length > 0 && <ErrorState size="inline" title={t('loadFailed.names')} onRetry={students.retry} />}

      <div className="flex flex-wrap items-center gap-2">
        <PillSelect
          label={k('toolbar.state')}
          value={search.status ?? ''}
          active={!!search.status}
          options={[{ value: '', label: k('toolbar.anyState') }, ...CREDIT_NOTE_STATUSES.map((s) => ({ value: s, label: k(`status.${s}`) }))]}
          onChange={(v) => set({ status: (v || undefined) as CreditNotesSearch['status'], sel: undefined })}
        />
        <PillSelect
          label={k('toolbar.type')}
          value={search.type ?? ''}
          active={!!search.type}
          options={[{ value: '', label: k('toolbar.anyType') }, ...CREDIT_NOTE_TYPES.map((ty) => ({ value: ty, label: k(`types.${ty}`) }))]}
          onChange={(v) => set({ type: (v || undefined) as CreditNotesSearch['type'], sel: undefined })}
        />
        <span className="flex-1" />
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('toolbar.order')}</span>
      </div>

      {list.isLoading ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
      ) : list.error && list.items.length === 0 ? (
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {k('empty.error')}
            <button type="button" className="font-semibold underline" onClick={() => void list.refetch()}>{k('empty.retry')}</button>
          </span>
        </InlineAlert>
      ) : (
        <div className={cn(selected && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <div className="flex min-w-0 flex-col gap-3">
            {list.error && (
              <InlineAlert variant="danger">
                <span className="flex flex-wrap items-center gap-3">
                  {k('empty.moreError')}
                  <button type="button" className="font-semibold underline" onClick={list.loadMore}>{k('empty.retry')}</button>
                </span>
              </InlineAlert>
            )}
            <CreditNotesList
              notes={list.items}
              names={names}
              today={today}
              dates={dates}
              money={money}
              selectedId={search.sel}
              onOpen={(n) => set({ sel: n.id })}
              hasMore={list.hasMore}
              loadingMore={list.isFetchingNextPage}
              onMore={list.loadMore}
              compact={!!selected}
              emptyText={filtered ? k('empty.filtered') : k('empty.none')}
              onClear={filtered ? () => set({ status: undefined, type: undefined }) : undefined}
            />
          </div>
          {selected && (
            <div className="xl:sticky xl:top-4">
              <CreditNoteQuickLook
                key={selected.id}
                note={selected}
                studentName={names[selected.studentId]}
                approverName={approvers[selected.approvedBy]}
                invoiceNumbers={invoiceNumbers}
                today={today}
                dates={dates}
                money={money}
                onClose={() => set({ sel: undefined })}
                returnFocus={() => focusRow(selected.id)}
                onApply={adjustmentsOn && canManage && canApply(selected, today) ? () => setApplying(selected) : undefined}
                onCancel={canDelete && selected.status === 'active' ? () => setCancelling(selected) : undefined}
              />
            </div>
          )}
        </div>
      )}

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
