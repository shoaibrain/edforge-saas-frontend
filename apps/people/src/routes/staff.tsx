/**
 * People › Staff (/people/staff), the approved Staff directory (P3): one
 * shared DataTable on every width, its sheet chosen by who is looking
 * (`staffSheet`). Leaders see who is on EdForge now, today's word and when
 * each person was last seen; colleagues see the directory (D-19). A row
 * opens its quick look beside the grid (`?sel=`); a phone pushes the
 * profile. Search, preset (`show`), department (`dept`), sort and the open
 * row live in the address (validateStaffSearch).
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Download, Plus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolSettings } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import {
  Button,
  DataTable,
  ErrorState,
  InlineAlert,
  MobilePageFrame,
  PageActions,
  PageHero,
  TableBeside,
  createBackendPending,
  cn,
  focusRing,
  listQueryKey,
  useIsPhone,
  useIsPhonePortrait,
  useListSelection,
  usePageActions,
  useTableUrlState,
  useTableView,
  type ListSearch,
  type ListStateKind,
} from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleRoster, useSchoolConfig, useStaffAttendance } from '../hooks/usePeopleData'
import { usePresenceSummary } from '../hooks/usePresenceSummary'
import { invalidatePeople } from '../hooks/useStaff'
import { useStaffRights } from '../hooks/useStaffRights'
import { staffService } from '../services/staff.service'
import {
  CANT_SIGN_IN_PRESET,
  buildRegister,
  dayWordOf,
  departmentsOf,
  inDepartment,
  inPreset,
  jobKey,
  lastSeenOf,
  matchesSearch,
  presetCounts,
  type DayWord,
  type PersonRow,
  type StaffPreset,
  type StaffSearch,
} from '../lib/people'
import { canGiveLogin } from '../lib/staff-lifecycle'
import { staffSheet } from '../components/staff-list/staff-sheet'
import { StaffQuickLook } from '../components/staff-list/StaffQuickLook'
import { WhoIsOn } from '../components/staff-list/WhoIsOn'
import { TileButton } from '../components/people-ui/kit'
import { GiveLoginDialog } from '../components/staff'
import { OfflineFresh } from '../components/people-ui/OfflineFresh'
import { usePush } from './phone/push'

const { backendPending } = createBackendPending<'POST /staff/import'>()

const mailto = (emails: readonly string[]) => (emails.length === 1 ? `mailto:${emails[0]}` : `mailto:?bcc=${emails.join(',')}`)

const LINK = cn('rounded font-semibold text-[rgb(var(--tint-ink))] hover:underline', focusRing)

export default function StaffPage() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const qc = useQueryClient()
  const phone = useIsPhone()
  const portrait = useIsPhonePortrait()
  const raw = useSearch({ strict: false }) as StaffSearch
  const schoolId = useActiveSchoolId()
  const admin = useIsTenantAdmin()
  const leader = useIsSchoolLead(schoolId)
  const { canAddStaff, canDecideLeave } = useStaffRights(schoolId)
  const timeZone = useSchoolSettings()?.timezone
  const { rows: all, today, ready, error, refetch, truncated, leaveMissing, leaves, asOf } = usePeopleRoster(schoolId, { leave: true, classrooms: true })
  const presence = usePresenceSummary(leader)
  const config = useSchoolConfig(schoolId)
  const attendanceOn = leader && config.data?.features?.staffAttendance === true
  const attendance = useStaffAttendance(schoolId, today, today, attendanceOn)
  const [giveLoginFor, setGiveLoginFor] = useState<PersonRow | null>(null)
  const n = (v: number) => localDigits(v, i18n.language)

  const onStaff = useMemo(() => all.filter((r) => r.onStaff).sort((a, b) => a.name.localeCompare(b.name)), [all])
  const day = attendanceOn ? attendance.data?.days.find((d) => d.date === today) : undefined
  const lines = useMemo(() => new Map(buildRegister(onStaff, leaves, day, today).map((l) => [l.row.id, l])), [onStaff, leaves, day, today])
  const wordOf = useCallback((r: PersonRow): DayWord => dayWordOf(lines.get(r.id), attendanceOn), [lines, attendanceOn])
  // Presence is read once a minute or so; "now" is the read's own time, so the words don't drift between rows.
  const now = presence.dataUpdatedAt || Date.now()
  const seenOf = useCallback(
    (r: PersonRow) => lastSeenOf({ item: r.staff.userId ? presence.data?.[r.staff.userId] : undefined, row: r, now, timeZone }),
    [presence.data, now, timeZone],
  )
  const jobOf = useCallback((r: PersonRow) => [t(jobKey(r.staff.role), { defaultValue: r.staff.role }), r.staff.title].filter(Boolean).join(' · '), [t])
  const departments = useMemo(() => departmentsOf(onStaff), [onStaff])
  const loginable = useCallback((rows: readonly PersonRow[]) => rows.filter((r) => r.login === 'none' && canGiveLogin(r.staff)), [])

  const giveLogins = async (rows: PersonRow[]) => {
    let sent = 0
    const failed: string[] = []
    for (const r of rows) {
      try {
        await staffService.giveLogin(r.id)
        sent += 1
      } catch {
        failed.push(r.name)
      }
    }
    invalidatePeople(qc)
    if (sent) toast.success(t('staffList.bulk.sent', { count: sent }))
    if (failed.length) toast.error(t('staffList.bulk.failed', { count: failed.length, names: failed.join(', ') }))
    selection.clear()
  }

  const sheet = useMemo(
    () =>
      staffSheet({
        t,
        leader,
        admin,
        attendanceOn,
        departments,
        jobOf,
        wordOf,
        seenOf,
        giveOne: admin ? (r) => (r.login === 'none' && canGiveLogin(r.staff) ? () => setGiveLoginFor(r) : undefined) : undefined,
        loginable,
        onGiveLogins: (rows) => void giveLogins(rows),
        onMessage: (emails) => {
          window.location.href = mailto(emails)
        },
      }),
    // giveLogins reads the selection through its ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, leader, admin, attendanceOn, departments, jobOf, wordOf, seenOf, loginable],
  )

  const go = useCallback(
    (next: ListSearch) => void navigate({ to: '/staff', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const url = useTableUrlState(raw as Record<string, unknown>, go, sheet)
  const preset = url.preset as StaffPreset | undefined
  const dept = url.filter('dept')
  const presets = useMemo<StaffPreset[]>(
    () => (leader ? ['in', 'leave', ...(attendanceOn ? (['unmarked'] as const) : []), ...(admin ? ([CANT_SIGN_IN_PRESET] as const) : [])] : []),
    [leader, attendanceOn, admin],
  )
  const searched = useMemo(() => onStaff.filter((r) => matchesSearch(r, url.query.q, jobOf(r)) && (!dept || inDepartment(r, dept))), [onStaff, url.query.q, jobOf, dept])
  const counts = useMemo(() => presetCounts(searched, wordOf, presets), [searched, wordOf, presets])
  const rows = useMemo(() => (preset && presets.includes(preset) ? searched.filter((r) => inPreset(r, wordOf(r), preset)) : searched), [searched, preset, presets, wordOf])

  const selection = useListSelection({ pageIds: rows.map((r) => r.id), allIds: rows.map((r) => r.id), enabled: leader, resetKey: JSON.stringify(listQueryKey(url.query)) })
  const [view, keepView] = useTableView('people.staff', raw.view)

  const open = url.query.sel ? onStaff.find((r) => r.id === url.query.sel) : undefined
  const openProfile = (r: PersonRow) => void navigate({ to: '/staff/$staffId', params: { staffId: r.id }, search: {} })
  const closeOpen = () => {
    const id = url.query.sel
    url.select(undefined)
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const addStaff = () => void navigate({ to: '/staff/new' })
  const importStaff = () => backendPending(t('staffDir.import'), ['POST /staff/import'], { everyClick: true, description: { title: t('staffDir.importPending') } })

  usePageActions(!phone && canAddStaff && leader ? [{ label: t('staffList.add'), short: t('staffList.phone.add'), kind: 'filled', icon: UserPlus, onPress: addStaff }] : null)

  if (!schoolId) return null

  const empty = ready && onStaff.length === 0
  const state: ListStateKind | null = !ready ? 'loading' : empty ? 'empty' : rows.length === 0 ? 'filtered' : null
  const q = url.query.q
  const stateView =
    state === 'empty' ? (
      <div role="status" className="flex flex-col items-center gap-2 rounded-2xl bg-[rgb(var(--background-secondary))] px-6 py-10 text-center">
        <p className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{t('staffDir.empty.title')}</p>
        <p className="m-0 max-w-md text-sm text-[rgb(var(--text-secondary))]">{t('staffDir.empty.body')}</p>
        {canAddStaff && (
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button onClick={addStaff}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {t('staffList.add')}
            </Button>
            <Button variant="ghost" onClick={importStaff}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('staffDir.empty.import')}
            </Button>
          </div>
        )}
      </div>
    ) : state === 'filtered' ? (
      <p role="status" className="m-0 px-1 py-4 text-sm text-[rgb(var(--text-secondary))]">
        {q ? (
          <>
            {t('staffDir.filtered.match', { q })}
            <button type="button" className={LINK} onClick={() => url.set({ q: undefined })}>
              {t('staffDir.filtered.clear')}
            </button>
            .
          </>
        ) : (
          <>
            {t('staffDir.filtered.none')}
            <button type="button" className={LINK} onClick={url.clear}>
              {t('staffDir.filtered.showAll')}
            </button>
          </>
        )}
      </p>
    ) : undefined

  const online = leader && presence.isSuccess ? onStaff.filter((r) => seenOf(r).kind === 'now') : null
  const top = (
    <>
      <OfflineFresh asOf={asOf} className={phone ? 'm-0' : undefined} />
      {online && <WhoIsOn online={online} asOf={presence.dataUpdatedAt || null} />}
      {leaveMissing && leader && <InlineAlert variant="info">{t('staffList.leaveMissing')}</InlineAlert>}
      {truncated && <InlineAlert variant="warning">{t('staffList.truncated')}</InlineAlert>}
    </>
  )
  const table = (
    <TableBeside
      kind="quick"
      side={
        open && !phone ? (
          <StaffQuickLook
            key={open.id}
            row={open}
            today={today}
            leader={leader ? { word: wordOf(open), seen: seenOf(open) } : undefined}
            onClose={closeOpen}
            onOpen={() => openProfile(open)}
            onRecordLeave={canDecideLeave && leader ? () => void navigate({ to: '/leave', search: { rec: true, who: open.id } }) : undefined}
          />
        ) : undefined
      }
    >
      <DataTable
        sheet={sheet}
        rows={rows}
        url={url}
        counts={leader ? counts : undefined}
        total={onStaff.length}
        selection={leader ? selection : undefined}
        openId={open?.id}
        onOpen={(r) => (!r ? closeOpen() : phone ? push({ to: '/staff/$staffId', params: { staffId: r.id }, search: {} }).onPress() : url.toggle(r.id))}
        view={view}
        onView={(v) => {
          keepView(v)
          go({ view: undefined })
        }}
        state={state}
        stateView={stateView}
      />
    </TableBeside>
  )
  const giveDialog = giveLoginFor && <GiveLoginDialog staff={giveLoginFor.staff} row={giveLoginFor} onClose={() => setGiveLoginFor(null)} />
  const people = ready ? t('staffDir.people', { count: onStaff.length, n: n(onStaff.length) }) : undefined

  if (phone) {
    return (
      <MobilePageFrame
        title={t('staffList.title')}
        chrome={portrait ? 'root' : 'pushed'}
        subtitle={portrait ? undefined : people}
        back={{ label: t('peopleOverview.title'), ...push({ to: '/', search: {} }) }}
        barActions={canAddStaff ? [{ label: t('staffList.add'), short: t('staffList.phone.add'), kind: 'filled', icon: UserPlus, onPress: addStaff }] : undefined}
        trailing={
          canAddStaff ? (
            <Button variant="ghost" size="icon" aria-label={t('staffList.add')} onClick={addStaff}>
              <Plus className="h-5 w-5" aria-hidden="true" />
            </Button>
          ) : undefined
        }
        state={error ? 'error' : 'ready'}
        onRetry={refetch}
        errorTitle={t('staffList.error')}
      >
        {portrait && people && <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{people}</p>}
        {top}
        {table}
        {giveDialog}
      </MobilePageFrame>
    )
  }

  if (error) {
    return (
      <div className="p-6">
        <PageHero variant="page" title={t('staffList.title')} />
        <ErrorState size="page" title={t('staffList.error')} onRetry={refetch} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-6 pb-24">
      <PageHero
        variant="page"
        title={t('staffList.title')}
        description={people}
        menu={
          canAddStaff && (
            <PageActions
              secondary={[
                {
                  label: t('staffDir.import'),
                  icon: <Download className="h-4 w-4" aria-hidden="true" />,
                  onSelect: importStaff,
                  node: <TileButton icon={<Download />} onClick={importStaff}>{t('staffDir.import')}</TileButton>,
                },
              ]}
              primary={<TileButton solid icon={<UserPlus />} onClick={addStaff}>{t('staffList.add')}</TileButton>}
            />
          )
        }
      />
      {top}
      {table}
      {giveDialog}
    </div>
  )
}
