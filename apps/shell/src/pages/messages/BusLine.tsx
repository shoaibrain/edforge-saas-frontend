/**
 * A bus note opened: the child's route as a line of stops on the school's
 * clock, their own stop marked, and when they got on and off this trip.
 * Only today's trip is known (the bus view has no history), so an older
 * bus note shows its words alone.
 */
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { formatSchoolTime, localDigits, useSchoolSettings } from '@edforge/date-utils'
import { getStudentBus, messagesKeys, type StudentBusView } from '@edforge/api-client/school-life'
import type { RoleContext } from '@edforge/api-client'
import { Skeleton, cn } from '@edforge/ui'

interface BusLineProps {
  schoolId: string
  studentId: string
  /** The child's first name, when the family's own list knows it. */
  name?: string
  role: RoleContext
  /** When the note arrived: picks the morning or the afternoon run when no trip is running. */
  at: string
}

type Direction = 'to_school' | 'from_school'

function clock(hhmm: string | undefined, language: string): string {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  const text = `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
  return localDigits(text, language)
}

export function directionOf(view: StudentBusView, at: string, timeZone?: string | null): Direction {
  if (view.trip) return view.trip.direction
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: timeZone ?? undefined }).format(new Date(at)))
  return hour < 12 ? 'to_school' : 'from_school'
}

export function BusLine({ schoolId, studentId, name, role, at }: BusLineProps) {
  const { t, i18n } = useTranslation('messages')
  const language = i18n.language
  const timeZone = useSchoolSettings()?.timezone
  const bus = useQuery({
    queryKey: messagesKeys.studentBus(schoolId, studentId),
    queryFn: () => getStudentBus(schoolId, studentId, role),
    staleTime: 60_000,
    retry: false,
  })

  if (bus.isPending) {
    return (
      <div aria-hidden="true" className="flex flex-col gap-3 py-1">
        <Skeleton className="h-4 w-40" />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    )
  }
  if (bus.isError || !bus.data) {
    return <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('bus.unavailable')}</p>
  }

  const view = bus.data
  const direction = directionOf(view, at, timeZone)
  const mine = direction === 'to_school' ? view.pickupStopId : view.dropStopId
  const stops = direction === 'to_school' ? view.stops : [...view.stops].reverse()
  const time = (s: StudentBusView['stops'][number]) => clock(direction === 'to_school' ? s.pickupTime : s.dropTime, language)
  const who = name ?? t('bus.yourChild')
  const boarded = view.ride?.boardedAt ? formatSchoolTime(view.ride.boardedAt, { language }) : null
  const dropped = view.ride?.droppedAt ? formatSchoolTime(view.ride.droppedAt, { language }) : null

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">
        {t(direction === 'to_school' ? 'bus.headMorning' : 'bus.headAfternoon', { route: view.routeName })}
      </p>
      <ol className="m-0 flex list-none flex-col p-0">
        {stops.map((stop, i) => {
          const isMine = stop.stopId === mine
          const last = i === stops.length - 1
          let label = stop.name
          if (isMine) {
            if (direction === 'to_school' && boarded) label = t('bus.gotOnHere', { stop: stop.name, name: who, time: boarded })
            else if (direction === 'from_school' && dropped) label = t('bus.gotOffHere', { stop: stop.name, name: who, time: dropped })
            else label = t('bus.theirStop', { stop: stop.name, name: who })
          }
          return (
            <li key={stop.stopId} className="relative flex min-h-10 items-start gap-3" aria-current={isMine ? 'location' : undefined}>
              {!last && <span aria-hidden="true" className="absolute top-[18px] -bottom-[6px] left-[6px] w-0.5 bg-[rgb(var(--separator))]" />}
              <span
                aria-hidden="true"
                className={cn(
                  'relative mt-1 flex-none rounded-full',
                  isMine ? 'size-3.5 border-2 border-[rgb(var(--text-primary))] bg-[rgb(var(--background-secondary))]' : 'mx-0.5 mt-1.5 size-2.5 bg-[rgb(var(--text-secondary))]',
                )}
              />
              <span className={cn('min-w-0 flex-1 pb-3 text-sm leading-5', isMine ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-primary))]')}>{label}</span>
              <span className={cn('pb-3 text-sm tabular-nums leading-5', isMine ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}>{time(stop)}</span>
            </li>
          )
        })}
      </ol>
      {!view.trip && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('bus.noTrip', { route: view.routeName })}</p>}
    </div>
  )
}
