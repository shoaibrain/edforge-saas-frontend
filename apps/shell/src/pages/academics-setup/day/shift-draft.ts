/**
 * The shift form's draft and rules (SET-B6), pure so they are tested from
 * fixtures. Each class block is bound to a ClassPeriod by id; breaks are
 * bound to none. The checks mirror the server's (name, hours, grades, and
 * overlaps only within one period set), and a save is planned as writes in
 * order: the shift's own periods (in `periodSet` = the shift's name), the
 * grades taken off other shifts, then the bell.
 */
import { checkFit, isBreak, lengthOf, toMinutes, toTime, type BellBlock, type BellPreset } from '@edforge/ui'
import type {
  BellScheduleResponseDto,
  ClassPeriodDto,
  ClassPeriodResponseDto,
  CreateBellScheduleDto,
  CreateClassPeriodDto,
  PeriodType,
  UpdateBellScheduleDto,
  UpdateClassPeriodDto,
} from '@edforge/types/scheduling'

export const NAME_MAX = 60
export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const
export const CLASS_TYPES: readonly PeriodType[] = ['instructional', 'homeroom', 'assembly', 'advisory', 'study_hall', 'extracurricular']
export const BREAK_KINDS: readonly PeriodType[] = ['lunch', 'recess', 'passing']
const FALLBACK_START = '10:00'
const PERIOD_MIN = 40
const BREAK_MIN = 30

export interface ShiftBlock extends BellBlock {
  periodType: PeriodType
  /** The ClassPeriod this block times; null for a break or a period still to be made. */
  classPeriodId: string | null
}

export interface ShiftDraft {
  name: string
  gradeLevels: string[]
  /** The shift's own hours (HH:MM), sent only when it lists grades. */
  startTime: string
  endTime: string
  blocks: ShiftBlock[]
  /** 0 = Sunday; none means every school day. */
  days: number[]
  makeDefault: boolean
  /** A new shift's first day (YYYY-MM-DD); empty = today. */
  startsOn: string
  /** The shift's last day (YYYY-MM-DD); empty = no end. */
  endsOn: string
  /** Period set the shift's new periods go in when the admin chose not to share its name's set. */
  periodSet?: string
}

export interface ShiftPreset extends BellPreset {
  blocks: ShiftBlock[]
}

export interface BlockNames {
  period: (n: number) => string
  break: string
}

const setKey = (value?: string | null) => value?.trim().toLowerCase() ?? ''
const setOf = (draft: ShiftDraft) => draft.periodSet?.trim() || draft.name.trim()

/** A set name no period uses yet, for the shift's own new periods. */
export function freshSetName(draft: ShiftDraft, ctx: ShiftContext): string {
  const used = new Set(ctx.periods.map((p) => setKey(p.periodSet)))
  const base = `${draft.name.trim()} periods`
  let name = base
  for (let n = 2; used.has(setKey(name)); n++) name = `${base} ${n}`
  return name
}
const byStart = <T extends { startTime: string }>(blocks: readonly T[]) => [...blocks].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))
let seq = 0
const freshId = (prefix: string) => `${prefix}${++seq}`

export const isGraded = (draft: Pick<ShiftDraft, 'gradeLevels'>) => draft.gradeLevels.length > 0

export function draftFromBell(bell: BellScheduleResponseDto | null): ShiftDraft {
  if (!bell) return { name: '', gradeLevels: [], startTime: '', endTime: '', blocks: [], days: [], makeDefault: false, startsOn: '', endsOn: '' }
  const periods = byStart(bell.classPeriods ?? [])
  const days = new Set<number>()
  for (const p of periods) for (const d of p.dayOfWeek ?? []) if (WEEKDAYS.includes(d)) days.add(WEEKDAYS.indexOf(d))
  return {
    name: bell.bellScheduleName,
    gradeLevels: [...(bell.gradeLevels ?? [])],
    startTime: bell.startTime ?? '',
    endTime: bell.endTime ?? '',
    blocks: periods.map((p, i) => {
      const periodType = (p.periodType ?? 'instructional') as PeriodType
      return {
        id: `p${i}`,
        name: p.classPeriodName,
        startTime: p.startTime,
        endTime: p.endTime,
        periodType,
        isAcademic: p.isAcademic,
        classPeriodId: BREAK_KINDS.includes(periodType) ? null : (p.classPeriodId ?? null),
      }
    }),
    days: [...days].sort((a, b) => a - b),
    makeDefault: !!bell.isDefault,
    startsOn: '',
    endsOn: bell.endDate?.slice(0, 10) ?? '',
  }
}

/**
 * New timings for a shift from a later date (winter hours): a copy of `bell`
 * under no name, starting `startsOn`, with its own new periods. Saved open
 * ended, the server ends `bell` the day before in the same write.
 */
export function successorDraft(bell: BellScheduleResponseDto, startsOn: string): ShiftDraft {
  const from = draftFromBell(bell)
  return { ...from, name: '', makeDefault: false, startsOn, endsOn: '', blocks: from.blocks.map((b) => ({ ...b, classPeriodId: null })) }
}

const startOf = (draft: ShiftDraft, ctx: ShiftContext) => (!ctx.self && draft.startsOn) || ctx.self?.effectiveDate?.slice(0, 10) || ctx.today

/**
 * Earlier bells the new one takes grades from on a later date. The server
 * ends such a bell the day before, once the bells starting that day time
 * all of its grades (a split into two shifts takes two saves), so none is
 * released here: today's timings stay as they are.
 */
export function replacedBy(draft: ShiftDraft, ctx: ShiftContext): BellScheduleResponseDto[] {
  if (ctx.self || !isGraded(draft)) return []
  const from = startOf(draft, ctx)
  if (from <= ctx.today) return []
  const mine = new Set(draft.gradeLevels)
  return ctx.bells.filter((b) => {
    const grades = b.gradeLevels ?? []
    return live(b) && (b.dayType ?? 'regular') === 'regular' && grades.some((g) => mine.has(g)) && (b.effectiveDate?.slice(0, 10) ?? '') < from && (!b.endDate || b.endDate.slice(0, 10) >= from)
  })
}

/**
 * The ribbon hands back plain blocks. A drag or a stepper keeps every id, so
 * each block keeps its binding; a preset brings new blocks, which take the
 * old blocks' periods in order (classes from classes, breaks from breaks) so
 * the shift's ClassPeriods are updated, not made again.
 */
export function rebind(prev: readonly ShiftBlock[], next: readonly BellBlock[]): ShiftBlock[] {
  const byId = new Map(prev.map((b) => [b.id, b]))
  if (next.every((b) => byId.has(b.id))) return next.map((b) => ({ ...byId.get(b.id)!, startTime: b.startTime, endTime: b.endTime }))
  const classes = byStart(prev.filter((b) => !isBreak(b)))
  const breaks = byStart(prev.filter(isBreak))
  let c = 0
  let r = 0
  return next.map((b) => {
    const was = isBreak(b) ? breaks[r++] : classes[c++]
    return was
      ? { ...was, id: b.id, startTime: b.startTime, endTime: b.endTime }
      : { ...b, periodType: b.periodType as PeriodType, classPeriodId: null }
  })
}

function layout(id: string, start: string, count: number, minutes: number, breakAfter: number | null, names: BlockNames): ShiftBlock[] {
  const blocks: ShiftBlock[] = []
  let at = toMinutes(start)
  for (let i = 0; i < count; i++) {
    if (i === breakAfter) {
      blocks.push({ id: freshId(`${id}-`), name: names.break, startTime: toTime(at), endTime: toTime(at + BREAK_MIN), periodType: 'recess', isAcademic: false, classPeriodId: null })
      at += BREAK_MIN
    }
    blocks.push({ id: freshId(`${id}-`), name: names.period(i + 1), startTime: toTime(at), endTime: toTime(at + minutes), periodType: 'instructional', isAcademic: true, classPeriodId: null })
    at += minutes
  }
  return blocks
}

/** Starting layouts from the shift's start: the board's three. */
export function ribbonPresets(start: string, names: BlockNames, label: (count: number, minutes: number, withBreak: boolean) => string): ShiftPreset[] {
  const from = start || FALLBACK_START
  return (
    [
      ['six', 6, 40, 3],
      ['seven', 7, 35, null],
      ['five', 5, 45, 3],
    ] as const
  ).map(([id, count, minutes, breakAfter]) => ({ id, label: label(count, minutes, breakAfter !== null), blocks: layout(id, from, count, minutes, breakAfter, names) }))
}

const trailingNumber = (name: string) => Number(/(\d+)\s*$/.exec(name)?.[1] ?? 0)

/** Moves every block by `minutes`, keeping each one's length. */
export function shiftBlocks(blocks: readonly ShiftBlock[], minutes: number): ShiftBlock[] {
  if (minutes === 0) return [...blocks]
  return blocks.map((b) => ({ ...b, startTime: toTime(toMinutes(b.startTime) + minutes), endTime: toTime(toMinutes(b.endTime) + minutes) }))
}

/** Removes a block and pulls the blocks after it earlier by its length, so the day closes up. */
export function removeBlock(blocks: readonly ShiftBlock[], id: string): ShiftBlock[] {
  const gone = blocks.find((b) => b.id === id)
  if (!gone) return [...blocks]
  const length = lengthOf(gone)
  return blocks
    .filter((b) => b.id !== id)
    .map((b) => (toMinutes(b.startTime) >= toMinutes(gone.endTime) ? { ...b, startTime: toTime(toMinutes(b.startTime) - length), endTime: toTime(toMinutes(b.endTime) - length) } : b))
}

/**
 * A period or a break: after `afterId` when given (the blocks after it move
 * later by its length, so an assembly or tiffin fits mid-day), else after the
 * last block. A period takes the shift's usual length and the next free "Period N".
 */
export function addBlock(blocks: readonly ShiftBlock[], kind: 'period' | 'break', names: BlockNames, start: string, afterId?: string): { blocks: ShiftBlock[]; id: string } {
  const sorted = byStart(blocks)
  const after = afterId ? sorted.find((b) => b.id === afterId) : undefined
  const lastEnd = sorted.length ? toMinutes(sorted.reduce((e, b) => (toMinutes(b.endTime) > toMinutes(e) ? b.endTime : e), sorted[0]!.endTime)) : toMinutes(start || FALLBACK_START)
  const at = after ? toMinutes(after.endTime) : lastEnd
  const id = freshId('n')
  let block: ShiftBlock
  if (kind === 'break') {
    block = { id, name: names.break, startTime: toTime(at), endTime: toTime(at + BREAK_MIN), periodType: 'recess', isAcademic: false, classPeriodId: null }
  } else {
    const classes = sorted.filter((b) => !isBreak(b))
    const lengths = classes.map(lengthOf)
    const usual = lengths.length ? lengths.sort((a, b) => lengths.filter((x) => x === b).length - lengths.filter((x) => x === a).length)[0]! : PERIOD_MIN
    const taken = new Set(sorted.map((b) => setKey(b.name)))
    let n = Math.max(0, ...classes.map((b) => trailingNumber(b.name))) + 1
    while (taken.has(setKey(names.period(n)))) n += 1
    block = { id, name: names.period(n), startTime: toTime(at), endTime: toTime(at + usual), periodType: 'instructional', isAcademic: true, classPeriodId: null }
  }
  if (!after) return { id, blocks: [...sorted, block] }
  const length = lengthOf(block)
  const moved = sorted.map((b) => (toMinutes(b.startTime) >= at ? { ...b, startTime: toTime(toMinutes(b.startTime) + length), endTime: toTime(toMinutes(b.endTime) + length) } : b))
  return { id, blocks: byStart([...moved, block]) }
}

export interface ShiftContext {
  /** The bell being edited; null for a new shift. */
  self: BellScheduleResponseDto | null
  bells: readonly BellScheduleResponseDto[]
  periods: readonly ClassPeriodResponseDto[]
  /** The school's date today (YYYY-MM-DD). */
  today: string
}

export interface PeriodWrite {
  blockId: string
  name: string
  /** The ClassPeriod updated; absent when one is made. */
  periodId?: string
  /** Its name before, when the write renames it. */
  renamedFrom?: string
  create?: CreateClassPeriodDto
  update?: UpdateClassPeriodDto
  range: { start: number; end: number }
  was?: { start: number; end: number }
}

/** Grades this shift takes off another shift of the same day type. */
export interface Release {
  bellScheduleId: string
  name: string
  before: string[]
  after: string[]
}

export interface ShiftSavePlan {
  periods: PeriodWrite[]
  releases: Release[]
  /** The bell's create or PATCH body, given the ids of the periods just made (block id → ClassPeriod id). */
  bell: (made: ReadonlyMap<string, string>) => { create: CreateBellScheduleDto } | { id: string; update: UpdateBellScheduleDto }
  /** A saved bell that becomes the default through set-default. */
  setDefault: boolean
}

const live = (b: BellScheduleResponseDto) => b.isActive !== false

/** The ClassPeriod a block is bound to is the shift's own when it sits in the shift's set (its old name or its new one). */
function ownPeriod(block: ShiftBlock, ctx: ShiftContext, set: string): ClassPeriodResponseDto | null {
  const period = block.classPeriodId ? ctx.periods.find((p) => p.periodId === block.classPeriodId) : undefined
  if (!period) return null
  const key = setKey(period.periodSet)
  return key !== '' && (key === setKey(set) || key === setKey(ctx.self?.bellScheduleName)) ? period : null
}

const isAcademicType = (type: PeriodType) => type === 'instructional'

/**
 * The ClassPeriod writes: a class block with no period (or one since
 * deleted) makes one in the shift's set; a block bound to one of the shift's
 * own periods updates it when its name, time, kind, place or set changed. A
 * block bound to another set's period is left as that period is. Updates
 * that end later go first, latest first, so no step overlaps a neighbour
 * still in its old place; new periods go last.
 */
export function planPeriods(draft: ShiftDraft, ctx: ShiftContext): PeriodWrite[] {
  const set = setOf(draft)
  const classes = byStart(draft.blocks).filter((b) => !isBreak(b))
  const writes: PeriodWrite[] = []
  classes.forEach((block, sortOrder) => {
    const name = block.name.trim()
    const range = { start: toMinutes(block.startTime), end: toMinutes(block.endTime) }
    const known = block.classPeriodId ? ctx.periods.find((p) => p.periodId === block.classPeriodId) : undefined
    if (!known) {
      writes.push({
        blockId: block.id,
        name,
        range,
        create: { classPeriodName: name, startTime: block.startTime, endTime: block.endTime, sortOrder, periodType: block.periodType, periodSet: set, isAcademic: isAcademicType(block.periodType) },
      })
      return
    }
    const own = ownPeriod(block, ctx, set)
    if (!own) return
    const update: UpdateClassPeriodDto = {}
    if (own.classPeriodName !== name) update.classPeriodName = name
    if (own.startTime !== block.startTime) update.startTime = block.startTime
    if (own.endTime !== block.endTime) update.endTime = block.endTime
    if (own.periodType !== block.periodType) update.periodType = block.periodType
    if (own.sortOrder !== sortOrder) update.sortOrder = sortOrder
    if (own.periodSet !== set) update.periodSet = set
    if (Object.keys(update).length === 0) return
    writes.push({
      blockId: block.id,
      name,
      periodId: own.periodId,
      ...(update.classPeriodName !== undefined && { renamedFrom: own.classPeriodName }),
      update,
      range,
      was: { start: toMinutes(own.startTime), end: toMinutes(own.endTime) },
    })
  })
  const updates = writes.filter((w) => w.update)
  const later = updates.filter((w) => w.range.end > w.was!.end).sort((a, b) => b.range.start - a.range.start)
  const rest = updates.filter((w) => w.range.end <= w.was!.end).sort((a, b) => a.range.start - b.range.start)
  return [...later, ...rest, ...writes.filter((w) => w.create)]
}

export interface SetOverlap {
  a: string
  b: string
  set: string
  from: string
  to: string
}

/** The server refuses two ClassPeriods of one set that overlap: the shift's writes against the set's other periods. */
export function setOverlaps(draft: ShiftDraft, ctx: ShiftContext, writes: readonly PeriodWrite[]): SetOverlap[] {
  const set = setKey(setOf(draft))
  if (!set) return []
  const bound = new Set(draft.blocks.map((b) => b.classPeriodId).filter(Boolean))
  const others = ctx.periods.filter((p) => setKey(p.periodSet) === set && !bound.has(p.periodId))
  const out: SetOverlap[] = []
  for (const w of writes) {
    for (const p of others) {
      if (w.range.start < toMinutes(p.endTime) && toMinutes(p.startTime) < w.range.end) out.push({ a: w.name, b: p.classPeriodName, set: p.periodSet ?? '', from: p.startTime, to: p.endTime })
    }
  }
  return out
}

const datesMeet = (a: BellScheduleResponseDto, from: string, to?: string) =>
  (!a.endDate || a.endDate.slice(0, 10) >= from) && (!to || !a.effectiveDate || a.effectiveDate.slice(0, 10) <= to)

/** Other live bells of the same day type, on dates that meet this one's, that list a grade the draft takes. */
export function releasesFor(draft: ShiftDraft, ctx: ShiftContext): Release[] {
  if (!isGraded(draft)) return []
  const dayType = ctx.self?.dayType ?? 'regular'
  const from = startOf(draft, ctx)
  const to = ctx.self?.endDate?.slice(0, 10)
  const mine = new Set(draft.gradeLevels)
  const replaced = new Set(replacedBy(draft, ctx).map((b) => b.bellScheduleId))
  return ctx.bells
    .filter((b) => b.bellScheduleId !== ctx.self?.bellScheduleId && !replaced.has(b.bellScheduleId) && live(b) && (b.dayType ?? 'regular') === dayType && datesMeet(b, from, to))
    .filter((b) => (b.gradeLevels ?? []).some((g) => mine.has(g)))
    .map((b) => ({ bellScheduleId: b.bellScheduleId, name: b.bellScheduleName, before: [...(b.gradeLevels ?? [])], after: (b.gradeLevels ?? []).filter((g) => !mine.has(g)) }))
}

export interface GradeMoves {
  /** Grades the draft adds, each with the shift it leaves (null when none is known). */
  into: { code: string; from: string | null }[]
  /** Grades the draft drops. */
  out: string[]
}

/** The school default in effect today: what a grade no shift lists follows. */
export function defaultBell(bells: readonly BellScheduleResponseDto[], today: string): BellScheduleResponseDto | null {
  return bells.find((b) => live(b) && b.isDefault && (!b.effectiveDate || b.effectiveDate.slice(0, 10) <= today) && (!b.endDate || b.endDate.slice(0, 10) >= today)) ?? bells.find((b) => live(b) && b.isDefault) ?? null
}

export function gradeMoves(draft: ShiftDraft, ctx: ShiftContext): GradeMoves {
  const before = new Set(ctx.self?.gradeLevels ?? [])
  const after = new Set(draft.gradeLevels)
  const releases = releasesFor(draft, ctx)
  const fallback = defaultBell(ctx.bells, ctx.today)
  const fromOf = (code: string) =>
    releases.find((r) => r.before.includes(code))?.name ?? (fallback && fallback.bellScheduleId !== ctx.self?.bellScheduleId ? fallback.bellScheduleName : null)
  const carried = new Set(replacedBy(draft, ctx).flatMap((b) => b.gradeLevels ?? []))
  return {
    into: draft.gradeLevels.filter((g) => !before.has(g) && !carried.has(g)).map((code) => ({ code, from: fromOf(code) })),
    out: [...before].filter((g) => !after.has(g)),
  }
}

export type Problem =
  | { kind: 'nameMissing' | 'nameLong' | 'nameTaken' }
  | { kind: 'hoursMissing' | 'hoursBackwards' | 'outsideHours' | 'defaultHasGrades' | 'noPeriods' | 'startsInPast' | 'endsBeforeStart' }
  | { kind: 'blocksOverlap'; a: string; b: string }
  | { kind: 'periodNameMissing' }
  | { kind: 'periodNameLong' | 'periodNameTwice' | 'periodTwice'; name: string }
  | ({ kind: 'setOverlap' } & SetOverlap)

export function problemsOf(draft: ShiftDraft, ctx: ShiftContext, writes: readonly PeriodWrite[] = planPeriods(draft, ctx)): Problem[] {
  const out: Problem[] = []
  const name = draft.name.trim()
  if (!name) out.push({ kind: 'nameMissing' })
  else if (name.length > NAME_MAX) out.push({ kind: 'nameLong' })
  else if (ctx.bells.some((b) => b.bellScheduleId !== ctx.self?.bellScheduleId && live(b) && setKey(b.bellScheduleName) === setKey(name))) out.push({ kind: 'nameTaken' })

  if (isGraded(draft)) {
    if (ctx.self?.isDefault) out.push({ kind: 'defaultHasGrades' })
    if (!draft.startTime || !draft.endTime) out.push({ kind: 'hoursMissing' })
    else if (draft.startTime >= draft.endTime) out.push({ kind: 'hoursBackwards' })
    else if (draft.blocks.some((b) => b.startTime < draft.startTime || b.endTime > draft.endTime)) out.push({ kind: 'outsideHours' })
  }

  if (!ctx.self && draft.startsOn && draft.startsOn < ctx.today) out.push({ kind: 'startsInPast' })
  const firstDay = startOf(draft, ctx)
  if (draft.endsOn && draft.endsOn < firstDay) out.push({ kind: 'endsBeforeStart' })

  const classes = draft.blocks.filter((b) => !isBreak(b))
  if (classes.length === 0) out.push({ kind: 'noPeriods' })
  for (const issue of checkFit(draft.blocks).issues) if (issue.kind === 'overlap') out.push({ kind: 'blocksOverlap', a: issue.a, b: issue.b })
  if (draft.blocks.some((b) => !b.name.trim())) out.push({ kind: 'periodNameMissing' })
  const seenNames = new Set<string>()
  const seenIds = new Set<string>()
  for (const b of classes) {
    const n = b.name.trim()
    if (n.length > NAME_MAX) out.push({ kind: 'periodNameLong', name: n })
    if (n && seenNames.has(setKey(n))) out.push({ kind: 'periodNameTwice', name: n })
    seenNames.add(setKey(n))
    if (b.classPeriodId && seenIds.has(b.classPeriodId)) out.push({ kind: 'periodTwice', name: n })
    if (b.classPeriodId) seenIds.add(b.classPeriodId)
  }
  for (const pair of setOverlaps(draft, ctx, writes)) out.push({ kind: 'setOverlap', ...pair })
  return out
}

function bellPeriods(draft: ShiftDraft, made: ReadonlyMap<string, string>): ClassPeriodDto[] {
  const days = draft.days.map((d) => WEEKDAYS[d]!)
  return byStart(draft.blocks).map((b, i) => {
    const id = isBreak(b) ? undefined : (made.get(b.id) ?? b.classPeriodId ?? undefined)
    return {
      classPeriodName: b.name.trim(),
      ...(id && { classPeriodId: id }),
      periodNumber: i + 1,
      periodType: b.periodType,
      startTime: b.startTime,
      endTime: b.endTime,
      durationMinutes: lengthOf(b),
      isAcademic: isAcademicType(b.periodType),
      ...(days.length > 0 && { dayOfWeek: days }),
    }
  })
}

/**
 * A changed last day: the date, or null to reopen the shift (the server
 * takes null since backend PR 1713). Ending is refused with
 * BELL_LEAVES_GRADES_UNCOVERED when no bell times its grades after it.
 */
function endChange(draft: ShiftDraft, self: BellScheduleResponseDto): { endDate?: string } {
  const before = self.endDate?.slice(0, 10) ?? ''
  if (draft.endsOn === before) return {}
  // shared-types' update schema still types endDate as a string; the server takes null to clear it.
  return { endDate: (draft.endsOn || null) as string }
}

export function planShiftSave(draft: ShiftDraft, ctx: ShiftContext): ShiftSavePlan {
  const graded = isGraded(draft)
  const name = draft.name.trim()
  const hours = graded ? { startTime: draft.startTime, endTime: draft.endTime } : {}
  const self = ctx.self
  return {
    periods: planPeriods(draft, ctx),
    releases: releasesFor(draft, ctx),
    bell: (made) =>
      self
        ? { id: self.bellScheduleId, update: { bellScheduleName: name, classPeriods: bellPeriods(draft, made), gradeLevels: draft.gradeLevels, ...hours, ...endChange(draft, self) } }
        : {
            create: {
              bellScheduleName: name,
              dayType: 'regular',
              effectiveDate: draft.startsOn && draft.startsOn > ctx.today ? draft.startsOn : ctx.today,
              isDefault: !graded && draft.makeDefault,
              isActive: true,
              classPeriods: bellPeriods(draft, made),
              ...(graded && { gradeLevels: draft.gradeLevels }),
              ...hours,
            },
          },
    setDefault: !!self && !graded && draft.makeDefault && !self.isDefault,
  }
}
