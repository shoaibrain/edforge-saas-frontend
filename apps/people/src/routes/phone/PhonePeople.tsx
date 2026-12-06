/**
 * P1 People on a phone on its side (/people, #717 plan §4 B1); upright, the
 * overview is `PortraitPeople` (#756 board E1). Who is in today (a ring on
 * the People area colour), what needs the operator, most urgent first, and
 * the sections. Every figure comes from the roster the desktop overview
 * reads; today's P / L / ½ / A comes from one staff attendance read, and only
 * while the school has staff attendance on. The teaching load hint left with
 * X-5.
 */
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { AvatarStack, Button, EmptyState, GroupedList, ListRow, MobilePageFrame, Ring } from '@edforge/ui'
import { useTenantContext } from '@edforge/forms'
import { useActiveSchoolId } from '../../stores/app.store'
import { usePeopleRoster, useSchoolConfig, useStaffAttendance } from '../../hooks/usePeopleData'
import { awayToday, buildRegister, byUrgency, calendarKindOf, inToday, leaveTypeKey, markedCounts, monthLabel, needTone, needsYou, schoolMonthOf, type Need } from '../../lib/people'
import { usePush } from './push'

const TONE_TEXT = { danger: 'text-[rgb(var(--state-danger-fg))]', warning: 'text-[rgb(var(--state-warning-fg))]' } as const

export function PhonePeople() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const isAdmin = useIsTenantAdmin()
  const archetype = useTenantContext().archetype ?? null
  const { calendar } = useSchoolDate()
  const { rows, counts, leaves, today, ready, error, refetch } = usePeopleRoster(schoolId, { leave: true, classrooms: true })
  const config = useSchoolConfig(schoolId)
  const attendanceOn = isLead && config.data?.features?.staffAttendance === true
  const attendance = useStaffAttendance(schoolId, today, today, attendanceOn)
  const n = (v: number) => localDigits(v, i18n.language)
  const ne = i18n.language?.startsWith('ne')

  if (!schoolId) return null

  const day = attendanceOn ? attendance.data?.days.find((d) => d.date === today) : undefined
  // "In today" by the one rule (W2-E2, S3-16): people marked in, of the day's register, and nothing
  // until the day is saved, as upright and on the day list. Never everyone on staff assumed in.
  const lines = buildRegister(rows, leaves, day, today)
  const register = inToday(lines, day)
  const saved = markedCounts(lines)
  const tally = (s: keyof typeof saved) => saved[s]
  const away = awayToday(rows)
  const needs = isLead ? byUrgency(needsYou(rows, leaves)) : []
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
                  register ? (
                    <Ring
                      percentage={register.of ? (register.in / register.of) * 100 : 0}
                      size={56}
                      strokeWidth={7}
                      tone="people"
                      label={t('peopleOverview.phone.ringLabel', { n: n(register.in), of: n(register.of) })}
                    />
                  ) : undefined
                }
                title={
                  <span className="flex flex-col">
                    <span className="text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.phone.inToday')}</span>
                    {register ? (
                      <span className="text-xl font-bold">{t('peopleOverview.phone.ofStaff', { n: n(register.in), of: n(register.of) })}</span>
                    ) : (
                      attendance.isSuccess && (
                        <>
                          <span className="text-xl font-bold text-[rgb(var(--state-warning-fg))]">{t('peopleOverview.phone.stat.notTaken')}</span>
                          <span className="text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.phone.stat.notTakenSub')}</span>
                        </>
                      )
                    )}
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
                leading={<AvatarStack people={away.map((r) => ({ name: r.name }))} max={3} label={t('peopleOverview.phone.awayLabel', { count: away.length, n: n(away.length) })} />}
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
