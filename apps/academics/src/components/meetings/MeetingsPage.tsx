/**
 * Parent-teacher meetings: one meeting day as the afternoon will happen,
 * room by room (acadPtm). Route trace: shell academicsRoute (/academics/$) →
 * academics meetingsRoute (/meetings) → this page. Leaders and the office see
 * every room and set days up; a teacher sees their own column and opens their
 * own times. With the switch off the entry points are hidden and a link lands
 * on a calm line.
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { CalendarCheck, CalendarDays, CalendarX, FileText, Pencil, Plus } from 'lucide-react'
import {
  Button,
  EmptyState,
  ErrorState,
  FreshLine,
  NoAccess,
  PageHero,
  Select,
  Skeleton,
  cn,
  useConfirm,
  useIsPhone,
} from '@edforge/ui'
import { schoolToday } from '@edforge/date-utils'
import { useActiveSchoolId } from '../../stores/app.store'
import { columnsOf, pickDay, stageOf, toMinutes, totalsOf, type Column, type Day } from './meetings-model'
import { MeetingBoard, MeetingRows, type GhostTimes } from './MeetingBoard'
import { FamilyPreview } from './FamilyPreview'
import { OpenTimesPanel } from './OpenTimesPanel'
import { DayForm } from './DayForm'
import { useMeetingsText } from './meetingsText'
import {
  useChildFaces,
  useMeetingDays,
  useMeetingRole,
  useMeetingSlots,
  useMeetingsOn,
  useTeacherFaces,
  useUpdateMeetingDay,
} from './useMeetings'

type Panel = { kind: 'new' } | { kind: 'edit' } | { kind: 'times'; teacherUserId: string | null; mine: boolean } | null

export function MeetingsPage({ dayId }: { dayId?: string }) {
  const schoolId = useActiveSchoolId() || ''
  const on = useMeetingsOn()
  const role = useMeetingRole(schoolId)
  const { m } = useMeetingsText()
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const allowed = role.manager || role.teacher
  const days = useMeetingDays(schoolId, on && allowed)
  const [panel, setPanel] = useState<Panel>(null)
  const today = schoolToday()

  const day = useMemo(() => {
    const items = days.data?.items ?? []
    return (dayId && items.find((d) => d.ptmId === dayId)) || pickDay(items, today)
  }, [days.data, dayId, today])

  const frame = (body: React.ReactNode, hero?: React.ReactNode) => (
    <div data-page="academics-meetings" className={cn('flex min-h-full flex-col gap-4', isPhone ? 'px-4 pb-28 pt-2' : 'p-4 lg:p-5')}>
      {hero ?? <PageHero variant="page" title={m('title')} back={{ label: m('back'), onClick: () => void navigate({ to: '/classrooms', search: {} as never }) }} />}
      {body}
    </div>
  )

  if (!on) {
    return frame(<EmptyState size="page" icon={<CalendarDays />} title={m('off.title')} description={m('off.body')} />)
  }
  if (!allowed) return frame(<NoAccess title={m('denied.title')} />)
  if (days.isError) {
    return frame(<ErrorState title={m('failed')} action={<Button variant="secondary" size="sm" onClick={() => void days.refetch()}>{m('retry')}</Button>} />)
  }
  if (days.isLoading) return frame(<BoardSkeleton />)

  const form =
    panel?.kind === 'new' || (panel?.kind === 'edit' && day) ? (
      <DayForm
        schoolId={schoolId}
        day={panel.kind === 'edit' ? day : null}
        onClose={() => setPanel(null)}
        onDone={(d) => {
          setPanel(null)
          void navigate({ to: '/meetings', search: { day: d.ptmId } as never })
        }}
      />
    ) : null

  if (!day) {
    return frame(
      <>
        <EmptyState
          size="page"
          icon={<CalendarDays />}
          title={m('empty.title')}
          description={role.manager ? m('empty.lead') : m('empty.teacher')}
          action={
            role.manager ? (
              <Button onClick={() => setPanel({ kind: 'new' })}>
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                {m('action.setUp')}
              </Button>
            ) : undefined
          }
        />
        {form}
      </>,
    )
  }

  return (
    <DayView
      key={day.ptmId}
      schoolId={schoolId}
      day={day}
      days={days.data?.items ?? []}
      role={role}
      panel={panel}
      setPanel={setPanel}
      form={form}
      frame={frame}
      asOf={days.dataUpdatedAt}
    />
  )
}

function DayView({
  schoolId,
  day,
  days,
  role,
  panel,
  setPanel,
  form,
  frame,
  asOf,
}: {
  schoolId: string
  day: Day
  days: Day[]
  role: ReturnType<typeof useMeetingRole>
  panel: Panel
  setPanel: (p: Panel) => void
  form: React.ReactNode
  frame: (body: React.ReactNode, hero?: React.ReactNode) => React.ReactNode
  asOf: number
}) {
  const { m, n, clock, date, grades } = useMeetingsText()
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const manager = role.manager
  const slots = useMeetingSlots(schoolId, day.ptmId, manager ? undefined : (role.userId ?? undefined))
  const faces = useTeacherFaces(schoolId)
  const all = useMemo(() => slots.data?.items ?? [], [slots.data])
  const columns = useMemo(() => columnsOf(all), [all])
  const children = useChildFaces(
    schoolId,
    all.filter((s) => s.bookedStudentId).map((s) => s.bookedStudentId as string),
  )
  const [ghost, setGhost] = useState<GhostTimes | null>(null)
  const onGhost = useCallback((g: GhostTimes | null) => setGhost(g), [])
  const update = useUpdateMeetingDay(schoolId, day.ptmId)
  const { confirm, sheet } = useConfirm()
  const stage = stageOf(day)
  const totals = totalsOf(columns)
  const mine = !manager && role.userId ? (columns.find((c) => c.teacherUserId === role.userId) ?? null) : null

  const span = all.length
    ? m('when', { from: clock(Math.min(...all.map((s) => toMinutes(s.startTime)))), to: clock(Math.max(...all.map((s) => toMinutes(s.endTime)))) })
    : null
  const sub = [date(day.date), span, grades(day)].filter(Boolean).join(' · ')

  const lead = (() => {
    if (panel?.kind === 'times' && ghost) {
      const who = faces.byUser.get(ghost.teacherUserId)
      if (manager && who) return m('lead.slots', { name: who.first })
    }
    if (!manager) {
      if (stage === 2) return m('lead.teacherClosed', { came: n(mine?.attended ?? 0), missed: n(mine?.noShow ?? 0) })
      if (!mine) return stage === 0 ? m('lead.teacherDraft') : m('lead.teacherNone')
      if (stage === 0) return m('lead.teacherDraft')
      return m('lead.teacherOpen', { booked: n(mine.booked), times: n(mine.slots.length), free: n(mine.slots.length - mine.booked) })
    }
    if (stage === 2) return m('lead.closed', { came: n(totals.attended), missed: n(totals.noShow) })
    if (totals.times === 0) return m('lead.noTimes')
    if (stage === 0) return m('lead.draft', { times: n(totals.times) })
    return m('lead.open', { count: totals.rooms, booked: n(totals.booked), times: n(totals.times), rooms: n(totals.rooms) })
  })()

  const openTimes = (teacherUserId: string | null, isMine: boolean) => setPanel({ kind: 'times', teacherUserId, mine: isMine })
  const closeBookings = async () => {
    const ok = await confirm({ tier: 2, title: m('closeConfirm.title'), body: m('closeConfirm.body'), confirmLabel: m('closeConfirm.go'), icon: CalendarX })
    if (ok) update.mutate({ action: 'close', version: day.version })
  }
  const outcomes = () => void navigate({ to: '/meetings/$ptmId/outcomes', params: { ptmId: day.ptmId }, search: {} as never })

  // Exactly one filled button: the next step for this person on this day.
  const primary = (() => {
    if (manager) {
      if (stage === 0) return { label: m('action.open'), icon: <CalendarCheck className="h-5 w-5" />, onClick: () => update.mutate({ action: 'open', version: day.version }), busy: update.isPending }
      if (stage === 2) return { label: m('action.outcomes'), icon: <FileText className="h-5 w-5" />, onClick: outcomes }
      return { label: m('action.openFor'), icon: <Plus className="h-5 w-5" />, onClick: () => openTimes(null, false) }
    }
    if (stage === 2) return mine?.booked ? { label: m('action.record'), icon: <FileText className="h-5 w-5" />, onClick: outcomes } : undefined
    return { label: mine ? m('action.openMore') : m('action.openMine'), icon: <CalendarCheck className="h-5 w-5" />, onClick: () => openTimes(role.userId, true) }
  })()
  const secondary = manager ? (
    <>
      {days.length > 1 && <DayPicker days={days} current={day} />}
      <Button variant="ghost" size="sm" onClick={() => setPanel({ kind: 'new' })}>
        <CalendarDays className="h-4 w-4" aria-hidden="true" />
        {m('action.newDay')}
      </Button>
      {stage !== 2 && (
        <Button variant="ghost" size="sm" onClick={() => setPanel({ kind: 'edit' })}>
          <Pencil className="h-4 w-4" aria-hidden="true" />
          {m('action.edit')}
        </Button>
      )}
      {stage === 1 && (
        <Button variant="ghost" size="sm" onClick={() => void closeBookings()}>
          <CalendarX className="h-4 w-4" aria-hidden="true" />
          {m('action.close')}
        </Button>
      )}
      {stage === 1 && totals.booked > 0 && (
        <Button variant="ghost" size="sm" onClick={outcomes}>
          <FileText className="h-4 w-4" aria-hidden="true" />
          {m('action.outcomes')}
        </Button>
      )}
    </>
  ) : stage !== 2 && mine?.booked ? (
    <Button variant="ghost" size="sm" onClick={outcomes}>
      <FileText className="h-4 w-4" aria-hidden="true" />
      {m('action.outcomes')}
    </Button>
  ) : undefined

  const hero = (
    <PageHero
      variant="page"
      title={day.title}
      description={sub}
      summary={sub}
      back={{ label: m('back'), onClick: () => void navigate({ to: '/classrooms', search: {} as never }) }}
      primary={primary}
      secondary={secondary}
    />
  )

  const shown: Column[] = manager ? columns : mine ? [mine] : []
  const previewTeacher = shown.find((c) => c.slots.length) ?? null
  const teacherFace = previewTeacher ? (faces.byUser.get(previewTeacher.teacherUserId) ?? null) : !manager && role.userId ? (faces.byUser.get(role.userId) ?? null) : null

  const body = (
    <>
      <Lifecycle stage={stage} />
      <div>
        <p className="m-0 mb-1 max-w-[46ch] text-lg font-semibold leading-7 md:text-phone-title3 md:leading-8">{lead}</p>
        <FreshLine asOf={Math.max(asOf, slots.dataUpdatedAt)} />
      </div>
      {secondary && <div className="flex flex-wrap gap-2 lg:hidden">{secondary}</div>}
      {slots.isError ? (
        <ErrorState title={m('failed')} action={<Button variant="secondary" size="sm" onClick={() => void slots.refetch()}>{m('retry')}</Button>} />
      ) : slots.isLoading ? (
        <BoardSkeleton />
      ) : isPhone ? (
        shown.length > 0 && <MeetingRows columns={shown} teachers={faces.byUser} preview={stage === 0} closed={stage === 2} />
      ) : (
        (shown.length > 0 || ghost) && (
          <MeetingBoard
            columns={shown}
            teachers={faces.byUser}
            children={children}
            preview={stage === 0}
            closed={stage === 2}
            ghost={ghost}
            onChild={(id) => void navigate({ to: '/students/$studentId', params: { studentId: id }, search: {} as never })}
          />
        )
      )}
      <section aria-labelledby="ptm-family" className="mt-2 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)] lg:items-start">
        <div>
          <h2 id="ptm-family" className="m-0 mb-1 font-display text-lg font-semibold">
            {stage === 0 ? m('family.willTitle') : m('family.title')}
          </h2>
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{m('family.where')}</p>
        </div>
        <FamilyPreview day={day} column={manager ? previewTeacher : mine} teacher={teacherFace} preview={stage === 0} />
      </section>
      {panel?.kind === 'times' && (
        <OpenTimesPanel
          schoolId={schoolId}
          day={day}
          teacherUserId={panel.teacherUserId}
          mine={panel.mine}
          teachers={faces.teachers}
          byUser={faces.byUser}
          columns={columns}
          onGhost={onGhost}
          onClose={() => setPanel(null)}
        />
      )}
      {form}
      {sheet}
    </>
  )
  return <>{frame(body, hero)}</>
}

function Lifecycle({ stage }: { stage: 0 | 1 | 2 }) {
  const { m } = useMeetingsText()
  const steps = [m('stage.draft'), m('stage.open'), m('stage.closed')]
  return (
    <ol aria-label={m('stageLabel')} className="m-0 flex list-none flex-wrap items-center gap-2 p-0 text-phone-footnote">
      {steps.map((s, i) => (
        <li key={s} aria-current={i === stage ? 'step' : undefined} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden="true" className="h-px w-4 bg-[rgb(var(--separator))]" />}
          <span className={cn(i === stage ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}>
            {i < stage && <span aria-hidden="true">✓ </span>}
            {s}
          </span>
        </li>
      ))}
    </ol>
  )
}

function DayPicker({ days, current }: { days: Day[]; current: Day }) {
  const { m, date } = useMeetingsText()
  const navigate = useNavigate()
  const sorted = [...days].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <Select
      aria-label={m('action.otherDays')}
      options={sorted.map((d) => ({ value: d.ptmId, label: `${date(d.date)} · ${d.title}` }))}
      value={current.ptmId}
      onChange={(v) => v && void navigate({ to: '/meetings', search: { day: v } as never })}
      buttonClassName="h-8 phone:h-11"
    />
  )
}

function BoardSkeleton() {
  return (
    <div className="grid gap-2.5 rounded-2xl bg-[rgb(var(--background-secondary))] p-3.5" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }} aria-hidden="true">
      {Array.from({ length: 5 }, (_, c) => (
        <div key={c} className="flex flex-col gap-1.5">
          <Skeleton className="mb-2 h-8 w-4/5" />
          {Array.from({ length: 10 }, (_, r) => (
            <Skeleton key={r} className="h-9 w-full rounded-lg" />
          ))}
        </div>
      ))}
    </div>
  )
}
