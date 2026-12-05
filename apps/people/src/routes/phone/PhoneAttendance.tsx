/**
 * P7 Staff attendance on a phone (/people/attendance, #717 plan §4 B1).
 * Everyone starts present and approved leave fills in by itself: full-day
 * leave is locked, a half day proposes ½. P / L / ½ / A per row; the time is
 * asked only for Late, in a sheet. Saving asks for a note for anyone absent
 * without leave. A sticky save bar carries the counts; no month strip.
 *
 * Upright it is the task screen for marking (`?mode=mark`, #756 D6): "Take
 * attendance", back to the day list, which it returns to once saved. On its
 * side it is still the page at /people/attendance, back to People.
 */
import { useEffect, useId, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronDown, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { useTenantContext } from '@edforge/forms'
import { readApiError } from '@edforge/api-client/errors'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { Avatar, Button, EmptyState, GroupedList, MobileCardRow, MobilePageFrame, PickerSheet, Sheet, StatusChoice, StickySaveBar, type StatusChoiceOption } from '@edforge/ui'
import { Field, Input, Textarea } from '@edforge/ui/forms'
import { useActiveSchoolId } from '../../stores/app.store'
import { useMarkStaffAttendance, usePeopleRoster, useSchoolConfig, useSchoolDays, useSchoolLeave, useStaffAttendance } from '../../hooks/usePeopleData'
import { parseApiError } from '../../services/people.service'
import {
  ATTENDANCE_TONE,
  STAFF_ATTENDANCE_VERSION_CONFLICT,
  buildRegister,
  calendarKindOf,
  isHalfDay,
  jobKey,
  leaveTypeKey,
  registerCounts,
  schoolMonthOf,
  toEntries,
  weekdayOf,
  type AttendanceSearch,
  type RegisterLine,
  type StaffAttendanceStatus,
} from '../../lib/people'
import { usePush } from './push'

const CHOICES: Array<Exclude<StaffAttendanceStatus, 'on_leave'>> = ['present', 'late', 'half_day', 'absent']

/** Full-day leave is locked in; a half day stays a choice. */
const lockedByLeave = (l: RegisterLine) => !!l.leave && !isHalfDay(l.leave.durationType) && l.status === 'on_leave'

export function PhoneAttendance() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const search = useSearch({ strict: false }) as AttendanceSearch
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const isAdmin = useIsTenantAdmin()
  const archetype = useTenantContext().archetype ?? null
  const { today, calendar, format } = useSchoolDate()
  const date = search.date && search.date <= today ? search.date : today
  const marking = search.mode === 'mark'
  const dayList = search.date ? { date: search.date } : {}
  const month = useMemo(() => schoolMonthOf(date, calendarKindOf(calendar)), [date, calendar])
  const schoolDays = useSchoolDays(schoolId)
  const config = useSchoolConfig(schoolId)
  const enabled = config.data?.features?.staffAttendance === true
  const roster = usePeopleRoster(schoolId)
  const leave = useSchoolLeave(schoolId, month.from, month.to, enabled && isLead)
  const att = useStaffAttendance(schoolId, month.from, month.to, enabled && isLead)
  const mark = useMarkStaffAttendance(schoolId ?? '')
  const savedDay = att.data?.days.find((d) => d.date === date)
  const base = useMemo(() => buildRegister(roster.rows, leave.data?.items ?? [], savedDay, date), [roster.rows, leave.data, savedDay, date])
  const [lines, setLines] = useState<RegisterLine[]>(base)
  const [lateFor, setLateFor] = useState<RegisterLine | null>(null)
  const [lateTime, setLateTime] = useState('')
  const [notesOpen, setNotesOpen] = useState(false)
  const [daysOpen, setDaysOpen] = useState(false)
  const timeId = useId()
  useEffect(() => setLines(base), [base])
  const n = (v: number) => localDigits(v, i18n.language)

  const change = (id: string, patch: Partial<RegisterLine>) => setLines((prev) => prev.map((l) => (l.row.id === id ? { ...l, ...patch } : l)))
  const counts = registerCounts(lines)
  const absentNoLeave = lines.filter((l) => l.status === 'absent' && !l.leave)
  const openDays = useMemo(() => month.days.filter((d) => d <= today && schoolDays.includes(weekdayOf(d))).reverse(), [month.days, today, schoolDays])
  const options: StatusChoiceOption<Exclude<StaffAttendanceStatus, 'on_leave'>>[] = CHOICES.map((s) => ({
    value: s,
    short: t(`attendance.phone.short.${s}`),
    label: t(`attendance.status.${s}`),
    tone: ATTENDANCE_TONE[s],
  }))

  const save = async () => {
    try {
      await mark.mutateAsync({ date, entries: toEntries(lines), expectedVersion: savedDay?.version })
      setNotesOpen(false)
      toast.success(t('attendance.saved', { date: format(date, 'medium') }))
      // The task is done: back to the day list, which now shows the day as saved.
      if (marking) void navigate({ to: '/attendance', search: dayList })
    } catch (err) {
      const parsed = parseApiError(err)
      if (readApiError(err).status === 409 && parsed.code === STAFF_ATTENDANCE_VERSION_CONFLICT) {
        toast.error(t('attendance.conflict'))
        void att.refetch()
        return
      }
      toast.error(parsed.message)
    }
  }
  const onSave = () => (absentNoLeave.length > 0 ? setNotesOpen(true) : void save())

  if (!schoolId) return null
  const back = marking ? { label: t('attendance.phone.title'), ...push({ to: '/attendance', search: dayList }) } : { label: t('peopleOverview.title'), ...push({ to: '/', search: {} }) }
  const title = marking ? t('attendance.phone.take') : t('attendance.phone.title')
  if (!isLead || (config.isSuccess && !enabled)) {
    return (
      <MobilePageFrame chrome="pushed" hideTabBar title={title} back={back}>
        {!isLead ? (
          <EmptyState size="card" title={t('attendance.leadsOnly')} />
        ) : (
          <EmptyState
            size="card"
            title={t('attendance.off.title')}
            description={isAdmin ? t('attendance.off.body') : t('attendance.off.askAdmin')}
            action={isAdmin ? <a className="inline-flex h-11 items-center px-4 text-base font-semibold text-[rgb(var(--tint))] no-underline" href={`/settings/organization/schools/${schoolId}?tab=attendance`} onClick={appLinkClick(`/settings/organization/schools/${schoolId}?tab=attendance`)}>{t('attendance.off.turnOn')}</a> : undefined}
          />
        )}
      </MobilePageFrame>
    )
  }

  const loading = !config.isSuccess || !roster.ready || leave.isPending || att.isPending
  const failed = config.isError || !!roster.error || leave.isError || att.isError
  const meta = (l: RegisterLine) => {
    const job = t(jobKey(l.row.staff.role), { defaultValue: l.row.staff.role })
    if (lockedByLeave(l) && l.leave) return t('attendance.phone.onLeave', { type: t(leaveTypeKey(l.leave.leaveType, archetype)).toLowerCase() })
    if (l.status === 'late') return <span className="text-[rgb(var(--state-warning-fg))]">{l.checkIn ? t('attendance.phone.lateAt', { time: l.checkIn }) : t('attendance.status.late')}</span>
    if (l.status === 'half_day') return l.leave?.durationType === 'half_day_am' ? t('attendance.phone.halfMorning') : l.leave?.durationType === 'half_day_pm' ? t('attendance.phone.halfAfternoon') : t('attendance.status.half_day')
    if (l.status === 'absent') return <span className="text-[rgb(var(--state-danger-fg))]">{l.leave ? t('attendance.status.absent') : t('attendance.phone.absentNoLeave')}</span>
    return job
  }
  const summary = [
    t('attendance.phone.count.present', { count: counts.present, n: n(counts.present) }),
    counts.late && <span key="late" className="text-[rgb(var(--state-warning-fg))]">{t('attendance.phone.count.late', { count: counts.late, n: n(counts.late) })}</span>,
    counts.half_day && t('attendance.phone.count.half_day', { count: counts.half_day, n: n(counts.half_day) }),
    counts.absent && <span key="absent" className="text-[rgb(var(--state-danger-fg))]">{t('attendance.phone.count.absent', { count: counts.absent, n: n(counts.absent) })}</span>,
  ].filter(Boolean)

  return (
    <MobilePageFrame chrome="pushed" hideTabBar
      title={title}
      back={back}
      state={failed ? 'error' : loading ? 'loading' : 'ready'}
      onRetry={() => {
        if (config.isError) void config.refetch()
        roster.refetch()
        void leave.refetch()
        void att.refetch()
      }}
      subtitle={
        <span className="flex flex-col items-start">
          <button type="button" onClick={() => setDaysOpen(true)} className="inline-flex min-h-11 items-center gap-1 border-0 bg-transparent p-0 text-base font-medium text-[rgb(var(--tint))]">
            {date === today ? t('attendance.phone.today', { date: format(date, 'weekday') }) : format(date, 'weekday')}
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">{t('attendance.phone.pickDay')}</span>
          </button>
          <span>{t('attendance.phone.lead')}</span>
        </span>
      }
      bottomBar={
        !loading && !failed && lines.length > 0 ? (
          <StickySaveBar
            summary={summary.map((s, i) => <span key={i}>{i > 0 && ' · '}{s}</span>)}
            status={counts.on_leave ? t('attendance.phone.count.on_leave', { count: counts.on_leave, n: n(counts.on_leave) }) : undefined}
            primary={{ label: t('attendance.phone.save'), onPress: onSave, busy: mark.isPending }}
          />
        ) : undefined
      }
    >
      {lines.length === 0 ? (
        <EmptyState size="card" title={t('staffList.empty.none')} />
      ) : (
        <GroupedList aria-label={t('attendance.register')} footer={t('attendance.phone.footer')}>
          {lines.map((l) => (
            <MobileCardRow
              key={l.row.id}
              leading={
                <span className="relative block">
                  <Avatar name={l.row.name || '?'} size="md" className="ring-0" />
                  {l.status === 'absent' && !l.leave && <i aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 block h-3.5 w-3.5 rounded-full border-2 border-[rgb(var(--background-secondary))] bg-[rgb(var(--state-danger-mark))]" />}
                </span>
              }
              title={l.row.name}
              meta={meta(l)}
              control={
                lockedByLeave(l) ? (
                  <span className="inline-flex items-center gap-1.5 text-base text-[rgb(var(--text-secondary))]">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    {t('attendance.phone.leave')}
                  </span>
                ) : (
                  <StatusChoice
                    aria-label={t('attendance.for', { name: l.row.name })}
                    value={l.status === 'on_leave' ? null : l.status}
                    options={options}
                    onChange={(s) => {
                      if (s === 'late') {
                        setLateTime(l.checkIn ?? '')
                        setLateFor(l)
                      }
                      change(l.row.id, { status: s, ...(s !== 'late' && s !== 'present' && { checkIn: undefined }) })
                    }}
                  />
                )
              }
            />
          ))}
        </GroupedList>
      )}

      <Sheet
        open={!!lateFor}
        onClose={() => setLateFor(null)}
        closeOnBack
        title={lateFor ? t('attendance.phone.lateTitle', { name: lateFor.row.name }) : ''}
        footer={
          <Button size="lg" className="w-full" onClick={() => { if (lateFor) change(lateFor.row.id, { checkIn: lateTime || undefined }); setLateFor(null) }}>
            {t('attendance.phone.done')}
          </Button>
        }
      >
        <Field label={t('attendance.phone.cameAt')} controlId={timeId}>
          <Input id={timeId} type="time" value={lateTime} onChange={(e) => setLateTime(e.target.value)} className="text-base" />
        </Field>
      </Sheet>

      <Sheet
        open={notesOpen}
        onClose={() => setNotesOpen(false)}
        closeOnBack
        closeDisabled={mark.isPending}
        title={t('attendance.phone.notesTitle', { count: absentNoLeave.length, n: n(absentNoLeave.length) })}
        description={t('attendance.phone.notesBody')}
        footer={<Button size="lg" className="w-full" onClick={() => void save()} isLoading={mark.isPending}>{t('attendance.phone.save')}</Button>}
      >
        <div className="flex flex-col gap-4">
          {absentNoLeave.map((l) => (
            <Field key={l.row.id} label={l.row.name} controlId={`note-${l.row.id}`}>
              <Textarea id={`note-${l.row.id}`} value={l.note ?? ''} onChange={(e) => change(l.row.id, { note: e.target.value })} rows={2} maxLength={200} className="text-base" placeholder={t('attendance.phone.notePh')} />
            </Field>
          ))}
        </div>
      </Sheet>

      <PickerSheet
        open={daysOpen}
        onClose={() => setDaysOpen(false)}
        title={t('attendance.phone.pickDay')}
        options={openDays.map((d) => ({ value: d === today ? '' : d, label: d === today ? t('attendance.phone.today', { date: format(d, 'weekday') }) : format(d, 'weekday') }))}
        value={date === today ? '' : date}
        onSelect={(v) => void navigate({ to: '/attendance', search: (prev: Record<string, unknown>) => ({ ...prev, date: v || undefined }), replace: true })}
      />
    </MobilePageFrame>
  )
}
