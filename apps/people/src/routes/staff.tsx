/**
 * People › Staff (/people/staff), as on the approved canvas.
 *
 * The band (Working today · Logins · To do), then the list board's toolbar
 * (search, Role = `job`, Login, Sort, List/Cards); the chips On staff ·
 * Working · On leave · Suspended · New this year · Left; a key row; the
 * Staff ListSpec, 25 rows a page (`page`, `size`), each row a link to its
 * quick look (`?sel=`, #790 S8-03). A lead's default order puts who can't
 * sign in first. Ticking rows docks a selection bar (Message, Export, Give N
 * logins). The roster, the school's leave and its classrooms are read once and
 * shared with the overview; the URL holds the view (validateStaffSearch).
 *
 * TenantAdmin and the school's leaders see readiness, logins and the flags;
 * other staff see the directory. Status changes and logins are TenantAdmin's.
 */
import { shownEmail } from '@edforge/types'
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Download, LayoutGrid, List, Plus, Send, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { InlineAlert, ListToolbar, PageActions, PageHero, PillSelect, cn, usePageActions } from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleRoster, useSchoolClosed } from '../hooks/usePeopleData'
import { usePresenceSummary } from '../hooks/usePresenceSummary'
import { invalidatePeople } from '../hooks/useStaff'
import { useStaffRights } from '../hooks/useStaffRights'
import { staffService } from '../services/staff.service'
import { CHIPS, FLAGS, JOB_FAMILIES, LOGIN_FILTERS, filterRoster, hasFlag, jobKey, type PersonRow, type ProfileTab, type StaffChip, type StaffFlag, type StaffSearch } from '../lib/people'
import { StaffBand } from '../components/staff-list/StaffBand'
import { StaffList } from '../components/staff-list/StaffList'
import { staffListSpec } from '../components/staff-list/staff-spec'
import { StaffQuickLook } from '../components/staff-list/StaffQuickLook'
import type { QuickAction } from '../components/staff-list/quick-action'
import { Segmented } from '../components/people-ui/choices'
import { Chip } from '../components/people-ui/parts'
import { SelectionDock, TileButton } from '../components/people-ui/kit'
import { tonal } from '../components/people-ui/tones'
import { EmploymentStatusDialog, GiveLoginDialog, resendFailed } from '../components/staff'
import { useIsPhone } from '@edforge/ui'
import { PhoneStaff } from './phone/PhoneStaff'

const CHIP = 'inline-flex h-9 touch:h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const CHIP_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:border-[rgb(var(--border-primary)/0.75)]'
const CHIP_ON = 'border-transparent bg-[rgb(var(--area-people-soft))] text-[rgb(var(--area-people-ink))] font-semibold'
const KEY = 'text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'

const mailto = (emails: readonly string[]) => (emails.length === 1 ? `mailto:${emails[0]}` : `mailto:?bcc=${emails.join(',')}`)

function DesktopStaff() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const qc = useQueryClient()
  const search = useSearch({ strict: false }) as StaffSearch
  const schoolId = useActiveSchoolId()
  const isAdmin = useIsTenantAdmin()
  const isLead = useIsSchoolLead(schoolId)
  const { canAddStaff } = useStaffRights(schoolId)
  const { format, calendar } = useSchoolDate()
  const { rows: all, counts, today, ready, error, refetch, truncated, leaveMissing } = usePeopleRoster(schoolId, { leave: true, classrooms: true, accounts: true })
  const presence = usePresenceSummary()
  const closed = useSchoolClosed(schoolId, today, false)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [giveLoginFor, setGiveLoginFor] = useState<PersonRow | null>(null)
  const [statusFor, setStatusFor] = useState<{ row: PersonRow; back?: boolean } | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  // A tablet in the hand: once the title is under the head, the head carries Add (kit `.ih-act`).
  usePageActions(canAddStaff && isLead ? [{ label: t('staffList.add'), short: t('staffList.phone.add'), kind: 'filled', icon: UserPlus, onPress: () => void navigate({ to: '/staff/new' }) }] : null)
  const n = (v: number) => localDigits(v, i18n.language)

  /** Any change but opening a row or paging goes back to page 1. */
  const set = (patch: Partial<StaffSearch>) =>
    void navigate({ to: '/staff', search: (prev: Record<string, unknown>) => ({ ...prev, page: undefined, ...patch }), replace: true })
  /** Opening a row, closing it or switching the view keeps the page. */
  const keep = (patch: Partial<StaffSearch>) => set({ page: search.page, ...patch })

  const directory = !isLead
  const spec = useMemo(() => staffListSpec(t, { today, directory, presenceByUserId: presence.data }), [t, today, directory, presence.data])
  const chip: StaffChip = search.chip ?? 'staff'
  const rows = useMemo(
    () => filterRoster(all, { text: search.q, chip, flag: search.flag, job: search.job, login: search.login, sort: search.sort ?? (directory ? 'name' : 'look') }),
    [all, search.q, chip, search.flag, search.job, search.login, search.sort, directory],
  )
  const selected = search.sel ? all.find((r) => r.id === search.sel) : undefined
  const selectedShown = selected && rows.some((r) => r.id === selected.id) ? selected : undefined
  const searching = !!search.q?.trim()
  const filtered = searching || !!search.flag || !!search.job || !!search.login || chip !== 'staff'
  const showing = searching
    ? t('staffList.showing.match', { count: rows.length })
    : search.flag
      ? t('staffList.showing.what', { what: `${n(rows.length)} ${t(`flags.${search.flag}`, { count: rows.length })}` })
      : chip === 'staff' && !filtered
        ? t('staffList.showing.everyone')
        : t('staffList.showing.what', { what: `${n(rows.length)} · ${t(`chips.${chip}`).toLowerCase()}` })
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)
  const openProfile = (row: PersonRow, tab?: ProfileTab) => void navigate({ to: '/staff/$staffId', params: { staffId: row.id }, search: tab ? { tab } : {} })
  /** Fill in the record: the Add staff form in edit mode, which comes back to the profile. */
  const editFor = (row: PersonRow) => void navigate({ to: '/staff/$staffId/edit', params: { staffId: row.id }, search: {} })

  const sendAgain = async (row: PersonRow) => {
    if (!row.staff.userId) return openProfile(row, 'access')
    try {
      await staffService.sendInvitation(row.staff.userId)
      toast.success(t('staffLook.sent', { name: row.name }))
      invalidatePeople(qc)
    } catch (err) {
      resendFailed(err, { t, queryClient: qc, openAccess: () => openProfile(row, 'access') })
    }
  }

  const onAction = (row: PersonRow, action: QuickAction) => {
    if (action === 'giveLogin') setGiveLoginFor(row)
    else if (action === 'resendLogin') void sendAgain(row)
    else if (action === 'backToWorking') setStatusFor({ row, back: true })
    else if (action === 'addPhone' || action === 'completeRecord') editFor(row)
    else if (action === 'assignClassroom') openProfile(row, 'work')
    else openProfile(row, 'access')
  }

  const toCsv = (list: readonly PersonRow[]) => {
    const head = ['Name', 'Staff ID', 'Job', 'Job title', 'Email', 'Phone', 'Today', 'Classrooms', 'Students', 'Set up', 'Login']
    const body = list.map((r) => [r.name, r.staff.staffUniqueId, r.staff.role, r.staff.title ?? '', shownEmail(r.staff.email) ?? '', r.staff.phone ?? '', r.today.kind, r.teaching.classrooms.length, r.teaching.students, `${r.ready}/${r.readyOf}`, r.login])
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
  const shared = FLAGS.find((f) => checkedRows.length > 0 && checkedRows.every((r) => hasFlag(r, f)))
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
    invalidatePeople(qc)
    if (sent) toast.success(t('staffList.bulk.sent', { count: sent }))
    if (failed.length) toast.error(t('staffList.bulk.failed', { count: failed.length, names: failed.join(', ') }))
    setChecked(new Set())
  }

  if (!schoolId) return null
  if (error) {
    return (
      <div className="p-6">
        <PageHero variant="page" title={t('staffList.title')} />
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {t('staffList.error')}
            <button type="button" className="font-semibold underline" onClick={refetch}>{t('staffList.retry')}</button>
          </span>
        </InlineAlert>
      </div>
    )
  }

  const addStaff = canAddStaff && (
    <TileButton solid icon={<Plus />} onClick={() => void navigate({ to: '/staff/new' })}>{t('staffList.add')}</TileButton>
  )
  const emails = checkedRows.map((r) => shownEmail(r.staff.email)).filter(Boolean) as string[]
  return (
    <div className="flex flex-col gap-5 p-6 pb-24">
      <PageHero
        variant="page"
        title={t('staffList.title')}
        description={`${t('staffList.band.everyone')} · ${format(today, 'weekday')}`}
        menu={
          !directory && (
            <PageActions
              secondary={[
                {
                  label: t('staffList.export'),
                  icon: <Download className="h-4 w-4" aria-hidden="true" />,
                  onSelect: () => toCsv(rows),
                  disabled: !ready,
                  node: <TileButton icon={<Download />} onClick={() => toCsv(rows)} disabled={!ready}>{t('staffList.export')}</TileButton>,
                },
              ]}
              primary={addStaff || undefined}
            />
          )
        }
      />
      {!directory && (
        <StaffBand
          counts={counts}
          loading={!ready}
          closed={closed}
          flag={search.flag}
          onFlag={(f: StaffFlag) => set({ flag: search.flag === f ? undefined : f, q: undefined, sel: undefined })}
          onSeeAway={() => set({ chip: 'leave', flag: undefined, q: undefined, sel: undefined })}
        />
      )}
      {leaveMissing && !directory && <InlineAlert variant="info">{t('staffList.leaveMissing')}</InlineAlert>}
      {truncated && <InlineAlert variant="warning">{t('staffList.truncated')}</InlineAlert>}

      <ListToolbar
        layout="desktop"
        listName={t('staffList.title')}
        placeholder={t('staffList.toolbar.search')}
        search={search.q ?? ''}
        onSearch={(q) => set({ q: q || undefined, sel: undefined, flag: undefined })}
        debounceMs={0}
        minChars={1}
        chips={[]}
        onRemoveChip={() => undefined}
        controls={
          <>
            <PillSelect
              label={t('staffList.toolbar.role')}
              value={search.job ?? ''}
              active={!!search.job}
              options={[{ value: '', label: t('staffList.toolbar.anyRole') }, ...JOB_FAMILIES.flatMap((f) => f.jobs).map((j) => ({ value: j, label: t(jobKey(j)) }))]}
              onChange={(v) => set({ job: v || undefined })}
            />
            {!directory && (
              <PillSelect
                label={t('staffList.toolbar.login')}
                value={search.login ?? ''}
                active={!!search.login}
                options={[{ value: '', label: t('staffList.toolbar.anyLogin') }, ...LOGIN_FILTERS.map((l) => ({ value: l, label: t(`login.${l}`) }))]}
                onChange={(v) => set({ login: (v || undefined) as StaffSearch['login'] })}
              />
            )}
          </>
        }
        end={
          <>
            <PillSelect
              label={t('staffList.toolbar.sort')}
              value={search.sort ?? (directory ? 'name' : 'look')}
              options={[
                ...(directory ? [] : [{ value: 'look', label: t('staffList.toolbar.sortLook') }]),
                { value: 'name', label: t('staffList.toolbar.sortName') },
                ...(directory ? [] : [{ value: 'ready', label: t('staffList.toolbar.sortReady') }]),
                { value: 'joined', label: t('staffList.toolbar.sortJoined') },
              ]}
              onChange={(v) => set({ sort: v === (directory ? 'name' : 'look') ? undefined : (v as StaffSearch['sort']) })}
            />
            <Segmented
              label={t('staffList.toolbar.view')}
              value={search.view ?? 'list'}
              options={[
                { value: 'list', label: <><List className="h-4 w-4" aria-hidden="true" />{t('staffList.toolbar.list')}</> },
                { value: 'cards', label: <><LayoutGrid className="h-4 w-4" aria-hidden="true" />{t('staffList.toolbar.cards')}</> },
              ]}
              onChange={(v) => keep({ view: v === 'cards' ? 'cards' : undefined, sel: search.sel })}
            />
            {directory && addStaff}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={t('chips.label')} className="flex flex-wrap gap-2">
          {CHIPS.map((c) => {
            const on = !searching && !search.flag && chip === c
            return (
              <button key={c} type="button" aria-pressed={on} className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)} onClick={() => set({ chip: c === 'staff' ? undefined : c, flag: undefined, q: undefined, sel: undefined })}>
                {t(`chips.${c}`)} <span className={cn('tabular-nums', on ? 'font-semibold' : 'text-[rgb(var(--text-secondary))]')}>{ready ? n(counts.chips[c]) : '—'}</span>
              </button>
            )
          })}
        </div>
        <span className="text-xs text-[rgb(var(--text-tertiary))]" aria-live="polite">{ready ? showing : ''}</span>
      </div>

      {!directory && (
        <div className="-mt-1 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[rgb(var(--text-secondary))]" aria-hidden="true">
          <span className="inline-flex items-center gap-2">
            <b className={KEY}>{t('staffList.key.setUp')}</b>
            <span className="flex gap-1">
              <i className="block h-2.5 w-2.5 rounded-full bg-[rgb(var(--state-success-border))]" />
              <i className="block h-2.5 w-2.5 rounded-full bg-[rgb(var(--state-success-border))]" />
              <i className="block h-2.5 w-2.5 rounded-full shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-border))]" />
              <i className="block h-2.5 w-2.5 rounded-full bg-[rgb(var(--state-success-border))]" />
            </span>
            {t('staffList.key.facts')}
          </span>
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <b className={cn(KEY, 'mr-1')}>{t('staffList.key.today')}</b>
            <Chip tone="neutral" className="h-5 px-1.5">{t('chips.leave')}</Chip>
            <Chip tone="neutral" className="h-5 px-1.5">{t('today.longLeave')}</Chip>
            <Chip tone="danger" className="h-5 px-1.5">{t('chips.suspended')}</Chip>
            <Chip tone="neutral" className="h-5 px-1.5">{t('chips.left')}</Chip>
          </span>
          {calendar === 'bikram_sambat' && <span className="ml-auto text-[rgb(var(--text-tertiary))]">{t('staffList.key.dates')}</span>}
        </div>
      )}

      {!ready ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{t('staffList.loading')}</p>
      ) : (
        <div className={cn(selectedShown && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_384px]')}>
          <StaffList
            spec={spec}
            rows={rows}
            directory={directory}
            cards={search.view === 'cards'}
            compact={!!selectedShown}
            selectedId={selectedShown?.id}
            onOpen={(r) => keep({ sel: search.sel === r.id ? undefined : r.id })}
            checked={isAdmin ? checked : undefined}
            onCheck={(id, on) => setChecked((prev) => { const next = new Set(prev); if (on) next.add(id); else next.delete(id); return next })}
            onCheckAll={(ids, on) => setChecked((prev) => { const next = new Set(prev); ids.forEach((id) => (on ? next.add(id) : next.delete(id))); return next })}
            page={search.page ?? 1}
            size={search.size ?? 25}
            onPage={(page) => keep({ page: page > 1 ? page : undefined, sel: search.sel })}
            onSize={(size) => set({ size: size === 25 ? undefined : size, sel: search.sel })}
            emptyText={all.length === 0 ? t('staffList.empty.none') : searching ? t('staffList.empty.searched', { q: search.q?.trim() }) : t('staffList.empty.filtered')}
            onClear={filtered ? () => set({ q: undefined, flag: undefined, job: undefined, login: undefined, chip: undefined }) : undefined}
          />
          {selectedShown && (
            <div className="xl:sticky xl:top-4">
              <StaffQuickLook
                key={selectedShown.id}
                row={selectedShown}
                today={today}
                canManage={isAdmin}
                leaveMissing={leaveMissing}
                onClose={() => keep({ sel: undefined })}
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
        <SelectionDock
          label={t('staffList.bulk.label')}
          clearLabel={t('staffList.bulk.clear')}
          onClear={() => setChecked(new Set())}
          count={t('staffList.bulk.selected', { n: n(checked.size) })}
          what={shared ? `· ${t(`flags.${shared}`, { count: checkedRows.length })}` : undefined}
          actions={
            <>
              {emails.length > 0 && <a className={tonal('neutral')} href={mailto(emails)}>{t('staffList.bulk.message')}</a>}
              <button type="button" className={tonal('neutral')} onClick={() => toCsv(checkedRows)}>{t('staffList.bulk.export')}</button>
              {loginable.length > 0 && (
                <button type="button" disabled={bulkBusy} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg bg-[rgb(var(--tint))] px-3.5 text-sm font-semibold text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-pressed))] disabled:opacity-60')} onClick={() => void giveLogins()}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {bulkBusy ? t('staffList.bulk.sending') : t('staffList.bulk.giveLogins', { count: loginable.length })}
                </button>
              )}
            </>
          }
        />
      )}

      {giveLoginFor && <GiveLoginDialog staff={giveLoginFor.staff} row={giveLoginFor} onClose={() => setGiveLoginFor(null)} />}
      {statusFor && <EmploymentStatusDialog staff={statusFor.row.staff} initialStatus={statusFor.back ? 'active' : undefined} onClose={() => setStatusFor(null)} />}
    </div>
  )
}

export default function StaffPage() {
  return useIsPhone() ? <PhoneStaff /> : <DesktopStaff />
}
