/**
 * Open a teacher's times (POST .../slots): from, to, minutes per meeting and
 * the room. The times are listed as they will be and drawn dashed in the
 * teacher's column on the board while they are set; one go opens at most 48.
 */
import { useEffect, useMemo, useState } from 'react'
import { CalendarCheck } from 'lucide-react'
import { Button, Drawer, Field, Input, Select, cn, focusRing } from '@edforge/ui'
import { checkPlan, MAX_SLOTS, MEETING_LENGTHS, toMinutes, type Column, type Day } from './meetings-model'
import { useMeetingsText } from './meetingsText'
import { useOpenMeetingSlots, type TeacherFace } from './useMeetings'
import type { GhostTimes } from './MeetingBoard'

export interface OpenTimesPanelProps {
  schoolId: string
  day: Day
  /** The teacher the times are for; null lets a manager pick one. */
  teacherUserId: string | null
  /** The caller opens their own times. */
  mine: boolean
  /** Managers choose from these; a teacher never sees the picker. */
  teachers: TeacherFace[]
  byUser: Map<string, TeacherFace>
  columns: Column[]
  onGhost: (ghost: GhostTimes | null) => void
  onClose: () => void
}

const label = 'mb-1.5 block text-phone-footnote font-semibold text-[rgb(var(--text-primary))]'
const help = 'mt-1.5 block text-xs text-[rgb(var(--text-secondary))]'

export function OpenTimesPanel({ schoolId, day, teacherUserId, mine, teachers, byUser, columns, onGhost, onClose }: OpenTimesPanelProps) {
  const { m, n, clock, short, error } = useMeetingsText()
  const [teacher, setTeacher] = useState<string>(teacherUserId ?? '')
  const own = columns.find((c) => c.teacherUserId === teacher)
  const lastEnd = own?.slots.length ? own.slots[own.slots.length - 1].endTime : null
  const [from, setFrom] = useState(lastEnd ?? '13:00')
  const [to, setTo] = useState(() => {
    const start = toMinutes(lastEnd ?? '13:00')
    const end = Math.min(start + 120, 23 * 60)
    return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`
  })
  const [length, setLength] = useState(10)
  const [room, setRoom] = useState(own?.location ?? '')
  const open = useOpenMeetingSlots(schoolId, day.ptmId)
  const plan = useMemo(() => checkPlan(from, to, length, own?.slots ?? []), [from, to, length, own])
  const who = byUser.get(teacher)

  useEffect(() => {
    onGhost(teacher && plan.starts.length && plan.problem !== 'too-many' ? { teacherUserId: teacher, starts: plan.starts, length } : null)
  }, [teacher, plan, length, onGhost])
  useEffect(() => () => onGhost(null), [onGhost])

  const count = plan.starts.length
  const ready = !!teacher && count > 0 && plan.problem === null && !open.isPending
  const title = mine ? m('slots.titleMine') : who ? m('slots.titleFor', { name: who.first }) : m('action.openFor')
  const submitLabel = mine
    ? m('slots.submitMine', { count: n(count) })
    : who
      ? m('slots.submitFor', { count: n(count), name: who.first })
      : m('slots.submit', { count: n(count) })
  const problem =
    plan.problem === 'too-many'
      ? m('slots.problem.tooMany', { max: n(MAX_SLOTS), count: n(count) })
      : plan.problem
        ? m(`slots.problem.${plan.problem}`)
        : null

  const submit = () => {
    if (!ready) return
    open.mutate(
      { ...(mine ? {} : { teacherUserId: teacher }), from, to, slotMinutes: length, ...(room.trim() && { location: room.trim() }) },
      { onSuccess: onClose },
    )
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={title}
      presentation="auto"
      size="md"
      footer={
        <div className="flex flex-col gap-3">
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{day.status === 'draft' ? m('slots.sumDraft') : m('slots.sumOpen')}</p>
          {open.isError && (
            <p role="alert" className="m-0 text-sm font-medium text-[rgb(var(--state-danger-fg))]">
              {error(open.error)}
            </p>
          )}
          <Button type="button" onClick={submit} disabled={!ready} isLoading={open.isPending} className="w-full">
            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
            {submitLabel}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {!mine && (
          <Select
            label={m('slots.teacher')}
            required
            placeholder={m('slots.pick')}
            options={teachers.map((t) => ({ value: t.userId, label: t.name }))}
            value={teacher || null}
            onChange={(v) => setTeacher(v ?? '')}
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={m('slots.from')} required>
            <Input type="time" step={300} value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={m('slots.to')} required>
            <Input type="time" step={300} value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <div>
          <span id="ptm-length" className={label}>
            {m('slots.length')}
          </span>
          <div role="radiogroup" aria-labelledby="ptm-length" className="inline-flex flex-wrap gap-1 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
            {MEETING_LENGTHS.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={v === length}
                onClick={() => setLength(v)}
                className={cn(
                  'h-9 rounded-lg border-0 px-3 text-sm font-medium',
                  v === length ? 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] shadow-[var(--shadow-raised)]' : 'bg-transparent text-[rgb(var(--text-secondary))]',
                  focusRing,
                )}
              >
                {m('slots.minutes', { count: n(v) })}
              </button>
            ))}
          </div>
          <span className={help}>{m('slots.lengthHelp')}</span>
        </div>
        <Field label={m('slots.room')} optionalText={m('form.optional')}>
          <Input maxLength={100} value={room} placeholder={m('slots.roomPlaceholder')} onChange={(e) => setRoom(e.target.value)} />
        </Field>
        <div>
          {problem ? (
            <p role="status" className="m-0 text-sm font-medium text-[rgb(var(--state-warning-fg))]">
              {problem}
            </p>
          ) : (
            count > 0 && (
              <>
                <h3 className="m-0 mb-2 text-phone-subhead font-semibold">
                  {m('slots.preview', { count: n(count), from: clock(plan.starts[0]), to: clock(plan.starts[count - 1] + length) })}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {plan.starts.map((s) => (
                    <span key={s} className="rounded-md px-2 py-1 text-xs tabular-nums text-[rgb(var(--text-secondary))] shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]">
                      {short(s)}
                    </span>
                  ))}
                </div>
              </>
            )
          )}
          <span className={help}>{m('slots.breakHelp')}</span>
        </div>
      </div>
    </Drawer>
  )
}
