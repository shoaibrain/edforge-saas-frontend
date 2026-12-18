/**
 * Between two families, one tap says how it went (PATCH .../slots/{slotId}).
 * Route trace: academics meetingOutcomesRoute (/meetings/$ptmId/outcomes) →
 * this page. The afternoon is a list in time order with a now line; the
 * meeting on now is open with Met and Didn't come, and once tapped it folds
 * to one line and the next family rises into its place. A teacher records
 * their own room; leaders and the office pick any room.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check, UserX } from 'lucide-react'
import { Avatar, Button, EmptyState, Field, Textarea, ErrorState, FreshLine, NoAccess, PageHero, Skeleton, cn, focusRing, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { isCode } from '@edforge/api-client'
import { schoolToday } from '@edforge/date-utils'
import type { PtmOutcome } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../stores/app.store'
import { afternoonOf, columnsOf, nowLineAt, toMinutes, type Slot } from './meetings-model'
import { useMeetingsText } from './meetingsText'
import { useChildFaces, useMeetingDay, useMeetingRole, useMeetingSlots, useMeetingsOn, useTeacherFaces, useUpdateMeetingSlot, type ChildFace } from './useMeetings'

function nowMinutes(dayIso: string): number | null {
  const now = new Date()
  return schoolToday() === dayIso ? now.getHours() * 60 + now.getMinutes() : null
}

export function OutcomesPage({ ptmId, teacher: teacherParam }: { ptmId: string; teacher?: string }) {
  const schoolId = useActiveSchoolId() || ''
  const on = useMeetingsOn()
  const role = useMeetingRole(schoolId)
  const { m, n, date } = useMeetingsText()
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const day = useMeetingDay(schoolId, on ? ptmId : null)
  const slots = useMeetingSlots(schoolId, on ? ptmId : null, role.manager ? undefined : (role.userId ?? undefined))
  const faces = useTeacherFaces(schoolId)
  const columns = useMemo(() => columnsOf((slots.data?.items ?? []).filter((s) => s.booked)), [slots.data])
  const teacher = role.manager ? (teacherParam && columns.some((c) => c.teacherUserId === teacherParam) ? teacherParam : (columns[0]?.teacherUserId ?? null)) : role.userId
  const mineSlots = useMemo(() => (slots.data?.items ?? []).filter((s) => s.teacherUserId === teacher), [slots.data, teacher])
  const children = useChildFaces(
    schoolId,
    mineSlots.filter((s) => s.bookedStudentId).map((s) => s.bookedStudentId as string),
  )
  const [clock, setClock] = useState(() => (day.data ? nowMinutes(day.data.date) : null))
  useEffect(() => {
    if (!day.data) return
    const tick = () => setClock(nowMinutes(day.data.date))
    tick()
    const id = window.setInterval(tick, 30_000)
    return () => window.clearInterval(id)
  }, [day.data])
  const { rows, current } = afternoonOf(mineSlots, clock)
  const nowAt = nowLineAt(rows, clock)
  const done = rows.filter((r) => r.outcome).length
  const came = rows.filter((r) => r.outcome === 'attended').length

  const frame = (body: React.ReactNode) => (
    <div data-page="academics-meeting-outcomes" className={cn('flex min-h-full flex-col gap-4', isPhone ? 'px-4 pb-28 pt-2' : 'p-4 lg:p-5')}>
      <PageHero
        variant="page"
        title={m('outcomes.title')}
        description={day.data ? `${day.data.title} · ${date(day.data.date)}` : undefined}
        summary={day.data ? date(day.data.date) : undefined}
        back={{ label: m('outcomes.back'), everyWidth: true, onClick: () => void navigate({ to: '/meetings', search: { day: ptmId } as never }) }}
      />
      {body}
    </div>
  )

  if (!on) return frame(<EmptyState size="page" title={m('off.title')} description={m('off.body')} />)
  if (!role.manager && !role.teacher) return frame(<NoAccess />)
  if (day.isError || slots.isError) {
    return frame(<ErrorState title={m('failed')} action={<Button variant="secondary" size="sm" onClick={() => { void day.refetch(); void slots.refetch() }}>{m('retry')}</Button>} />)
  }
  if (day.isLoading || slots.isLoading) {
    return frame(
      <div className="flex flex-col gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>,
    )
  }

  const rooms = role.manager && columns.length > 1 && (
    <nav aria-label={m('outcomes.rooms')} className="flex flex-col gap-1">
      {columns.map((c) => {
        const who = faces.byUser.get(c.teacherUserId)
        const rec = c.slots.filter((s) => s.outcome).length
        const sel = c.teacherUserId === teacher
        return (
          <button
            key={c.teacherUserId}
            type="button"
            aria-current={sel ? 'page' : undefined}
            onClick={() => void navigate({ to: '/meetings/$ptmId/outcomes', params: { ptmId }, search: { teacher: c.teacherUserId } as never })}
            className={cn(
              'flex min-h-11 items-center gap-2.5 rounded-xl border-0 px-3 py-2 text-start',
              sel ? 'bg-[rgb(var(--background-tertiary))]' : 'bg-transparent hover:bg-[rgb(var(--background-tertiary)/0.6)]',
              focusRing,
            )}
          >
            <Avatar name={who?.name} photoUrl={who?.photoUrl} personId={who?.staffId ?? c.teacherUserId} size="sm" />
            <span className="flex min-w-0 flex-col">
              <b className="truncate text-sm font-semibold">{who?.name ?? '—'}</b>
              <small className="text-xs text-[rgb(var(--text-secondary))]">
                {[c.location, m('outcomes.recorded', { done: n(rec), count: n(c.slots.length) })].filter(Boolean).join(' · ')}
              </small>
            </span>
          </button>
        )
      })}
    </nav>
  )

  const lead = rows.length === 0 ? null : done === rows.length ? m('outcomes.leadDone', { count: n(rows.length), came: n(came), missed: n(rows.length - came) }) : m('outcomes.lead', { done: n(done), count: n(rows.length) })

  const list =
    rows.length === 0 ? (
      <EmptyState size="card" title={role.manager ? m('outcomes.emptyRoom') : m('outcomes.empty')} />
    ) : (
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map((s, i) => (
          <li key={s.slotId} className="contents">
            {nowAt === i && <NowLine />}
            <OutcomeRow schoolId={schoolId} ptmId={ptmId} slot={s} kid={s.bookedStudentId ? children.get(s.bookedStudentId) : undefined} open={i === current} />
          </li>
        ))}
        {nowAt === rows.length && <NowLine />}
      </ol>
    )

  return frame(
    <>
      {lead && (
        <div>
          <p className="m-0 mb-1 text-lg font-semibold md:text-phone-title3 md:leading-8">{lead}</p>
          <FreshLine asOf={slots.dataUpdatedAt} />
        </div>
      )}
      {rooms ? (
        <div className="grid gap-5 md:grid-cols-[260px_minmax(0,1fr)] md:items-start">
          {rooms}
          <div className="min-w-0 max-w-3xl">{list}</div>
        </div>
      ) : (
        <div className="max-w-3xl">{list}</div>
      )}
    </>,
  )
}

function NowLine() {
  const { m } = useMeetingsText()
  return (
    <div role="separator" aria-label={m('outcomes.now')} className="flex items-center gap-2 py-0.5 text-xs font-semibold text-[rgb(var(--state-danger-fg))]">
      <span>{m('outcomes.now')}</span>
      <span aria-hidden="true" className="h-0.5 flex-1 rounded-full bg-[rgb(var(--state-danger-fg)/0.6)]" />
    </div>
  )
}

function OutcomeRow({ schoolId, ptmId, slot, kid, open }: { schoolId: string; ptmId: string; slot: Slot; kid?: ChildFace; open: boolean }) {
  const { m, clock } = useMeetingsText()
  const online = useOnlineStatus()
  const save = useUpdateMeetingSlot(schoolId, ptmId)
  const [expanded, setExpanded] = useState(open)
  const [minutes, setMinutes] = useState(slot.minutes ?? '')
  const [stale, setStale] = useState(false)
  useEffect(() => setExpanded(open), [open])
  useEffect(() => {
    if (!stale) setMinutes(slot.minutes ?? '')
  }, [slot.minutes, stale])

  const send = (body: { outcome?: PtmOutcome; minutes?: string | null }, version = slot.version) =>
    save.mutate(
      { slotId: slot.slotId, body: { ...body, version } },
      {
        onSuccess: () => {
          setStale(false)
          if (body.outcome) setExpanded(false)
        },
        onError: (e) => {
          if (isCode(e, 'PTM_SLOT_CHANGED')) setStale(true)
        },
      },
    )

  const grade = kid?.grade ? m('gradeOf', { grade: kid.grade }) : ''
  const word = slot.outcome === 'attended' ? m('outcomes.came') : slot.outcome === 'no_show' ? m('outcomes.missed') : null
  const waiting = save.isPending && !online

  if (!expanded) {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-3 shadow-[var(--shadow-raised)]">
        <time className="w-18 shrink-0 pt-0.5 text-sm tabular-nums text-[rgb(var(--text-secondary))]">{clock(toMinutes(slot.startTime))}</time>
        <Avatar name={kid?.name} personKind="student" personId={slot.bookedStudentId} size="sm" className={cn(slot.outcome === 'no_show' && 'opacity-50 grayscale')} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <b className="text-phone-subhead font-semibold">{kid?.name ?? '—'}</b>
            {grade && <span className="text-xs text-[rgb(var(--text-secondary))]">{grade}</span>}
          </div>
          {word && <span className={cn('text-sm', slot.outcome === 'no_show' ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--state-success-fg))]')}>{word}{waiting ? ` · ${m('outcomes.waiting')}` : ''}</span>}
          {slot.minutes && <p className="m-0 mt-0.5 line-clamp-2 text-sm text-[rgb(var(--text-secondary))]">{slot.minutes}</p>}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setExpanded(true)}>
          {m('outcomes.change')}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-4 shadow-[var(--shadow-raised)] ring-1 ring-[rgb(var(--tint)/0.35)]">
      <div className="flex items-center gap-3">
        <time className="w-18 shrink-0 text-sm font-semibold tabular-nums">{clock(toMinutes(slot.startTime))}</time>
        <Avatar name={kid?.name} personKind="student" personId={slot.bookedStudentId} size="md" />
        <div className="min-w-0">
          <b className="block text-phone-body font-semibold">{kid?.name ?? '—'}</b>
          {grade && <span className="text-sm text-[rgb(var(--text-secondary))]">{grade}</span>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => send({ outcome: 'attended' })} disabled={save.isPending} aria-pressed={slot.outcome === 'attended'}>
          <Check className="h-4 w-4" aria-hidden="true" />
          {m('outcomes.met')}
        </Button>
        <Button variant="secondary" onClick={() => send({ outcome: 'no_show' })} disabled={save.isPending} aria-pressed={slot.outcome === 'no_show'}>
          <UserX className="h-4 w-4" aria-hidden="true" />
          {m('outcomes.noShow')}
        </Button>
      </div>
      <Field label={m('outcomes.minutes')} helperText={m('outcomes.minutesWho')}>
        <Textarea rows={3} maxLength={2000} value={minutes} placeholder={m('outcomes.minutesPlaceholder')} onChange={(e) => setMinutes(e.target.value)} />
      </Field>
      {stale ? (
        <div role="alert" className="flex flex-col gap-2 rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
          <span>{m('outcomes.stale')}</span>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => send({ minutes: minutes.trim() || null })}>
              {m('outcomes.saveOver')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { setStale(false); setMinutes(slot.minutes ?? '') }}>
              {m('outcomes.letGo')}
            </Button>
          </div>
        </div>
      ) : (
        (minutes.trim() !== (slot.minutes ?? '') || save.isError) && (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" onClick={() => send({ minutes: minutes.trim() || null })} isLoading={save.isPending && online}>
              {m('outcomes.saveMinutes')}
            </Button>
            {waiting && <span className="text-xs text-[rgb(var(--text-secondary))]">{m('outcomes.waiting')}</span>}
            {save.isError && <span role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{m('errors.generic')}</span>}
          </div>
        )
      )}
    </div>
  )
}
