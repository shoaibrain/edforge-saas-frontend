/**
 * The shift form at `/academics/setup/day?shift=<id>|new` (SET-B6, canvas
 * DeskShiftForm on tablet and desktop, PhoneShift on phones): name and
 * hours, grades, periods on the bell ribbon bound to ClassPeriods, and days,
 * with the summary rail's checks, changes and Ed-Fi record. Saves through
 * useShiftForm: the shift's periods, then the bell.
 */
import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, Bell, CalendarDays, CalendarX2, Check, Clock, History, PencilLine, Snowflake, Sunrise, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  ChangeDiff,
  CheckList,
  GuidedFormLayout,
  InlineAlert,
  StatusBadge,
  SummaryRail,
  SummaryRecord,
  checkFit,
  cn,
  focusRing,
  isBreak,
  lengthOf,
  useConfirm,
  type CheckItem,
  type ChangeRow,
  type MobilePageBack,
} from '@edforge/ui'
import type { BellScheduleResponseDto } from '@edforge/types/scheduling'
import { SettingsFrame } from '@/components/settings/SettingsShared'
import { useSchoolGradeChips } from '@/components/scheduling/useSchoolGradeChips'
import { schedulingErrorMessage } from '@/lib/scheduling/errors'
import { useClassesData } from '../classes/useClassesData'
import type { DayData } from './useDayData'
import { NEW_SHIFT } from './search'
import { DAY_ROUTE, gradeSpan } from './parts'
import { defaultBell, draftFromBell, isGraded, successorDraft } from './shift-draft'
import { useShiftForm, type Rename, type ShiftForm as Form } from './useShiftForm'
import { deleteRefusal, useShiftDelete } from './shift-delete'
import { ShiftSaveError, ShiftSteps, useShiftText, type ShiftText, type StepsProps } from './shift-parts'
import { PhoneShift } from './PhoneShift'

export interface ShiftFormProps {
  data: DayData
  schoolId: string
  /** A bell id, or `new`. */
  shift: string
  /** With a new shift: the bell it gives new timings to from a later date. */
  from?: string
  phone: boolean
  back: MobilePageBack
  canCreate: boolean
  canDelete: boolean
  /** The dates using a shift couldn't be read: open the dates sheet on Clear instead. */
  onClearDates: () => void
}

export function ShiftForm({ data, schoolId, shift, from, phone, back, canCreate, canDelete, onClearDates }: ShiftFormProps) {
  const { f } = useShiftText()
  const bell = shift === NEW_SHIFT ? null : (data.bells.find((b) => b.bellScheduleId === shift) ?? null)
  const template = shift === NEW_SHIFT && from ? (data.bells.find((b) => b.bellScheduleId === from && (b.gradeLevels?.length ?? 0) > 0) ?? null) : null
  if (shift !== NEW_SHIFT && !bell) {
    return (
      <SettingsFrame title={f('missingTitle')} width="narrow" back={back}>
        <InlineAlert variant="info">{f('missing')}</InlineAlert>
      </SettingsFrame>
    )
  }
  return (
    <ShiftFormBody
      key={bell?.bellScheduleId ?? `${NEW_SHIFT}:${template?.bellScheduleId ?? ''}`}
      data={data}
      schoolId={schoolId}
      bell={bell}
      template={template}
      phone={phone}
      back={back}
      canCreate={canCreate}
      canDelete={canDelete}
      onClearDates={onClearDates}
    />
  )
}

/** Delete with a tier-2 confirm; a refusal for dates that still use the shift offers to clear them, then deletes again. */
function useDeleteShift({ schoolId, bell, today, onDone, onClearDates }: { schoolId: string; bell: BellScheduleResponseDto | null; today: string; onDone: () => void; onClearDates: () => void }) {
  const text = useShiftText()
  const { f, n } = text
  const { confirm, sheet } = useConfirm()
  const writes = useShiftDelete(schoolId)
  const [busy, setBusy] = useState(false)
  if (!bell) return { sheet, busy, start: undefined }
  const id = bell.bellScheduleId
  const name = bell.bellScheduleName
  const fail = (err: unknown) => toast.error(schedulingErrorMessage(err, text.t))
  const deleted = () => {
    toast.success(f('delete.done', { name }))
    onDone()
  }

  const clearThenDelete = async (dates: readonly string[]) => {
    try {
      await writes.clearDates(dates)
      await writes.remove(id)
      deleted()
    } catch (err) {
      fail(err)
    }
  }

  const offerClear = async () => {
    const dates = await writes.findDates(id, today)
    if (!dates || dates.length === 0) {
      toast.info(f('delete.pickDates', { name }))
      onClearDates()
      return
    }
    const ok = await confirm({
      tier: 2,
      icon: CalendarX2,
      title: f('delete.inUseTitle', { name }),
      body: f('delete.inUseBody', { count: dates.length, n: n(dates.length), name, first: text.date(dates[0]!), last: text.date(dates[dates.length - 1]!) }),
      fix: { label: f('delete.clearFix'), onFix: () => clearThenDelete(dates) },
      confirmLabel: f('delete.confirm'),
      cancelLabel: f('cancel'),
    })
    if (ok) await attempt()
  }

  const attempt = async (): Promise<void> => {
    try {
      await writes.remove(id)
      deleted()
    } catch (err) {
      if (deleteRefusal(err) === 'calendar_dates') return offerClear()
      fail(err)
    }
  }

  const start = async () => {
    const ok = await confirm({
      tier: 2,
      title: f('delete.title', { name }),
      body: f(isGraded(draftFromBell(bell)) ? 'delete.bodyGraded' : 'delete.body'),
      confirmLabel: f('delete.confirm'),
      cancelLabel: f('cancel'),
    })
    if (!ok) return
    setBusy(true)
    try {
      await attempt()
    } finally {
      setBusy(false)
    }
  }
  return { sheet, busy, start }
}

/** The dates and the bells a refused swap would end (409 BELL_BACKDATED_SWAP or BELL_SUPERSEDES meta). */
function endingMeta(error: unknown): { effectiveDate: string; endDate: string; bellScheduleIds: string[] } {
  const meta = (error as { response?: { data?: { meta?: { effectiveDate?: unknown; endDate?: unknown; bellScheduleIds?: unknown } } } })?.response?.data?.meta
  return {
    effectiveDate: typeof meta?.effectiveDate === 'string' ? meta.effectiveDate.slice(0, 10) : '',
    endDate: typeof meta?.endDate === 'string' ? meta.endDate.slice(0, 10) : '',
    bellScheduleIds: Array.isArray(meta?.bellScheduleIds) ? meta.bellScheduleIds.filter((id): id is string => typeof id === 'string') : [],
  }
}

/** The day after `date` (YYYY-MM-DD). */
const dayAfter = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

function ShiftFormBody({
  data,
  schoolId,
  bell,
  template,
  phone,
  back,
  canCreate,
  canDelete,
  onClearDates,
}: Omit<ShiftFormProps, 'shift' | 'from'> & { bell: BellScheduleResponseDto | null; template: BellScheduleResponseDto | null }) {
  const text = useShiftText()
  const { f, n } = text
  const navigate = useNavigate()
  const { confirm, sheet } = useConfirm()
  const classes = useClassesData(schoolId)
  const { grades } = useSchoolGradeChips(schoolId)

  const confirmRenames = (renames: Rename[]) =>
    confirm({
      tier: 2,
      icon: PencilLine,
      title: renames.length === 1 ? f('rename.title', { name: renames[0]!.from }) : f('rename.titleMany', { n: n(renames.length) }),
      body: (
        <span className="flex flex-col gap-1.5">
          {renames.map((r) => (
            <span key={r.from}>
              {f('rename.line', { from: r.from, to: r.to })}
              {r.classrooms ? ` ${f('rename.used', { count: r.classrooms, n: n(r.classrooms) })}` : ''}
            </span>
          ))}
          <span>{f('rename.body')}</span>
        </span>
      ),
      confirmLabel: f('rename.confirm'),
      cancelLabel: f('cancel'),
    })

  const confirmBackdated = (error: unknown) => {
    const meta = endingMeta(error)
    const ended = data.bells.filter((b) => meta.bellScheduleIds.includes(b.bellScheduleId)).map((b) => b.bellScheduleName)
    return confirm({
      tier: 2,
      icon: History,
      title: f('backdated.title'),
      body: (
        <span className="flex flex-col gap-1.5">
          <span>{f('backdated.body', { date: meta.effectiveDate })}</span>
          {ended.length > 0 && <span>{f('backdated.ends', { names: ended.join(', '), count: ended.length })}</span>}
        </span>
      ),
      confirmLabel: f('backdated.confirm'),
      cancelLabel: f('cancel'),
    })
  }

  const confirmSupersede = (error: unknown) => {
    const meta = endingMeta(error)
    const ending = data.bells.filter((b) => meta.bellScheduleIds.includes(b.bellScheduleId))
    return confirm({
      tier: 2,
      icon: Users,
      title: f('supersede.title'),
      body: (
        <span className="flex flex-col gap-1.5">
          <span>{f('supersede.body', { date: meta.effectiveDate, count: ending.length || meta.bellScheduleIds.length })}</span>
          {ending.length > 0 && (
            <span className="flex flex-col gap-0.5">
              {ending.map((b) => (
                <span key={b.bellScheduleId}>{b.gradeLevels?.length ? f('supersede.line', { name: b.bellScheduleName, grades: gradeSpan(b.gradeLevels, data.nameOf, text.k) }) : b.bellScheduleName}</span>
              ))}
            </span>
          )}
          <span>{f('supersede.ends', { date: meta.endDate })}</span>
        </span>
      ),
      confirmLabel: f('supersede.confirm'),
      cancelLabel: f('cancel'),
    })
  }

  const toDay = () => void navigate({ to: DAY_ROUTE, search: {} } as never)
  const removal = useDeleteShift({ schoolId, bell, today: data.today, onDone: toDay, onClearDates })
  const startDelete = removal.start
  const onDelete = canDelete && startDelete ? () => void startDelete() : undefined
  const onSuccessor = canCreate && bell && isGraded(draftFromBell(bell)) ? () => void navigate({ to: DAY_ROUTE, search: { shift: NEW_SHIFT, from: bell.bellScheduleId } } as never) : undefined
  const form = useShiftForm({
    schoolId,
    bell,
    initial: template ? successorDraft(template, dayAfter(data.today)) : undefined,
    bells: data.bells,
    today: data.today,
    names: text.names,
    confirmRenames,
    confirmBackdated,
    confirmSupersede,
    onSaved: (result) => {
      toast.success(f(bell ? 'saved' : 'added', { name: result.bell.bellScheduleName }))
      // Read loosely: shared-types on npm doesn't type endedBellScheduleIds yet (backend PR 1713).
      const endedIds = (result.bell as { endedBellScheduleIds?: unknown }).endedBellScheduleIds
      const ended = Array.isArray(endedIds) ? data.bells.filter((b) => endedIds.includes(b.bellScheduleId)).map((b) => b.bellScheduleName) : []
      if (ended.length) toast.info(f('endedOthers', { names: ended.join(', '), count: ended.length }))
      if (result.defaultError !== undefined) toast.error(`${f('notDefault', { name: result.bell.bellScheduleName })} ${schedulingErrorMessage(result.defaultError, text.t)}`)
      toDay()
    },
    onStarted: (made) => {
      toast.success(f('starterDone', { name: made.bellScheduleName }))
      void navigate({ to: DAY_ROUTE, search: { shift: made.bellScheduleId } } as never)
    },
  })

  const moved = [...form.moves.into.map((m) => m.code), ...form.moves.out]
  const movedRows = moved.map((code) => classes.rows.find((r) => r.code === code))
  const movedClassrooms = movedRows.every((r) => r?.classrooms) ? movedRows.reduce((sum, r) => sum + r!.classrooms!.length, 0) : null
  const fallback = defaultBell(data.bells, data.today)
  const steps: StepsProps = {
    form,
    schoolId,
    isNew: !bell,
    grades,
    movedClassrooms,
    nameOf: data.nameOf,
    defaultName: fallback && fallback.bellScheduleId !== bell?.bellScheduleId ? fallback.bellScheduleName : null,
    text,
  }

  if (phone) {
    return (
      <>
        <PhoneShift steps={steps} bell={bell} back={back} onCancel={toDay} sheet={sheet} onDelete={onDelete} onSuccessor={onSuccessor} templateName={template?.bellScheduleName} deleting={removal.busy} />
        {removal.sheet}
      </>
    )
  }

  const title = bell ? f('editTitle', { name: bell.bellScheduleName }) : template ? f('successor.title', { name: template.bellScheduleName }) : f('newTitle')
  const startsOn = bell?.effectiveDate && bell.effectiveDate.slice(0, 10) > data.today ? bell.effectiveDate.slice(0, 10) : null
  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6">
      <button
        type="button"
        onClick={toDay}
        className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]', focusRing)}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {f('back')}
      </button>
      <h1 className="mt-2 flex flex-wrap items-center gap-3 text-3xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">
        {title}
        {data.cards.length > 0 && <StatusBadge tone="neutral">{f('shiftsCount', { count: data.cards.length, n: n(data.cards.length) })}</StatusBadge>}
        {startsOn && <StatusBadge tone="warning">{text.k('startsOn', { date: text.date(startsOn) })}</StatusBadge>}
      </h1>
      <p className="mt-1 max-w-3xl text-sm text-[rgb(var(--text-secondary))]">{f('lede')}</p>
      <form
        noValidate
        className="mt-6"
        aria-label={title}
        onSubmit={(e) => {
          e.preventDefault()
          void form.submit()
        }}
      >
        <GuidedFormLayout rail={<Rail steps={steps} bell={bell} onCancel={toDay} onDelete={onDelete} onSuccessor={onSuccessor} deleting={removal.busy} students={classes.rows} />}>
          <ShiftSaveError form={form} text={text} />
          <ShiftSteps {...steps} />
        </GuidedFormLayout>
      </form>
      {sheet}
      {removal.sheet}
    </div>
  )
}

function IconRow({ icon, tone, children }: { icon: ReactNode; tone: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5 text-sm text-[rgb(var(--text-primary))]">
      <span aria-hidden="true" className={cn('grid h-7 w-7 flex-none place-items-center rounded-lg', tone)}>
        {icon}
      </span>
      {children}
    </span>
  )
}

/** "6 periods of 40 min, 1 break", or without the length when they differ. */
function periodsLine(form: Form, text: ShiftText): string {
  const { t, n } = text
  const classes = form.draft.blocks.filter((b) => !isBreak(b))
  const breaks = form.draft.blocks.length - classes.length
  const lengths = new Set(classes.map(lengthOf))
  const periods = t('bell.periods', { count: classes.length, n: n(classes.length) })
  const head = lengths.size === 1 ? text.f('periodsOf', { periods, min: n([...lengths][0]!) }) : periods
  return breaks ? `${head}, ${t('bell.breaks', { count: breaks, n: n(breaks) })}` : head
}

/** Every check the rail lists, from the draft's problems and the grades that move. */
function railChecks(form: Form, text: ShiftText): CheckItem[] {
  const { f, time } = text
  const { draft } = form
  const graded = isGraded(draft)
  const errors = (id: string, kinds: string[]): CheckItem[] =>
    form.problems.filter((p) => kinds.includes(p.kind)).map((p, i) => ({ id: `${id}-${i}`, status: 'error' as const, label: text.problem(p) }))
  const checkOr = (id: string, kinds: string[], ok: string): CheckItem[] => {
    const found = errors(id, kinds)
    return found.length ? found : [{ id, status: 'ok', label: ok }]
  }
  const moved = form.moves.into.length + form.moves.out.length
  return [
    ...checkOr('name', ['nameMissing', 'nameLong', 'nameTaken'], f('checks.nameUnique')),
    ...(graded
      ? draft.startTime && draft.endTime && draft.startTime < draft.endTime
        ? checkOr('hours', ['outsideHours'], f('checks.fits', { from: time(draft.startTime), to: time(draft.endTime) }))
        : errors('hours', ['hoursMissing', 'hoursBackwards'])
      : []),
    ...checkOr('periods', ['noPeriods', 'blocksOverlap', 'setOverlap', 'periodNameMissing', 'periodNameLong', 'periodNameTwice', 'periodTwice'], f('checks.noOverlap')),
    ...errors('default', ['defaultHasGrades']),
    ...(moved
      ? [{ id: 'moves', status: 'warn' as const, label: f('checks.moves', { count: moved, n: text.n(moved) }) }]
      : graded
        ? [{ id: 'grades', status: 'ok' as const, label: f('checks.oneShift') }]
        : []),
  ]
}

function Rail({
  steps,
  bell,
  onCancel,
  onDelete,
  onSuccessor,
  deleting,
  students,
}: {
  steps: StepsProps
  bell: BellScheduleResponseDto | null
  onCancel: () => void
  onDelete?: () => void
  onSuccessor?: () => void
  deleting: boolean
  students: { code: string; students: number | null }[]
}) {
  const { form, text, nameOf } = steps
  const { f, n, t, time, k } = text
  const { draft } = form
  const graded = isGraded(draft)
  const fit = checkFit(draft.blocks)
  const hours = graded && draft.startTime && draft.endTime ? { from: draft.startTime, to: draft.endTime } : draft.blocks.length ? { from: fit.start, to: fit.end } : null
  const chosen = students.filter((r) => draft.gradeLevels.includes(r.code))
  const pupils = chosen.length === draft.gradeLevels.length && chosen.every((r) => r.students !== null) ? chosen.reduce((s, r) => s + r.students!, 0) : null
  const statusLabels = { ok: f('rail.status.ok'), warn: f('rail.status.warn'), error: f('rail.status.error'), pending: f('rail.status.pending') }
  const classes = draft.blocks.filter((b) => !isBreak(b)).length
  const span = graded ? gradeSpan(draft.gradeLevels, nameOf, k) : ''

  const before = draftFromBell(bell)
  const beforeClasses = before.blocks.filter((b) => !isBreak(b)).length
  const shape = (blocks: typeof draft.blocks) => JSON.stringify(blocks.map((b) => [b.name.trim(), b.startTime, b.endTime, b.periodType, b.classPeriodId]))
  const yesNo = (on: boolean) => f(on ? 'rail.yes' : 'rail.no')
  const gradeList = (codes: string[]) => codes.map(nameOf).join(', ') || f('rail.wholeSchool')
  const candidates: [boolean, ChangeRow][] = [
    [before.name !== draft.name.trim(), { field: 'name', label: f('name'), before: before.name, after: draft.name.trim() }],
    [graded && before.startTime !== draft.startTime, { field: 'starts', label: f('starts'), before: time(before.startTime) || '—', after: time(draft.startTime) || '—' }],
    [graded && before.endTime !== draft.endTime, { field: 'ends', label: f('ends'), before: time(before.endTime) || '—', after: time(draft.endTime) || '—' }],
    [before.gradeLevels.join(',') !== draft.gradeLevels.join(','), { field: 'grades', label: f('gradesStep'), before: gradeList(before.gradeLevels), after: gradeList(draft.gradeLevels) }],
    [
      shape(before.blocks) !== shape(draft.blocks),
      { field: 'periods', label: f('periodsStep'), before: t('bell.periods', { count: beforeClasses, n: n(beforeClasses) }), after: t('bell.periods', { count: classes, n: n(classes) }) },
    ],
    [before.days.join(',') !== draft.days.join(','), { field: 'days', label: f('daysStep'), before: text.days(before.days), after: text.days(draft.days) }],
    [!graded && before.makeDefault !== draft.makeDefault, { field: 'default', label: f('rail.default'), before: yesNo(before.makeDefault), after: yesNo(draft.makeDefault) }],
  ]
  const changes = bell ? candidates.filter(([changed]) => changed).map(([, row]) => row) : []

  const checkItems = railChecks(form, text)
  const checksLabel = checkItems.some((c) => c.status === 'error') ? f('rail.notReady') : bell ? f('rail.stillValid') : f('rail.ready')

  return (
    <SummaryRail
      label={f('rail.label')}
      hero={
        <span
          aria-hidden="true"
          className="grid h-15 w-15 flex-none place-items-center rounded-2xl bg-[linear-gradient(135deg,rgb(var(--crayon-gold)),rgb(var(--crayon-orange)))] text-[rgb(var(--text-inverted))] shadow-[0_6px_16px_rgb(var(--crayon-orange)/0.35)]"
        >
          <Sunrise className="h-8 w-8" strokeWidth={2} />
        </span>
      }
      eyebrow={graded ? f('rail.shift') : f('rail.schoolWide')}
      title={draft.name.trim() || f('newTitle')}
      preview={
        <>
          <span className="flex flex-wrap gap-1.5">
            <StatusBadge tone="neutral">{graded ? f('rail.shift') : f('rail.wholeSchool')}</StatusBadge>
            {graded && <StatusBadge tone="neutral">{f('rail.grades', { count: draft.gradeLevels.length, n: n(draft.gradeLevels.length) })}</StatusBadge>}
          </span>
          {hours && (
            <IconRow icon={<Clock className="h-4 w-4" />} tone="bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]">
              {f('rail.hours', { from: time(hours.from), to: time(hours.to) })}
            </IconRow>
          )}
          <IconRow icon={<CalendarDays className="h-4 w-4" />} tone="bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]">
            {text.days(draft.days)}
          </IconRow>
          {draft.blocks.length > 0 && (
            <IconRow icon={<Bell className="h-4 w-4" />} tone="bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]">
              {periodsLine(form, text)}
            </IconRow>
          )}
          {graded && (
            <IconRow icon={<Users className="h-4 w-4" />} tone="bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]">
              {pupils === null ? span : f('rail.students', { grades: span, students: t('classes.studentsCount', { count: pupils, n: n(pupils) }) })}
            </IconRow>
          )}
        </>
      }
      checksTitle={checksLabel}
      checks={<CheckList label={checksLabel} items={checkItems} statusLabels={statusLabels} />}
      {...(bell && { changesTitle: f('rail.changes'), changes: <ChangeDiff rows={changes} emptyLabel={f('rail.noChanges')} wasLabel={f('rail.was')} nowLabel={f('rail.now')} /> })}
      recordTitle={f('rail.record')}
      record={
        <SummaryRecord
          rows={[
            { term: 'BellSchedule', value: draft.name.trim() || '—' },
            { term: 'ClassPeriod', value: n(classes) },
            { term: 'GradeLevel', value: draft.gradeLevels.join(', ') || '—' },
            { term: 'AlternateDayName', value: bell?.alternateDayName || '—' },
          ]}
        />
      }
      actions={
        <>
          <Button type="submit" className="min-h-11" isLoading={form.saving}>
            <Check className="h-4.5 w-4.5" strokeWidth={2.6} aria-hidden="true" />
            {bell ? f('save') : f('add')}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={onCancel} disabled={form.saving}>
            {f('cancel')}
          </Button>
          {onSuccessor && (
            <Button type="button" variant="ghost" className="min-h-11" onClick={onSuccessor} disabled={form.saving}>
              <Snowflake className="h-4 w-4" aria-hidden="true" />
              {f('successor.action')}
            </Button>
          )}
          {onDelete && (
            <Button type="button" variant="ghost" className="min-h-11 text-[rgb(var(--state-danger-fg))]" onClick={onDelete} isLoading={deleting} disabled={form.saving}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {f('delete.action')}
            </Button>
          )}
        </>
      }
      actionsTone="tint"
      footnote={
        <span className="inline-flex items-center gap-1.5">
          <ArrowRight className="h-3.5 w-3.5 text-[rgb(var(--tint-ink))]" aria-hidden="true" />
          {f('footnote')}
        </span>
      }
    />
  )
}
