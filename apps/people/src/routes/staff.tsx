/**
 * People › Staff (/people/staff).
 *
 * A band (On staff · Set up to work · To do flags), search, job and sort,
 * the chips On staff · Working · On leave · Suspended · New this year · Left,
 * a row per person and a compact quick look (`?sel=`). Ticking rows docks a
 * selection bar (Give N logins, Export). The whole roster, the school's
 * leave and its classrooms are read once and shared with the overview; the
 * URL holds the view (validateStaffSearch).
 *
 * TenantAdmin and the school's leaders see readiness, logins and the flags;
 * other staff see the directory. Status changes and logins are TenantAdmin's.
 */
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Download, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { InlineAlert, PillSelect, SearchPill, SelectionContextBar, buttonVariants, cn } from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleRoster } from '../hooks/usePeopleData'
import { staffKeys } from '../hooks/useStaff'
import { staffService } from '../services/staff.service'
import { CHIPS, JOB_FAMILIES, filterRoster, jobKey, withPageReset, type PageSize, type PersonRow, type ProfileTab, type StaffChip, type StaffFlag, type StaffSearch } from '../lib/people'
import { StaffBand } from '../components/staff-list/StaffBand'
import { StaffList } from '../components/staff-list/StaffList'
import { StaffQuickLook } from '../components/staff-list/StaffQuickLook'
import type { QuickAction } from '../components/staff-list/quick-action'
import { EditStaffModal, EmploymentStatusDialog, GiveLoginDialog } from '../components/staff'

const CHIP = 'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const CHIP_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.75)]'
const CHIP_ON = 'border-transparent bg-[rgb(var(--area-people-soft))] text-[rgb(var(--area-people-ink))] font-semibold'

export default function StaffPage() {
  const { t } = useTranslation('people')
  const navigate = useNavigate()
  const qc = useQueryClient()
  const search = useSearch({ strict: false }) as StaffSearch
  const schoolId = useActiveSchoolId()
  const isAdmin = useIsTenantAdmin()
  const isLead = useIsSchoolLead(schoolId)
  const { rows: all, counts, today, ready, error, refetch, truncated, leaveMissing } = usePeopleRoster(schoolId)
  const listTop = useRef<HTMLDivElement>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [giveLoginFor, setGiveLoginFor] = useState<PersonRow | null>(null)
  const [statusFor, setStatusFor] = useState<{ row: PersonRow; back?: boolean } | null>(null)
  const [editFor, setEditFor] = useState<PersonRow | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)

  const set = (patch: Partial<StaffSearch>) =>
    void navigate({ to: '/staff', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset<StaffSearch>(patch) }), replace: true })

  const chip: StaffChip = search.chip ?? 'staff'
  const rows = useMemo(
    () => filterRoster(all, { text: search.q, chip, flag: search.flag, job: search.job, sort: search.sort }),
    [all, search.q, chip, search.flag, search.job, search.sort],
  )
  const selected = search.sel ? all.find((r) => r.id === search.sel) : undefined
  const selectedShown = selected && rows.some((r) => r.id === selected.id) ? selected : undefined
  const searching = !!search.q?.trim()
  const filtered = searching || !!search.flag || !!search.job || chip !== 'staff'
  const showing = searching
    ? t('staffList.showing.search', { count: rows.length })
    : search.flag
      ? t('staffList.showing.flag', { count: rows.length, what: t(`flags.${search.flag}`, { count: rows.length }) })
      : t('staffList.showing.chip', { count: rows.length, what: t(`chips.${chip}`).toLowerCase() })
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)
  const openProfile = (row: PersonRow, tab?: ProfileTab) => void navigate({ to: '/staff/$staffId', params: { staffId: row.id }, search: tab ? { tab } : {} })

  const onAction = (row: PersonRow, action: QuickAction) => {
    if (action === 'giveLogin') setGiveLoginFor(row)
    else if (action === 'backToWorking') setStatusFor({ row, back: true })
    else if (action === 'addPhone' || action === 'completeRecord') setEditFor(row)
    else if (action === 'assignClassroom') openProfile(row, 'work')
    else openProfile(row, 'access')
  }

  const toCsv = (list: readonly PersonRow[]) => {
    const head = ['Name', 'Staff ID', 'Job', 'Job title', 'Email', 'Phone', 'Today', 'Classrooms', 'Set up', 'Login']
    const body = list.map((r) => [r.name, r.staff.staffUniqueId, r.staff.role, r.staff.title ?? '', r.staff.email, r.staff.phone ?? '', r.today.kind, r.teaching.classrooms.length, `${r.ready}/${r.readyOf}`, r.login])
    const csv = [head, ...body].map((line) => line.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `staff-${today}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const checkedRows = all.filter((r) => checked.has(r.id))
  const loginable = checkedRows.filter((r) => r.login === 'none' && r.onStaff && r.today.kind !== 'suspended')
  const giveLogins = async () => {
    setBulkBusy(true)
    let sent = 0
    const failed: string[] = []
    for (const r of loginable) {
      try {
        await staffService.giveLogin(r.id)
        sent += 1
      } catch {
        failed.push(r.name)
      }
    }
    setBulkBusy(false)
    void qc.invalidateQueries({ queryKey: staffKeys.all })
    if (sent) toast.success(t('staffList.bulk.sent', { count: sent }))
    if (failed.length) toast.error(t('staffList.bulk.failed', { count: failed.length, names: failed.join(', ') }))
    setChecked(new Set())
  }

  if (!schoolId) return null
  if (error) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{t('staffList.title')}</h1>
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {t('staffList.error')}
            <button type="button" className="font-semibold underline" onClick={refetch}>{t('staffList.retry')}</button>
          </span>
        </InlineAlert>
      </div>
    )
  }

  const directory = !isLead
  return (
    <div className="flex flex-col gap-5 p-6 pb-24">
      <h1 className="sr-only">{t('staffList.title')}</h1>
      {!directory && (
        <StaffBand
          counts={counts}
          loading={!ready}
          flag={search.flag}
          onFlag={(f: StaffFlag) => set({ flag: search.flag === f ? undefined : f, q: undefined, sel: undefined })}
          actions={
            <span className="flex gap-2">
              <button type="button" className={buttonVariants({ variant: 'outline', size: 'sm' })} onClick={() => toCsv(rows)} disabled={!ready}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {t('staffList.export')}
              </button>
              {isAdmin && (
                <button type="button" className={buttonVariants({ size: 'sm' })} onClick={() => void navigate({ to: '/staff/new' })}>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {t('staffList.add')}
                </button>
              )}
            </span>
          }
        />
      )}
      {leaveMissing && !directory && <InlineAlert variant="info">{t('staffList.leaveMissing')}</InlineAlert>}
      {truncated && <InlineAlert variant="warning">{t('staffList.truncated')}</InlineAlert>}

      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-80 max-w-full" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined, sel: undefined, flag: undefined })} placeholder={t('staffList.toolbar.search')} />
        <PillSelect
          label={t('staffList.toolbar.job')}
          value={search.job ?? ''}
          active={!!search.job}
          options={[{ value: '', label: t('staffList.toolbar.anyJob') }, ...JOB_FAMILIES.flatMap((f) => f.jobs).map((j) => ({ value: j, label: t(jobKey(j)) }))]}
          onChange={(v) => set({ job: v || undefined })}
        />
        <PillSelect
          label={t('staffList.toolbar.sort')}
          value={search.sort ?? ''}
          options={[
            { value: '', label: t('staffList.toolbar.sortName') },
            ...(directory ? [] : [{ value: 'ready', label: t('staffList.toolbar.sortReady') }]),
            { value: 'joined', label: t('staffList.toolbar.sortJoined') },
          ]}
          onChange={(v) => set({ sort: (v || undefined) as StaffSearch['sort'] })}
        />
        {directory && isAdmin && (
          <button type="button" className={cn(buttonVariants({ size: 'sm' }), 'ml-auto')} onClick={() => void navigate({ to: '/staff/new' })}>
            {t('staffList.add')}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={t('chips.label')} className="flex flex-wrap gap-2">
          {CHIPS.map((c) => {
            const on = !searching && !search.flag && chip === c
            return (
              <button key={c} type="button" aria-pressed={on} className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)} onClick={() => set({ chip: c === 'staff' ? undefined : c, flag: undefined, q: undefined, sel: undefined })}>
                {t(`chips.${c}`)} <b className="font-semibold tabular-nums opacity-80">{ready ? counts.chips[c] : '—'}</b>
              </button>
            )
          })}
        </div>
        <span className="text-xs text-[rgb(var(--text-tertiary))]" aria-live="polite">{ready ? showing : ''}</span>
      </div>

      {!ready ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{t('staffList.loading')}</p>
      ) : (
        <div ref={listTop} className={cn('scroll-mt-4', selectedShown && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <StaffList
            rows={rows}
            directory={directory}
            compact={!!selectedShown}
            selectedId={selectedShown?.id}
            onOpen={(r) => set({ sel: r.id, page: search.page })}
            checked={isAdmin ? checked : undefined}
            onCheck={(id, on) => setChecked((prev) => { const next = new Set(prev); if (on) next.add(id); else next.delete(id); return next })}
            onCheckPage={(ids, on) => setChecked((prev) => { const next = new Set(prev); ids.forEach((id) => (on ? next.add(id) : next.delete(id))); return next })}
            page={search.page}
            size={search.size ?? 25}
            onPage={(page) => {
              set({ page: page > 1 ? page : undefined })
              listTop.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
            }}
            onSize={(size) => set({ size: size === 25 ? undefined : (size as PageSize) })}
            emptyText={all.length === 0 ? t('staffList.empty.none') : t('staffList.empty.filtered')}
            onClear={filtered ? () => set({ q: undefined, flag: undefined, job: undefined, chip: undefined }) : undefined}
          />
          {selectedShown && (
            <div className="xl:sticky xl:top-4">
              <StaffQuickLook
                key={selectedShown.id}
                row={selectedShown}
                today={today}
                canManage={isAdmin}
                onClose={() => set({ sel: undefined, page: search.page })}
                returnFocus={() => focusRow(selectedShown.id)}
                onOpen={() => openProfile(selectedShown)}
                onAction={(a) => onAction(selectedShown, a)}
                onChangeStatus={() => setStatusFor({ row: selectedShown })}
              />
            </div>
          )}
        </div>
      )}

      {checked.size > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto w-fit max-w-[calc(100%-2rem)]">
          <SelectionContextBar
            selectedCount={checked.size}
            onClear={() => setChecked(new Set())}
            aria-label={t('staffList.bulk.label')}
            actions={[
              {
                id: 'logins',
                label: bulkBusy ? t('staffList.bulk.sending') : t('staffList.bulk.giveLogins', { count: loginable.length }),
                applicableIds: bulkBusy ? [] : loginable.map((r) => r.id),
                disabledReason: t('staffList.bulk.noneToGive'),
                onAction: () => void giveLogins(),
              },
              { id: 'export', label: t('staffList.bulk.export'), applicableIds: checkedRows.map((r) => r.id), onAction: () => toCsv(checkedRows) },
            ]}
          />
        </div>
      )}

      {giveLoginFor && <GiveLoginDialog staff={giveLoginFor.staff} onClose={() => setGiveLoginFor(null)} />}
      {statusFor && <EmploymentStatusDialog staff={statusFor.row.staff} initialStatus={statusFor.back ? 'active' : undefined} onClose={() => setStatusFor(null)} />}
      <EditStaffModal open={!!editFor} onClose={() => setEditFor(null)} staff={editFor?.staff ?? null} />
    </div>
  )
}
