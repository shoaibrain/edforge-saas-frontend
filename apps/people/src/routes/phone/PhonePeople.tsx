/**
 * P1 People on a phone (/people, #717 plan §4 B1). Who is in today (a ring on
 * the People area colour), what needs the operator, most urgent first, the
 * teaching load, and the sections. Every figure comes from the roster the
 * desktop overview reads; today's P / L / ½ / A comes from one staff
 * attendance read, and only while the school has staff attendance on.
 */
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { AvatarStack, Button, EmptyState, GroupedList, ListRow, Meter, MobilePageFrame, Ring, useMediaQuery } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { useTenantContext } from '@edforge/forms'
import { useActiveSchoolId } from '../../stores/app.store'
import { useSchools } from '../../hooks/useSchools'
import { usePeopleRoster, useSchoolConfig, useStaffAttendance } from '../../hooks/usePeopleData'
import { awayToday, byUrgency, calendarKindOf, leaveTypeKey, monthLabel, needTone, needsYou, periodLoad, schoolMonthOf, type Need } from '../../lib/people'
import { usePush } from './push'
import { oneLineCaption } from './caption'

const TONE_TEXT = { danger: 'text-[rgb(var(--state-danger-fg))]', warning: 'text-[rgb(var(--state-warning-fg))]' } as const

export function PhonePeople() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const isAdmin = useIsTenantAdmin()
  const archetype = useTenantContext().archetype ?? null
  const { calendar, format } = useSchoolDate()
  const { schoolMap } = useSchools()
  const { rows, counts, leaves, today, ready, error, refetch } = usePeopleRoster(schoolId)
  const config = useSchoolConfig(schoolId)
  const attendanceOn = isLead && config.data?.features?.staffAttendance === true
  const attendance = useStaffAttendance(schoolId, today, today, attendanceOn)
  const n = (v: number) => localDigits(v, i18n.language)
  const ne = i18n.language?.startsWith('ne')
  const narrow = useMediaQuery('(max-width: 399px)')

  if (!schoolId) return null

  const day = attendanceOn ? attendance.data?.days.find((d) => d.date === today) : undefined
  const marked = day?.entries ?? []
  const tally = (s: string) => marked.filter((e) => e.status === s).length
  const inToday = day ? tally('present') + tally('late') + tally('half_day') : counts.working
  const staffToday = day ? marked.length : counts.onStaff
  const away = awayToday(rows)
  const needs = isLead ? byUrgency(needsYou(rows, leaves)) : []
  const load = periodLoad(rows)
  const bands = load?.bands ?? null
  const month = monthLabel(schoolMonthOf(today, calendarKindOf(calendar)), ne ? 'ne' : 'en').split(' ')[0]

  const dayLine = day
    ? [
        tally('late') && t('peopleOverview.phone.late', { count: tally('late'), n: n(tally('late')) }),
        tally('half_day') && t('peopleOverview.phone.halfDay', { count: tally('half_day'), n: n(tally('half_day')) }),
        tally('absent') && t('peopleOverview.phone.absent', { count: tally('absent'), n: n(tally('absent')) }),
        tally('on_leave') && t('peopleOverview.phone.onLeave', { count: tally('on_leave'), n: n(tally('on_leave')) }),
      ]
    : [counts.away && t('peopleOverview.phone.onLeave', { count: counts.away, n: n(counts.away) })]
  const awayNames = away.map((r) => {
    const l = r.today.kind === 'leave' || r.today.kind === 'long' ? r.today.leave : undefined
    return l ? t('peopleOverview.phone.awayName', { name: r.name, type: t(leaveTypeKey(l.leaveType, archetype)).toLowerCase() }) : r.name
  })

  const needLink = (need: Need) => (need.kind === 'requests' ? push({ to: '/leave', search: {} }) : push({ to: '/staff', search: { flag: need.kind } }))

  const state = error ? 'error' : !ready ? 'loading' : 'ready'
  return (
    <MobilePageFrame
      title={t('peopleOverview.title')}
      chrome="root"
      caption={oneLineCaption(schoolMap.get(schoolId), format(today, narrow ? 'long' : 'weekday'))}
      state={state}
      onRetry={refetch}
      errorTitle={t('staffList.error')}
      trailing={
        isAdmin ? (
          <Button variant="ghost" size="icon" aria-label={t('staffList.add')} onClick={() => void navigate({ to: '/staff/new' })}>
            <Plus className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <EmptyState
          size="card"
          title={t('peopleOverview.first.title')}
          description={t('peopleOverview.first.body')}
          action={isAdmin ? <Button onClick={() => void navigate({ to: '/staff/new' })}>{t('staffList.add')}</Button> : undefined}
        />
      ) : (
        <>
          <GroupedList aria-label={attendanceOn ? t('peopleOverview.phone.inToday') : t('staffList.title')}>
            {attendanceOn ? (
              <ListRow
                leading={
                  <Ring
                    percentage={staffToday ? (inToday / staffToday) * 100 : 0}
                    size={56}
                    strokeWidth={7}
                    tone="people"
                    label={t('peopleOverview.phone.ringLabel', { n: n(inToday), of: n(staffToday) })}
                  />
                }
                title={
                  <span className="flex flex-col">
                    <span className="text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.phone.inToday')}</span>
                    <span className="text-xl font-bold">{t('peopleOverview.phone.ofStaff', { n: n(inToday), of: n(staffToday) })}</span>
                    {dayLine.some(Boolean) && <span className="text-sm text-[rgb(var(--text-secondary))]">{dayLine.filter(Boolean).join(' · ')}</span>}
                  </span>
                }
                {...push({ to: '/attendance', search: {} })}
              />
            ) : (
              <ListRow
                title={
                  <span className="flex flex-col">
                    <span className="text-xl font-bold">{t('peopleOverview.phone.staffCount', { n: n(counts.onStaff) })}</span>
                    {dayLine.some(Boolean) && <span className="text-sm text-[rgb(var(--text-secondary))]">{dayLine.filter(Boolean).join(' · ')}</span>}
                  </span>
                }
                {...push({ to: '/staff', search: {} })}
              />
            )}
            {away.length > 0 && (
              <ListRow
                leading={<AvatarStack people={away.map((r) => ({ name: r.name, src: avatarUrl('staff', r.id) }))} max={3} label={t('peopleOverview.phone.awayLabel', { count: away.length, n: n(away.length) })} />}
                title={<span className="text-sm text-[rgb(var(--text-secondary))]">{awayNames.join(' · ')}</span>}
              />
            )}
          </GroupedList>

          {needs.length > 0 && (
            <GroupedList header={t('peopleOverview.phone.needsYou')} footer={t('peopleOverview.phone.needsFooter')}>
              {needs.map((need) => (
                <ListRow
                  key={need.kind}
                  title={t(`peopleOverview.phone.need.${need.kind}`)}
                  subtitle={<span className={TONE_TEXT[needTone(need.kind)]}>{t(`peopleOverview.phone.needSub.${need.kind}`, { count: need.count, n: n(need.count) })}</span>}
                  {...needLink(need)}
                />
              ))}
            </GroupedList>
          )}

          {load && (
            <GroupedList header={t('peopleOverview.phone.load')}>
              {bands ? (
                <>
                  <ListRow title={<span className="font-semibold">{t('peopleOverview.phone.loadSentence', { count: bands.high, n: n(bands.high) })}</span>} />
                  <li className="flex flex-col gap-2.5 px-4 pb-3.5 pt-1">
                    {(['high', 'mid', 'low'] as const).map((b) => (
                      <span key={b} className="grid grid-cols-[6rem_minmax(0,1fr)_2rem] items-center gap-3 text-base">
                        <span className="text-[rgb(var(--text-secondary))]">{t(`peopleOverview.phone.loadBand.${b}`)}</span>
                        <Meter value={bands[b]} max={load.timetabled} tone="people" label={`${t(`peopleOverview.phone.loadBand.${b}`)}: ${n(bands[b])}`} />
                        <b className="text-end tabular-nums">{n(bands[b])}</b>
                      </span>
                    ))}
                  </li>
                </>
              ) : (
                <ListRow
                  title={<span className="font-semibold">{t('peopleOverview.phone.timetabled', { count: load.timetabled, n: n(load.timetabled), of: n(load.teachers) })}</span>}
                  subtitle={t('peopleOverview.phone.timetabledSub')}
                />
              )}
            </GroupedList>
          )}

          <GroupedList aria-label={t('peopleOverview.phone.sections')}>
            {attendanceOn && <ListRow title={t('staffList.title')} value={n(counts.onStaff)} {...push({ to: '/staff', search: {} })} />}
            {isLead && <ListRow title={t('leaveBoard.title')} value={month} {...push({ to: '/leave', search: {} })} />}
            {attendanceOn && (
              <ListRow
                title={t('peopleOverview.phone.staffAttendance')}
                value={attendance.isSuccess ? (day ? t('peopleOverview.phone.marked') : t('peopleOverview.phone.notMarked')) : undefined}
                {...push({ to: '/attendance', search: {} })}
              />
            )}
          </GroupedList>
        </>
      )}
    </MobilePageFrame>
  )
}
