/**
 * Staff attendance over a month (/people/attendance?view=month): screen
 * people-attendance-attendance-month. Who is often late or away, before pay is
 * worked out: one row a person with the month as a strip of school days, where
 * only late and absent carry colour, and the month as a file for pay.
 */
import { useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays, Check, Clock, Download, X } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { useDockPlace } from '@edforge/config/dock-place'
import { navigateApp } from '@edforge/config/school-context-channel'
import { csvCell } from '@edforge/ui/csv'
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  MobilePageFrame,
  NoAccess,
  PageActions,
  PageHero,
  PresetRow,
  SkeletonRows,
  SkeletonStatus,
  StatusWord,
  Who,
  cn,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useTableUrlState,
  type ListSearch,
  type ListStateKind,
  type TableSheet,
} from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleRoster, useSchoolClosedDays, useSchoolConfig, useSchoolDays, useSchoolLeave, useStaffAttendance } from '../hooks/usePeopleData'
import { TileButton } from '../components/people-ui/kit'
import { OfflineFresh } from '../components/people-ui/OfflineFresh'
import { StaffFace } from '../components/staff-list/staff-cells'
import {
  OFTEN_LATE,
  calendarKindOf,
  jobKey,
  jobWords,
  monthLabel,
  monthLines,
  monthName,
  monthSchoolDays,
  schoolMonthOf,
  type AttendanceSearch,
  type MonthLine,
  type MonthMark,
  type PersonRow,
} from '../lib/people'

const BAR: Record<MonthMark, string> = {
  in: 'h-5 bg-[color-mix(in_srgb,rgb(var(--text-primary))_16%,transparent)]',
  late: 'h-5 bg-[rgb(var(--state-warning-mark))]',
  absent: 'h-5 bg-[rgb(var(--state-danger-mark))]',
  leave: 'h-5 bg-[color-mix(in_srgb,rgb(var(--text-primary))_55%,transparent)]',
  closed: 'h-5 shadow-[inset_0_0_0_1px_rgb(var(--separator))]',
  unmarked: 'h-1.5 self-center bg-[color-mix(in_srgb,rgb(var(--text-primary))_16%,transparent)]',
  none: 'h-5',
}

export default function AttendanceMonthPage() {
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const { t } = useTranslation('people')
  const { today, calendar } = useSchoolDate()
  const search = useSearch({ strict: false }) as AttendanceSearch
  const asked = search.month && search.month <= today ? search.month : today
  if (!schoolId) return null
  if (!isLead) return <NoAccess page={t('attendance.title')} title={t('attendance.noAccess')} who={t('attendance.leadsOnly')} />
  const month = schoolMonthOf(asked, calendarKindOf(calendar))
  return <Month key={`${schoolId}:${month.from}`} schoolId={schoolId} today={today} month={month} />
}

function Month({ schoolId, today, month }: { schoolId: string; today: string; month: ReturnType<typeof schoolMonthOf> }) {
  const { t, i18n } = useTranslation('people')
  const { t: tNav } = useTranslation('nav')
  const navigate = useNavigate()
  const { format } = useSchoolDate()
  const phone = useIsPhone()
  // In the hand (phone, iPad) the page's job is the dock's (DK-16).
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const isAdmin = useIsTenantAdmin()
  const online = useOnlineStatus()
  const raw = useSearch({ strict: false }) as AttendanceSearch
  const n = (v: number) => localDigits(v, i18n.language)
  const locale = i18n.language.startsWith('ne') ? 'ne' : 'en'

  const config = useSchoolConfig(schoolId)
  const enabled = config.data?.features?.staffAttendance === true
  const roster = usePeopleRoster(schoolId, {})
  const leave = useSchoolLeave(schoolId, month.from, month.to, enabled)
  const attendance = useStaffAttendance(schoolId, month.from, month.to, enabled)
  const openWeekdays = useSchoolDays(schoolId)
  const closed = useSchoolClosedDays(schoolId, month.from, month.to, enabled)
  const days = useMemo(() => attendance.data?.days ?? [], [attendance.data])

  const ready = config.isSuccess && roster.ready && !leave.isPending && !attendance.isPending
  const unread =
    (config.isError && !config.data) || (!!roster.error && !roster.rows.length) || (leave.isError && !leave.data) || (attendance.isError && !attendance.data)

  const input = useMemo(() => ({ days, dates: month.days, today, openWeekdays, closed }), [days, month.days, today, openWeekdays, closed])
  const all = useMemo(() => monthLines({ ...input, rows: roster.rows, leaves: leave.data?.items ?? [] }), [input, roster.rows, leave.data])
  const schoolDayCount = useMemo(() => monthSchoolDays(input).length, [input])

  const jobOf = (r: PersonRow) => jobWords(t(jobKey(r.staff.role), { defaultValue: r.staff.role }), r.staff.title, r.staff.role)
  const count = (v: number) => <span className="tabular-nums">{n(v)}</span>
  const phoneWords = (l: MonthLine) =>
    [
      t('attendanceMonth.partIn', { n: n(l.in) }),
      l.late > 0 && t('attendanceMonth.partLate', { n: n(l.late) }),
      l.absent > 0 && t('attendanceMonth.partAbsent', { n: n(l.absent) }),
      l.leave > 0 && t('attendanceMonth.partLeave', { n: n(l.leave) }),
    ]
      .filter(Boolean)
      .join(' · ')
  const strip = (l: MonthLine) => (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {l.marks.map((m) => (
        <i
          key={m.date}
          data-mark={m.mark}
          title={m.mark === 'none' ? undefined : `${format(m.date, 'monthDay')} · ${t(`attendanceMonth.mark.${m.mark}`)}`}
          className={cn('block w-1.25 rounded-full', BAR[m.mark])}
        />
      ))}
    </span>
  )
  const who = (l: MonthLine) => <Who face={<StaffFace row={l.row} size="sm" />} name={l.row.name} sub={jobOf(l.row)} />

  const sheet: TableSheet<MonthLine> = {
    id: 'people.attendance.month',
    job: { brings: 'Who was late or away this month', decides: 'Whom to speak to, what goes to pay', next: 'Open the person, export for pay' },
    label: t('attendance.title'),
    noun: t('staffDir.noun'),
    rowId: (l) => l.row.id,
    lead: { id: 'person', label: t('attendanceMonth.col.name'), name: (l) => l.row.name, cell: who },
    columns: [
      { id: 'strip', label: monthName(month, locale), cell: strip, wideOnly: true },
      { id: 'in', label: t('attendanceMonth.col.in'), align: 'end', cell: (l) => count(l.in) },
      {
        id: 'late',
        label: t('attendanceMonth.col.late'),
        align: 'end',
        cell: (l) => (l.late >= OFTEN_LATE ? <StatusWord tone="warning" glyph={<Clock />} label={t('attendanceMonth.partLate', { n: n(l.late) })} /> : count(l.late)),
      },
      {
        id: 'absent',
        label: t('attendanceMonth.col.absent'),
        align: 'end',
        cell: (l) => (l.absent ? <StatusWord tone="danger" glyph={<X />} label={t('attendanceMonth.partAbsent', { n: n(l.absent) })} /> : count(0)),
      },
      { id: 'leave', label: t('attendanceMonth.col.leave'), align: 'end', cell: (l) => count(l.leave) },
    ],
    phone: {
      face: (l) => <StaffFace row={l.row} />,
      title: (l) => <span className="text-phone-subhead">{l.row.name}</span>,
      href: (l) => `/people/staff/${encodeURIComponent(l.row.id)}`,
      sub: phoneWords,
      value: (l) =>
        l.absent ? <StatusWord tone="danger" glyph={<X />} label={t('attendanceMonth.absent')} /> : l.late >= OFTEN_LATE ? <StatusWord tone="warning" glyph={<Clock />} label={t('attendanceMonth.oftenLate')} /> : null,
    },
    card: { who, foot: (l) => <span className="text-sm">{phoneWords(l)}</span> },
    search: { placeholder: t('attendanceMonth.find') },
    presets: {
      key: 'show',
      all: t('attendanceMonth.everyone'),
      choices: [
        { value: 'late', label: t('attendanceMonth.oftenLatePreset') },
        { value: 'absent', label: t('attendanceMonth.absent') },
      ],
    },
    rowTap: 'record',
  }

  const title = t('attendance.title')
  const go = (next: ListSearch) => void navigate({ to: '/attendance', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true })
  const url = useTableUrlState(raw as Record<string, unknown>, go, sheet)
  const q = url.query.q?.trim().toLowerCase()
  const inPreset = (l: MonthLine, preset: string | undefined) => (preset === 'late' ? l.late >= OFTEN_LATE : preset === 'absent' ? l.absent > 0 : true)
  const rows = all.filter((l) => inPreset(l, url.preset) && (!q || l.row.name.toLowerCase().includes(q)))
  const counts = { '': all.length, late: all.filter((l) => inPreset(l, 'late')).length, absent: all.filter((l) => inPreset(l, 'absent')).length }

  const empty = ready && (days.length === 0 || all.length === 0)
  const state: ListStateKind | null = unread ? 'error' : !ready ? 'loading' : empty ? 'empty' : rows.length === 0 ? 'filtered' : null

  const off = config.isSuccess && !enabled
  // While the page asks for something itself (nothing marked, or a failed read), the dock holds no job.
  const asks = state === 'error' || state === 'empty'
  const markToday = () => void navigate({ to: '/attendance', search: {} })
  useDockPlace({
    shape: 'list',
    kind: title,
    // With nothing to look through, the circle is the plain search.
    searchLabel: asks || state === 'loading' ? undefined : t('attendanceMonth.find'),
    find:
      asks || state === 'loading'
        ? undefined
        : { placeholder: t('attendanceMonth.find'), value: url.query.q ?? '', onChange: (value) => url.set({ q: value || undefined }), matches: ready ? rows.length : undefined },
    back: { label: tNav('phoneTabs.today'), href: '/home', onPress: () => navigateApp('/home') },
    jobs: !phone && touch && !off && !asks ? { [t('attendanceMonth.markToday')]: { onPress: markToday, icon: Check } } : {},
  })
  const exportForPay = () => {
    // A month that could not be read would go to pay as zeros.
    if (state === 'error') return void toast.error(t('attendanceMonth.exportUnread'))
    const head = ['name', 'number', 'in', 'late', 'absent', 'leave', 'schoolDays'].map((k) => csvCell(t(`attendanceMonth.csv.${k}`))).join(',')
    const body = [...all]
      .sort((a, b) => a.row.name.localeCompare(b.row.name))
      .map((l) => [l.row.name, l.row.staff.staffUniqueId, l.in, l.late, l.absent, l.leave, schoolDayCount].map(csvCell).join(','))
    const href = URL.createObjectURL(new Blob([`\uFEFF${[head, ...body].join('\n')}\n`], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = href
    a.download = `staff-attendance-${month.from}-to-${month.to < today ? month.to : today}.csv`
    a.click()
    URL.revokeObjectURL(href)
  }

  const sub = ready && !unread ? t('attendanceMonth.sub', { month: monthLabel(month, locale), count: schoolDayCount, n: n(schoolDayCount) }) : monthLabel(month, locale)

  const emptyCard = off ? (
    <EmptyState
      title={t('attendance.off.title')}
      description={isAdmin ? t('attendance.off.body') : `${t('attendance.off.body')} ${t('attendance.off.askAdmin')}`}
      action={
        isAdmin ? (
          <a className="font-semibold text-[rgb(var(--tint-ink))] hover:underline" href="/settings/school#attendance">
            {t('attendance.off.turnOn')}
          </a>
        ) : undefined
      }
    />
  ) : null
  const stateView =
    state === 'error' ? (
      <ErrorState
        title={t('attendanceMonth.error')}
        onRetry={() => {
          void config.refetch()
          roster.refetch()
          void leave.refetch()
          void attendance.refetch()
        }}
      />
    ) : state === 'empty' ? (
      <EmptyState
        icon={<CalendarDays />}
        title={t('attendanceMonth.empty.title')}
        description={month.to >= today ? `${t('attendanceMonth.empty.started')} ${t('attendanceMonth.empty.body')}` : t('attendanceMonth.empty.body')}
        action={
          <Button variant="filled" size={phone || touch ? 'lg' : 'md'} className="[&_svg]:size-5" onClick={markToday}>
            <Check aria-hidden="true" />
            {t('attendanceMonth.markToday')}
          </Button>
        }
      />
    ) : undefined

  // Loading, a failed read and an empty month stand alone, without the search and presets over them.
  const alone =
    state === 'loading' ? (
      <SkeletonStatus>
        <SkeletonRows rows={8} />
      </SkeletonStatus>
    ) : (
      stateView
    )
  const body = emptyCard ?? alone ?? (
    <>
      <OfflineFresh asOf={attendance.dataUpdatedAt || null} note={t('attendanceMonth.offlineNote')} className={phone ? 'm-0' : undefined} />
      {/* A phone draws the three presets as a row, not behind one Show button. */}
      {phone && (
        <div className={cn(online && 'pt-2')}>
          <PresetRow
            label={t('attendanceMonth.show')}
            value={url.preset ?? ''}
            onChange={(v) => url.setPreset(v || undefined)}
            items={[
              { value: '', label: t('attendanceMonth.everyone'), count: ready ? counts[''] : undefined },
              { value: 'late', label: t('attendanceMonth.oftenLatePreset'), count: ready ? counts.late : undefined },
              { value: 'absent', label: t('attendanceMonth.absent'), count: ready ? counts.absent : undefined },
            ]}
          />
        </div>
      )}
      {/* The phone's line above a list holds nothing here: the dock searches and the presets are the row above. */}
      <div className={cn(phone && '[&_[data-table-toolbar]]:hidden [&_[data-table]_li+li]:-mt-px')}>
        <DataTable
          sheet={phone ? { ...sheet, presets: undefined } : sheet}
          rows={rows}
          url={url}
          counts={ready ? counts : undefined}
          total={all.length}
          onOpen={(l) => l && void navigate({ to: '/staff/$staffId', params: { staffId: l.row.id }, search: {} })}
          onRetry={() => void attendance.refetch()}
          state={state}
          foot={state || phone ? undefined : <p className="m-0 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{t('attendanceMonth.legend')}</p>}
        />
      </div>
    </>
  )

  if (phone) {
    return (
      // The shell's page is already this colour.
      <MobilePageFrame title={title} chrome="root" className="bg-transparent">
        <p className="-mt-3 -mb-1 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{sub}</p>
        {body}
      </MobilePageFrame>
    )
  }

  return (
    <div data-page="people-attendance-month" className="flex flex-col gap-4 px-8 pb-24 touch:px-6">
      <PageHero
        variant="page"
        title={title}
        description={sub}
        descriptionBelow
        menu={
          !off && (
            <PageActions
              primary={
                <>
                  <TileButton icon={<Download />} onClick={exportForPay} disabled={state === 'loading' || !online}>
                    {t('attendanceMonth.export')}
                  </TileButton>
                  {/* One filled button at a time: under a card that asks, this one steps down (P-2). */}
                  {(!touch || asks) && (
                    <TileButton solid={!asks} tinted={asks} icon={<Check />} onClick={markToday}>
                      {t('attendanceMonth.markToday')}
                    </TileButton>
                  )}
                </>
              }
            />
          )
        }
      />
      {body}
    </div>
  )
}
