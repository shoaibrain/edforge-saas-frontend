/**
 * Leave › Students: the leave families asked for. A leader answers the
 * school's; a teacher answers for their homeroom and reads the other classes
 * they teach. What waits, then what is approved and still ahead, beside the
 * month (a phone has the lists alone). A row opens the request while it is
 * the viewer's to answer, and the student otherwise.
 */
import { useState, type ReactNode } from 'react'
import { CalendarCheck, Plus } from 'lucide-react'
import { useSearch, useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits, schoolDayOf, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { useIsSchoolLead } from '@edforge/abac'
import { useDockPlace } from '@edforge/config/dock-place'
import { navigateApp } from '@edforge/config/school-context-channel'
import { EmptyLine, EmptyState, ErrorState, OfflineLine, QueueLead, QueueListSkeleton, QueueMonthSkeleton, QueueRow, QueueSection, QueueSplit, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { useSchoolDays } from '../../hooks/usePeopleData'
import { useHomerooms } from '../../hooks/useHomerooms'
import { RecordStudentLeave } from './RecordStudentLeave'
import { useStudentLeavePlace } from '../../hooks/useStudentLeavePlace'
import { calendarKindOf, leaveClasses, monthLabel, onDay, othersByClass, schoolMonthOf, studentLead, weekdayOf, type LeaveSearch, type StudentLeaveRow } from '../../lib/people'
import { DecideStudentLeave } from './DecideStudentLeave'
import { LeaveFrame, type WhoseChoice } from './LeaveFrame'
import { MonthBoard, MonthNav } from './LeaveMonth'
import { useLeaveWords } from './leave-words'

function Row({ row, sub, asked, open, selected }: { row: StudentLeaveRow; sub: string; asked?: string; open?: { href: string; onPress: () => void }; selected?: boolean }) {
  const { t, i18n } = useTranslation('people')
  const photo = useApiImage(row.photoUrl ? rowPhotoPath(row.photoUrl) : null)
  const name = row.name ?? t('leaveBoard.student.unnamed')
  const href = open?.href ?? `/academics/students/${row.leave.studentId}`
  return (
    <QueueRow
      face={{ id: row.leave.studentId, name, photoUrl: photo }}
      title={name}
      tag={row.klass && localDigits(row.klass, i18n.language)}
      sub={<>{sub}{asked && <span className="block">{asked}</span>}</>}
      href={href}
      selected={selected}
      onSelect={open?.onPress ?? (() => navigateApp(href))}
    />
  )
}

export function StudentLeave({ schoolId, whose }: { schoolId: string; whose: WhoseChoice }) {
  const { t, i18n } = useTranslation('people')
  const language = i18n.language
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as LeaveSearch
  const leads = useIsSchoolLead(schoolId)
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const { today, calendar, format } = useSchoolDate()
  const { n, dates, asked } = useLeaveWords()
  const kind = calendarKindOf(calendar)
  const now = schoolMonthOf(today, kind)
  const month = phone || !search.month ? now : schoolMonthOf(search.month, kind)
  const schoolDays = useSchoolDays(schoolId)
  const read = useStudentLeavePlace(schoolId, month, today)
  const { rows, isError, isLoading } = read
  useDockPlace({ shape: 'list', kind: 'Leave', asks: isError })

  const nowLabel = localDigits(monthLabel(now, language?.startsWith('ne') ? 'ne' : 'en'), language)
  const mine = rows.filter((r) => r.waiting && (leads || r.mine))
  // Kept while its panel is open: once someone else answers, the row leaves the queue and the panel says so.
  const [held, setHeld] = useState<StudentLeaveRow>()
  const waitingOpen = mine.find((r) => r.leave.leaveId === search.req)
  if (waitingOpen && waitingOpen !== held) setHeld(waitingOpen)
  const request = waitingOpen ?? (held && held.leave.leaveId === search.req ? held : undefined)
  const openRequest = (req: string | undefined) => void navigate({ to: '/leave', search: (prev: Record<string, unknown>) => ({ ...prev, req }), replace: true })
  const others = leads ? [] : othersByClass(rows)
  const ahead = rows.filter((r) => !r.waiting && r.leave.toDate >= today)
  const nothing = mine.length + others.length + ahead.length === 0
  const lead = studentLead(mine, today, leads)
  const klass = (v: string) => localDigits(v, language)
  const classes = leaveClasses(rows).map(klass)
  const classWords = classes.length > 1 ? t('leaveBoard.student.classes', { first: classes.slice(0, -1).join(', '), rest: classes.at(-1) }) : classes[0]

  const sub = () => {
    if (isError || isLoading) return undefined
    if (nothing) return nowLabel
    if (!leads) return [classWords, t('leaveBoard.student.waitingForYou', { n: n(mine.length) })].filter(Boolean).join(' · ')
    return [t('leaveBoard.sub.waiting', { n: n(mine.length) }), t('leaveBoard.sub.away', { n: n(rows.filter((r) => onDay(r, today)).length) }), nowLabel].join(' · ')
  }
  const line = ({ leave }: StudentLeaveRow) =>
    [t(`leaveBoard.student.category.${leave.category}`), dates(leave.fromDate, leave.toDate), t('leaveBoard.student.days', { count: leave.days, n: n(leave.days) })].join(' · ')
  const askedLine = ({ leave }: StudentLeaveRow) =>
    schoolDayOf(leave.requestedAt) === today ? t('leaveBoard.asked.todayAt', { time: formatSchoolTime(leave.requestedAt, { language }) }) : asked(leave.requestedAt)
  const leadLine = () => {
    if (!lead?.row.name) return undefined
    const { fromDate } = lead.row.leave
    const name = leads ? lead.row.name : lead.row.name.split(' ')[0]
    const key = lead.kind === 'started' && !leads ? 'startedYou' : lead.kind
    return t(`leaveBoard.student.${key}`, { name, day: `${weekdayName(weekdayOf(fromDate), language)}, ${format(fromDate, 'monthDay')}` })
  }
  const time = read.asOf && formatSchoolTime(new Date(read.asOf), { language })

  const rooms = useHomerooms(schoolId, !leads)
  const canRecord = leads || !!rooms?.length
  const recording = !!search.rec && canRecord
  const setRec = (rec: true | undefined) => void navigate({ to: '/leave', search: (prev: Record<string, unknown>) => ({ ...prev, rec }), replace: true })
  const recordButton = (label: string, look: string) => canRecord && (
    <button type="button" className={`ef-btn touch:text-base touch:leading-5.5 ${look}`} disabled={!online} onClick={() => setRec(true)}>
      <Plus aria-hidden="true" />
      {label}
    </button>
  )

  const body = (): ReactNode => {
    if (isError) return <ErrorState className="max-w-160" title={t('leaveBoard.student.error')} onRetry={read.refetch} />
    if (isLoading) {
      return (
        <div aria-busy="true">
          <span role="status" className="sr-only">{t('leaveBoard.student.loading')}</span>
          <QueueSplit wide list={<QueueListSkeleton />} board={<QueueMonthSkeleton />} />
        </div>
      )
    }
    const offline = !online && !request && time && <OfflineLine offline savesHere={false} note={t('leaveBoard.offline')} className="mb-3" asOf={time} />
    if (nothing && !search.month) {
      return (
        <>
          {offline}
          <EmptyState
            className="max-w-160"
            icon={<CalendarCheck />}
            title={t('leaveBoard.student.emptyTitle')}
            description={t('leaveBoard.student.empty')}
            action={recordButton(t('leaveBoard.student.recordFor'), 'filled')}
          />
        </>
      )
    }
    const leadWords = leadLine()
    const list = (
      <>
        {offline}
        {leadWords && <QueueLead>{leadWords}</QueueLead>}
        {mine.length > 0 ? (
          <QueueSection heading="quiet" title={t('leaveBoard.waitingYou')} count={mine.length} after={online && time && <OfflineLine className="mt-3.25" asOf={time} />}>
            {mine.map((r) => (
              <Row
                key={r.leave.leaveId}
                row={r}
                sub={line(r)}
                asked={askedLine(r)}
                selected={r.leave.leaveId === request?.leave.leaveId}
                open={{ href: `/people/leave?whose=students&req=${r.leave.leaveId}`, onPress: () => openRequest(r.leave.leaveId) }}
              />
            ))}
          </QueueSection>
        ) : (
          <EmptyLine className="mb-6">{t('leaveBoard.noneWaiting')}</EmptyLine>
        )}
        {others.map((g) => {
          const name = g.klass ? klass(g.klass) : t('leaveBoard.student.unnamed')
          return (
            <QueueSection key={g.klass ?? ''} heading="quiet" title={t('leaveBoard.student.inClass', { class: name })}>
              {g.rows.map((r) => <Row key={r.leave.leaveId} row={r} sub={line(r)} asked={t('leaveBoard.student.homeroom', { class: name })} />)}
            </QueueSection>
          )
        })}
        {ahead.length > 0 && (
          <QueueSection heading="quiet" title={t('leaveBoard.student.approved')}>
            {ahead.map((r) => <Row key={r.leave.leaveId} row={r} sub={line(r)} />)}
          </QueueSection>
        )}
      </>
    )
    return (
      <QueueSplit
        wide
        list={list}
        board={
          <>
            <MonthNav compact month={month} today={today} onMonth={(day) => void navigate({ to: '/leave', search: (prev: Record<string, unknown>) => ({ ...prev, month: day }), replace: true })} />
            <MonthBoard
              compact
              month={month}
              today={today}
              schoolDays={schoolDays}
              closures={read.closures}
              itemsOn={(day) =>
                rows
                  .filter((r) => onDay(r, day))
                  .map((r) => {
                    const first = (r.name ?? t('leaveBoard.student.unnamed')).split(' ')[0]!
                    return { id: r.leave.leaveId, asking: r.waiting, label: r.klass ? t('leaveBoard.student.onDay', { name: first, class: klass(r.klass) }) : first }
                  })
              }
              footnote={t(read.closuresKnown ? 'leaveBoard.key' : 'leaveBoard.keyNoHolidays')}
            />
          </>
        }
      />
    )
  }

  const records = !phone && !isError && !isLoading && !nothing
  return (
    <LeaveFrame sub={sub()} action={records && recordButton(t('leaveBoard.record.open'), 'plain mt-3')} whose={whose}>
      {body()}
      {request && !online && <span data-page-offline="" hidden />}
      {request && <DecideStudentLeave key={request.leave.leaveId} schoolId={schoolId} row={request} onClose={() => openRequest(undefined)} />}
      {recording && !request && <RecordStudentLeave schoolId={schoolId} rooms={leads ? undefined : rooms} onClose={() => setRec(undefined)} />}
    </LeaveFrame>
  )
}
