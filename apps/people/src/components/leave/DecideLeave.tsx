/**
 * One request, opened beside the board (a sheet on a phone): who asks, for which
 * days and why, their leave this year and who else is away then. The principal
 * or an organization admin answers; anyone else reads who will.
 */
import { Check } from 'lucide-react'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { Trans, useTranslation } from '@edforge/i18n'
import { schoolDayOf, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { DecideFine, DecideGroup, DecideHeading, DecidePanel, DecideWho, ErrorState, QueueRow, showHigToast, useOnlineStatus } from '@edforge/ui'
import { useApproveRequest } from '../../hooks/useApproveRequest'
import { usePersonLeave } from '../../hooks/useOwnLeave'
import { usePrincipalName } from '../../hooks/usePeopleData'
import { calendarKindOf, covers, isHalfDay, jobKey, jobWords, leaveEnd, leaveTypeKey, monthName, openDays, schoolMonthOf, weekdayOf, type Closures, type LeaveRow, type PersonRow } from '../../lib/people'
import { usePush } from '../../routes/phone/push'
import { PanelFoot } from './PanelFoot'
import { useLeaveWords } from './leave-words'

function AlsoAway({ row, photoUrl }: { row: LeaveRow; photoUrl?: string | null }) {
  const { t } = useTranslation('people')
  const { format } = useSchoolDate()
  const { type } = useLeaveWords()
  const photo = useApiImage(photoUrl ? rowPhotoPath(photoUrl) : null)
  const { staffId, staffName } = row.leave
  return <QueueRow small face={{ id: staffId, name: staffName, photoUrl: photo }} title={staffName} sub={t('leaveBoard.decide.till', { type: type(row), date: format(leaveEnd(row.leave), 'monthDay') })} />
}

export function DecideLeave({ schoolId, row, rows, people, schoolDays, closures, daysKnown, decides, onClose }: {
  schoolId: string
  row: LeaveRow
  /** Everyone's leave, to say who else is away. */
  rows: readonly LeaveRow[]
  people: ReadonlyMap<string, PersonRow>
  schoolDays: readonly number[]
  closures: Closures
  /** Whether the school's closed days are known for these dates; without them its length is left out. */
  daysKnown: boolean
  decides: boolean
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('people')
  const locale = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const { today, calendar, format } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const online = useOnlineStatus()
  const push = usePush()
  const { n, dates, asked } = useLeaveWords()
  const { leave } = row
  const { staffId, staffName: name } = leave
  const first = name.split(' ')[0]!
  const person = people.get(staffId)
  const photo = useApiImage(person?.staff.photoUrl ? rowPhotoPath(person.staff.photoUrl) : null)
  const principal = usePrincipalName(schoolId)
  const year = usePersonLeave(schoolId, staffId, today)
  const { state, approve } = useApproveRequest()

  const open = openDays(leave, schoolDays, closures)
  const half = isHalfDay(leave.durationType)
  const dayOn = (day: string) => t('leaveBoard.ask.dayOn', { weekday: weekdayName(weekdayOf(day), i18n.language), date: format(day, 'monthDay') })
  const when = () => {
    if (!daysKnown || open.length === 0) return dates(leave.startDate.slice(0, 10), leaveEnd(leave))
    const [from, to] = [dayOn(open[0]!), dayOn(open.at(-1)!)]
    if (half) return t('leaveBoard.decide.half', { day: from, part: t(leave.durationType === 'half_day_am' ? 'leaveBoard.ask.morning' : 'leaveBoard.ask.afternoon').toLowerCase() })
    return open.length === 1 ? from : t(open.length === 2 ? 'leaveBoard.ask.two' : 'leaveBoard.ask.span', { first: from, second: to, last: to })
  }
  const kind = t('leaveBoard.record.kind', { type: t(leaveTypeKey(leave.leaveType, archetype)) })
  const length = half ? t('leaveBoard.decide.halfDay') : t('leaveBoard.ask.schoolDays', { count: row.days, n: n(row.days) })

  /** "3 days taken · 1 in December, 2 in January". The months are left out where a half day would make them add up wrong. */
  const taken = () => {
    const { own } = year
    if (own.taken === 0) return t('leaveBoard.decide.none')
    const months = new Map<string, { name: string; days: number }>()
    for (const { day, state: is } of own.days) {
      if (is !== 'taken') continue
      const month = schoolMonthOf(day, calendarKindOf(calendar))
      months.set(month.from, { name: monthName(month, locale), days: (months.get(month.from)?.days ?? 0) + 1 })
    }
    const parts = [...months.values()]
    const whole = parts.reduce((all, m) => all + m.days, 0) === own.taken
    const line = t('leaveBoard.decide.taken', { count: own.taken, n: n(own.taken) })
    return whole ? `${line} · ${parts.map((m) => t('leaveBoard.decide.inMonth', { n: n(m.days), month: m.name })).join(', ')}` : line
  }

  const others = rows.filter((r) => r.state !== 'wait' && r.leave.staffId !== staffId && open.some((day) => covers(r.leave, day)))
  const askedOn = asked(schoolDayOf(leave.createdAt) ? leave.createdAt : undefined)
  const job = person && jobWords(t(jobKey(person.staff.role), { defaultValue: person.staff.role }), person.staff.title, person.staff.role)
  const askedWords = locale === 'en' && job ? askedOn?.replace(/^A/, 'a') : askedOn

  const yes = async () => {
    if (!online || !(await approve(leave))) return
    onClose()
    showHigToast({ message: t('leaveBoard.decide.approved', { name }) })
  }
  // Turning down needs a reason, which is given on the person's own leave.
  const no = push({ to: '/staff/$staffId', params: { staffId }, search: { tab: 'leave' } })

  const foot = decides ? (
    <PanelFoot
      failed={state === 'failed' ? { what: t('leaveBoard.record.waiting'), rest: t('leaveBoard.decide.failedRest', { name: first }) } : undefined}
      offline={online ? undefined : t('leaveBoard.decide.offline')}
    >
      <div className="flex gap-2">
        <button type="button" className="ef-btn min-h-12 flex-1 bg-[rgb(var(--background-tertiary))] text-base text-[rgb(var(--text-primary))]" disabled={state === 'sending'} onClick={no.onPress}>
          {t('leaveBoard.decide.turnDown')}
        </button>
        <button type="button" className="ef-btn filled min-h-12 flex-2 text-base" aria-disabled={!online || undefined} aria-busy={state === 'sending' || undefined} onClick={() => void yes()}>
          {state === 'failed' ? t('leaveBoard.ask.again') : (
            <>
              <Check aria-hidden="true" />
              {half ? t('leaveBoard.decide.approveHalf') : daysKnown && row.days > 0 ? t('leaveBoard.decide.approve', { count: row.days, n: n(row.days) }) : t('leaveBoard.decide.approveOnly')}
            </>
          )}
        </button>
      </div>
    </PanelFoot>
  ) : (
    <PanelFoot sum={principal ? <Trans t={t} i18nKey="leaveBoard.decide.waitsFor" values={{ name: principal }} components={{ b: <b /> }} /> : t('leaveBoard.decide.waits')} />
  )

  return (
    <DecidePanel open onClose={onClose} title={t('leaveBoard.decide.title')} label={t('leaveBoard.decide.from', { name })} closeLabel={t('leaveBoard.ask.close')} busy={state === 'sending'} foot={foot}>
      <DecideWho face={{ id: staffId, name, photoUrl: photo }} name={name} meta={[job, askedWords].filter(Boolean).join(' · ')} />
      <div className="px-4 pt-1" data-clarity-mask="true">
        <div className="ef-display text-lg leading-6.5 font-semibold">{daysKnown && row.days > 0 ? t('leaveBoard.decide.what', { kind, length }) : kind}</div>
        <div className="mt-0.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{when()}</div>
        {leave.reason && <div className="mt-2.5 text-sm break-words text-[rgb(var(--text-secondary))]">{t('leaveBoard.decide.quote', { reason: leave.reason })}</div>}
      </div>
      {leave.reason && <DecideFine>{t('leaveBoard.decide.seenBy', { name: first })}</DecideFine>}
      <DecideHeading>{t('leaveBoard.decide.year')}</DecideHeading>
      <DecideGroup padded>
        {year.isError ? (
          <ErrorState size="inline" title={t('leaveBoard.decide.yearError')} onRetry={year.refetch} />
        ) : year.isLoading ? (
          <span role="status" className="text-sm leading-5.5 text-[rgb(var(--text-secondary))]">{t('leaveBoard.loading')}</span>
        ) : (
          <div className="flex justify-between gap-3 text-sm leading-5.5">
            <span>{taken()}</span>
            {daysKnown && row.days > 0 && <span className="flex-none text-[rgb(var(--text-secondary))] tabular-nums">{t('leaveBoard.decide.withThis', { n: n(year.own.taken + row.days) })}</span>}
          </div>
        )}
      </DecideGroup>
      {others.length > 0 && (
        <>
          <DecideHeading>{t('leaveBoard.decide.alsoAway')}</DecideHeading>
          <DecideGroup>
            {others.map((r) => <AlsoAway key={r.leave.leaveId} row={r} photoUrl={people.get(r.leave.staffId)?.staff.photoUrl} />)}
          </DecideGroup>
        </>
      )}
    </DecidePanel>
  )
}
