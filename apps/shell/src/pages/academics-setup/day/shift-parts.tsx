/**
 * The shift form's steps (name and hours, grades, periods, days), its error
 * line and its words, shared by the desk form and the phone screen.
 */
import { useId } from 'react'
import { Link } from '@tanstack/react-router'
import { BellRing, CalendarDays, Info, Plus, Star, Tag, Users } from 'lucide-react'
import { weekdayName } from '@edforge/date-utils'
import { BellRibbon, Button, FormStep, IconChip, InlineAlert, Switch, StatusBadge, cn, focusRing, isBreak } from '@edforge/ui'
import { Input, Select, type InputProps } from '@edforge/ui/forms'
import type { PeriodType } from '@edforge/types/scheduling'
import { schedulingErrorKey } from '@/lib/scheduling/errors'
import { GradeChips, type GradeChip } from '@/components/scheduling/GradeChips'
import { ClassPeriodPicker } from '@/components/scheduling/ClassPeriodPicker'
import { BREAK_KINDS, CLASS_TYPES, NAME_MAX, WEEKDAYS, freshSetName, isGraded, replacedBy, ribbonPresets, type Problem } from './shift-draft'
import type { ShiftForm } from './useShiftForm'
import { useSettings } from '@/lib/shell-context'
import { DateField } from '../year/fields'
import { DAY_ROUTE, shiftSearch, useDayText } from './parts'

export function useShiftText() {
  const text = useDayText()
  const { k, language } = text
  const f = (key: string, values?: Record<string, unknown>) => k(`form.${key}`, values)
  const names = { period: (n: number) => f('periodName', { n: text.n(n) }), break: f('breakName') }
  const days = (list: readonly number[]) => {
    if (list.length === 0) return f('everyDay')
    const run = list.length > 2 && list.every((d, i) => i === 0 || d === list[i - 1]! + 1)
    return run ? f('daysRange', { from: weekdayName(list[0]!, language), to: weekdayName(list[list.length - 1]!, language) }) : list.map((d) => weekdayName(d, language, 'short')).join(', ')
  }
  const problem = (p: Problem) =>
    f(
      `problems.${p.kind}`,
      p.kind === 'setOverlap'
        ? { a: p.a, b: p.b, set: p.set || '—', from: text.time(p.from), to: text.time(p.to) }
        : 'name' in p
          ? { name: p.name }
          : 'a' in p
            ? { a: p.a, b: p.b }
            : undefined,
    )
  return { ...text, f, names, days, problem }
}

export type ShiftText = ReturnType<typeof useShiftText>

export interface StepsProps {
  form: ShiftForm
  schoolId: string
  isNew: boolean
  grades: GradeChip[]
  /** Classrooms of the grades that change shift; null when unknown. */
  movedClassrooms: number | null
  nameOf: (code: string) => string
  defaultName: string | null
  text: ShiftText
}

const STEP_LABELS = (f: ShiftText['f']) => ({ done: f('stepDone'), error: f('stepError') })

function TextField({ label, help, wrapClassName, ...input }: { label: string; help?: string; wrapClassName?: string } & InputProps) {
  const id = useId()
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', wrapClassName)}>
      <label htmlFor={id} className="text-sm font-medium text-[rgb(var(--text-primary))]">
        {label}
      </label>
      <Input id={id} aria-describedby={help ? `${id}-help` : undefined} className="min-h-11 text-base" {...input} />
      {help && (
        <span id={`${id}-help`} className="text-xs text-[rgb(var(--text-tertiary))]">
          {help}
        </span>
      )}
    </div>
  )
}

function Problems({ list, text, onNewSet }: { list: Problem[]; text: ShiftText; onNewSet?: () => void }) {
  if (list.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      {list.map((p, i) => (
        <p key={`${p.kind}-${i}`} role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
          {text.problem(p)}
        </p>
      ))}
      {onNewSet && list.some((p) => p.kind === 'setOverlap') && (
        <Button type="button" variant="outline" size="sm" className="min-h-11 self-start" onClick={onNewSet}>
          {text.f('makeNewPeriods')}
        </Button>
      )}
    </div>
  )
}

const NAME_KINDS = new Set(['nameMissing', 'nameLong', 'nameTaken'])
const HOUR_KINDS = new Set(['hoursMissing', 'hoursBackwards', 'outsideHours', 'startsInPast', 'endsBeforeStart'])
const GRADE_KINDS = new Set(['defaultHasGrades'])

export function NameStep({ form, text }: Pick<StepsProps, 'form' | 'text'>) {
  const { f, time } = text
  const { draft, set } = form
  const graded = isGraded(draft)
  const self = form.ctx.self
  const replaced = replacedBy(draft, form.ctx)
  const calendar = useSettings().calendarSystem === 'gregorian' ? 'gregorian' : 'bikram_sambat'
  const shown = form.shownProblems
  const nameProblems = shown.filter((p) => NAME_KINDS.has(p.kind))
  const hourProblems = shown.filter((p) => HOUR_KINDS.has(p.kind))
  const was = (now: string, before?: string) => (self && before && now !== before ? f('was', { time: time(before) }) : undefined)
  return (
    <FormStep
      number={1}
      icon={Tag}
      iconHue="blue"
      title={graded ? f('nameStep') : f('nameStepNoHours')}
      description={f('nameHelp')}
      state={nameProblems.length || hourProblems.length ? 'error' : 'idle'}
      stateLabels={STEP_LABELS(f)}
    >
      <div className={cn('grid gap-3', graded && 'grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr]')}>
        <TextField wrapClassName={graded ? 'col-span-2 md:col-span-1' : undefined} label={f('name')} help={f('nameUsed')} value={draft.name} maxLength={NAME_MAX} invalid={nameProblems.length > 0} onChange={(e) => set({ name: e.target.value })} />
        {graded && (
          <>
            <TextField label={f('starts')} help={was(draft.startTime, self?.startTime)} type="time" value={draft.startTime} invalid={hourProblems.length > 0} onChange={(e) => form.setStart(e.target.value)} />
            <TextField label={f('ends')} help={was(draft.endTime, self?.endTime)} type="time" value={draft.endTime} invalid={hourProblems.length > 0} onChange={(e) => set({ endTime: e.target.value })} />
          </>
        )}
      </div>
      {!self && (
        <div className="flex max-w-72 flex-col gap-1">
          <DateField
            label={f('startsOn')}
            value={draft.startsOn || form.ctx.today}
            onChange={(startsOn) => set({ startsOn })}
            calendar={calendar}
            language={text.language}
            today={form.ctx.today}
            invalid={shown.some((p) => p.kind === 'startsInPast')}
          />
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{f('startsOnHelp')}</span>
        </div>
      )}
      {self && (
        <div className="flex max-w-80 flex-col gap-1">
          <div className="flex items-end gap-2">
            <DateField
              label={f('endsOn')}
              value={draft.endsOn}
              onChange={(endsOn) => set({ endsOn })}
              calendar={calendar}
              language={text.language}
              today={form.ctx.today}
              invalid={shown.some((p) => p.kind === 'endsBeforeStart')}
            />
            {draft.endsOn && (
              <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={() => set({ endsOn: '' })}>
                {f('noEnd')}
              </Button>
            )}
          </div>
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{f('endsOnHelp')}</span>
        </div>
      )}
      {replaced.length > 0 && (
        <InlineAlert variant="info">
          {f('successor.replaces', { names: replaced.map((b) => b.bellScheduleName).join(', '), date: text.date(draft.startsOn) })}
        </InlineAlert>
      )}
      {!graded && (
        <p className="m-0 flex items-start gap-1.5 text-phone-footnote text-[rgb(var(--text-secondary))]">
          <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 flex-none text-[rgb(var(--crayon-blue))]" />
          {f('hoursAfterGrades')}
        </p>
      )}
      <Problems list={[...nameProblems, ...hourProblems]} text={text} />
      {!graded &&
        (self?.isDefault ? (
          <span className="self-start">
            <StatusBadge tone="neutral">{f('isDefault')}</StatusBadge>
          </span>
        ) : (
          <div className="flex min-h-11 items-center gap-3 border-t border-[rgb(var(--border-secondary))] pt-3">
            <IconChip icon={Star} tone="gold" size={28} />
            <span className="min-w-0 flex-1 text-sm font-medium text-[rgb(var(--text-primary))]">
              {f('makeDefault')}
              <span className="block text-xs font-normal text-[rgb(var(--text-secondary))]">{f('makeDefaultHelp')}</span>
            </span>
            <Switch aria-label={f('makeDefault')} checked={draft.makeDefault} onChange={(on) => set({ makeDefault: on })} />
          </div>
        ))}
    </FormStep>
  )
}

export function GradesStep({ form, grades, movedClassrooms, nameOf, defaultName, text }: Omit<StepsProps, 'schoolId' | 'isNew'>) {
  const { f, n } = text
  const { into, out } = form.moves
  const notes = new Map(into.filter((m) => m.from).map((m) => [m.code, f('fromShift', { name: m.from })]))
  const chips = grades.map((g) => (notes.has(g.code) ? { ...g, note: notes.get(g.code) } : g))
  const list = (codes: readonly string[]) => codes.map(nameOf).join(', ')
  const moved = into.length + out.length
  const problems = form.shownProblems.filter((p) => GRADE_KINDS.has(p.kind))
  return (
    <FormStep
      number={2}
      icon={Users}
      iconHue="teal"
      title={f('gradesStep')}
      description={defaultName ? f('gradesHelp', { name: defaultName }) : f('gradesHelpNoDefault')}
      state={problems.length ? 'error' : 'idle'}
      stateLabels={STEP_LABELS(f)}
    >
      <GradeChips grades={chips} value={form.draft.gradeLevels} onChange={form.setGrades} />
      {moved > 0 && (
        <InlineAlert variant="warning" title={[into.length ? f('moveIn', { count: into.length, grades: list(into.map((m) => m.code)) }) : '', out.length ? f('moveOut', { count: out.length, grades: list(out) }) : ''].filter(Boolean).join(' ')}>
          {movedClassrooms === null ? f('classroomsUnknown') : f('classrooms', { count: movedClassrooms, n: n(movedClassrooms) })}
        </InlineAlert>
      )}
      <Problems list={problems} text={text} />
    </FormStep>
  )
}

function BlockDetails({ form, schoolId, text }: Pick<StepsProps, 'form' | 'schoolId' | 'text'>) {
  const { f } = text
  const block = form.draft.blocks.find((b) => b.id === form.selected)
  if (!block) return null
  const brk = isBreak(block)
  const bound = block.classPeriodId ? form.ctx.periods.find((p) => p.periodId === block.classPeriodId) : undefined
  const ownSet = (form.ctx.self?.bellScheduleName ?? form.draft.name).trim()
  const shared = !!bound && (bound.periodSet?.trim().toLowerCase() ?? '') !== ownSet.toLowerCase() && (bound.periodSet?.trim().toLowerCase() ?? '') !== form.draft.name.trim().toLowerCase()
  const kinds = (brk ? BREAK_KINDS : CLASS_TYPES).map((value) => ({ value, label: f(`types.${value}`) }))
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.35)] px-3.5 py-3">
      <div className="grid gap-3 md:grid-cols-2">
        <TextField
          label={brk ? f('block.breakName') : f('block.name')}
          help={shared ? (bound?.periodSet ? f('block.shared', { set: bound.periodSet }) : f('block.sharedNoSet')) : undefined}
          value={block.name}
          maxLength={NAME_MAX}
          disabled={shared}
          onChange={(e) => form.updateBlock(block.id, { name: e.target.value })}
        />
        <Select
          label={f('block.kind')}
          options={kinds}
          value={block.periodType}
          onChange={(value) => value && form.updateBlock(block.id, { periodType: value as PeriodType })}
          disabled={shared}
          buttonClassName="min-h-11"
        />
      </div>
      {!brk && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{f('block.period')}</span>
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{bound ? f('block.boundTo', { name: bound.classPeriodName }) : f('block.newPeriod')}</span>
          <ClassPeriodPicker
            schoolId={schoolId}
            periodSet={ownSet || null}
            value={block.classPeriodId}
            label={f('block.period')}
            onChange={(classPeriodId) => {
              const picked = form.ctx.periods.find((p) => p.periodId === classPeriodId)
              form.updateBlock(block.id, { classPeriodId, ...(picked && { name: picked.classPeriodName, periodType: picked.periodType }) })
            }}
            onCreate={() => form.updateBlock(block.id, { classPeriodId: null })}
          />
        </div>
      )}
    </div>
  )
}

const PERIOD_KINDS = new Set(['noPeriods', 'blocksOverlap', 'periodNameMissing', 'periodNameLong', 'periodNameTwice', 'periodTwice', 'setOverlap'])

export function PeriodsStep({ form, schoolId, isNew, text }: Pick<StepsProps, 'form' | 'schoolId' | 'isNew' | 'text'>) {
  const { f, n, names } = text
  const { draft } = form
  const graded = isGraded(draft)
  const start = draft.startTime || draft.blocks[0]?.startTime || ''
  const presets = ribbonPresets(start, names, (count, min, withBreak) => f(withBreak ? 'presetBreak' : 'preset', { count: n(count), min: n(min) }))
  const problems = form.shownProblems.filter((p) => PERIOD_KINDS.has(p.kind))
  return (
    <FormStep number={3} icon={BellRing} iconHue="orange" title={f('periodsStep')} description={f('periodsHelp')} state={problems.length ? 'error' : 'idle'} stateLabels={STEP_LABELS(f)}>
      <BellRibbon
        mode="edit"
        blocks={draft.blocks}
        presets={presets}
        selectedId={form.selected}
        onSelect={form.setSelected}
        onChange={form.setBlocks}
        onAdd={(kind) => form.add(kind)}
        onInsertAfter={(id, kind) => form.add(kind, id)}
        onRemove={form.remove}
        dayStart={graded && draft.startTime ? draft.startTime : undefined}
        dayEnd={graded && draft.endTime ? draft.endTime : undefined}
        label={draft.name.trim() || f('newTitle')}
      />
      {draft.blocks.length === 0 && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{f('noBlocks')}</p>}
      <BlockDetails form={form} schoolId={schoolId} text={text} />
      <Problems list={problems} text={text} onNewSet={() => form.set({ periodSet: freshSetName(form.draft, form.ctx) })} />
      {form.periods.isError && (
        <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
          {f('periodsFailed')}
        </p>
      )}
      {isNew && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[rgb(var(--border-secondary))] pt-3">
          <span className="me-1 text-sm text-[rgb(var(--text-secondary))]">{f('starter')}</span>
          {(['academic', 'exam_day'] as const).map((type) => (
            <Button key={type} type="button" variant="outline" size="sm" className="min-h-11" disabled={form.starting} onClick={() => form.startFromPreset(type)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {f(`starters.${type}`)}
            </Button>
          ))}
          <span className="w-full text-xs text-[rgb(var(--text-tertiary))]">{f('starterHelp')}</span>
        </div>
      )}
    </FormStep>
  )
}

export function DaysStep({ form, text }: Pick<StepsProps, 'form' | 'text'>) {
  const { f, language } = text
  const chips = WEEKDAYS.map((_, d) => ({ code: String(d), label: weekdayName(d, language, 'short') }))
  return (
    <FormStep number={4} icon={CalendarDays} iconHue="violet" title={f('daysStep')} description={f('daysHelp')} stateLabels={STEP_LABELS(f)}>
      <GradeChips
        grades={chips}
        label={f('daysLabel')}
        value={form.draft.days.map(String)}
        onChange={(codes) => form.set({ days: codes.map(Number).sort((a, b) => a - b) })}
      />
      {form.draft.days.length === 0 && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{f('daysNone')}</p>}
    </FormStep>
  )
}

export function ShiftSteps(props: StepsProps) {
  return (
    <>
      <NameStep {...props} />
      <GradesStep {...props} />
      <PeriodsStep {...props} />
      <DaysStep {...props} />
    </>
  )
}

/** A refused save, in plain words; a grade another shift has links to that shift; periods already saved are named. */
export function ShiftSaveError({ form, text }: { form: ShiftForm; text: ShiftText }) {
  const { t, f } = text
  if (!form.failure) return null
  const e = schedulingErrorKey(form.failure.error)
  return (
    <InlineAlert variant="danger">
      <span className="flex flex-col gap-1">
        <span>
          {e.message ?? t(e.key, e.values)}
          {e.link && (
            <>
              {' '}
              <Link to={DAY_ROUTE} search={shiftSearch(e.link.bellScheduleId) as never} className={cn('font-semibold text-[rgb(var(--tint-ink))] underline', focusRing)}>
                {f('openBell')}
              </Link>
            </>
          )}
        </span>
        {form.failure.savedPeriods.length > 0 && <span>{f('periodsSaved', { names: form.failure.savedPeriods.join(', ') })}</span>}
      </span>
    </InlineAlert>
  )
}
