import { describe, expect, it, vi } from 'vitest'
import { resizeBlock } from '@edforge/ui'
import {
  addBlock,
  draftFromBell,
  gradeMoves,
  planPeriods,
  planShiftSave,
  problemsOf,
  rebind,
  releasesFor,
  removeBlock,
  replacedBy,
  ribbonPresets,
  shiftBlocks,
  successorDraft,
  setOverlaps,
  freshSetName,
  type ShiftContext,
  type ShiftDraft,
} from '../shift-draft'
import { runShiftSave, type ShiftWriteApi } from '../shift-writes'
import { BELLS, DAY, MORNING, PERIODS } from './shift-fixtures'

const names = { period: (n: number) => `Period ${n}`, break: 'Break' }
const ctx = (self: ShiftContext['self'] = MORNING, periods = PERIODS): ShiftContext => ({ self, bells: BELLS, periods, today: '2026-06-01' })
const kinds = (draft: ShiftDraft, c = ctx()) => problemsOf(draft, c).map((p) => p.kind)

describe('draftFromBell', () => {
  it('binds class blocks by classPeriodId, leaves breaks unbound, and reads the days', () => {
    const draft = draftFromBell(MORNING)
    expect(draft.blocks.map((b) => b.classPeriodId)).toEqual(['cp-m1', 'cp-m2', 'cp-m3', null, 'cp-m4'])
    expect(draft.days).toEqual([0, 1, 2, 3, 4, 5])
    expect(draft).toMatchObject({ name: 'Morning shift', gradeLevels: ['PG', 'NUR'], startTime: '06:00', endTime: '09:10' })
  })
})

describe('rebind', () => {
  it('keeps each binding through a stepper change, and hands the old periods to a preset in order', () => {
    const draft = draftFromBell(MORNING)
    const longer = rebind(draft.blocks, resizeBlock(draft.blocks, 'p2', 5))
    expect(longer.map((b) => [b.classPeriodId, b.endTime])).toEqual([['cp-m1', '06:40'], ['cp-m2', '07:20'], ['cp-m3', '08:05'], [null, '08:35'], ['cp-m4', '09:15']])
    const preset = ribbonPresets('06:00', names, () => '')[1]!
    const bound = rebind(draft.blocks, preset.blocks)
    expect(bound.map((b) => b.classPeriodId)).toEqual(['cp-m1', 'cp-m2', 'cp-m3', 'cp-m4', null, null, null])
    expect(bound[4]!.name).toBe('Period 5')
  })
})

describe('addBlock', () => {
  it('adds the next free period at the usual length after the last block', () => {
    const { blocks } = addBlock(draftFromBell(MORNING).blocks, 'period', names, '06:00')
    expect(blocks.at(-1)).toMatchObject({ name: 'Period 5', startTime: '09:10', endTime: '09:50', classPeriodId: null })
  })

  it('puts a tiffin mid-day after the chosen block and moves the later blocks by its length', () => {
    const before = draftFromBell(MORNING).blocks
    const first = before[0]!
    const { blocks, id } = addBlock(before, 'break', names, '06:00', first.id)
    const added = blocks.find((b) => b.id === id)!
    expect(added).toMatchObject({ startTime: first.endTime, periodType: 'recess' })
    expect(blocks[1]!.id).toBe(id)
    const second = before[1]!
    const moved = blocks.find((b) => b.id === second.id)!
    expect(moved.startTime).toBe(added.endTime)
    expect(blocks).toHaveLength(before.length + 1)
  })
})

describe('removeBlock and shiftBlocks', () => {
  it('closes the gap when a block goes', () => {
    const before = draftFromBell(MORNING).blocks
    const after = removeBlock(before, before[0]!.id)
    expect(after).toHaveLength(before.length - 1)
    expect(after[0]!.startTime).toBe(before[0]!.startTime)
  })

  it('moves the whole day, keeping each length (a later winter start)', () => {
    const before = draftFromBell(MORNING).blocks
    const after = shiftBlocks(before, 30)
    after.forEach((b, i) => {
      expect(b.endTime).not.toBe(before[i]!.endTime)
    })
    expect(after.map((b) => b.name)).toEqual(before.map((b) => b.name))
  })
})

describe('planPeriods', () => {
  it('makes a new shift its own periods in periodSet = its name', () => {
    const draft = { ...draftFromBell(null), name: 'Early shift', blocks: ribbonPresets('07:00', names, () => '')[0]!.blocks }
    const writes = planPeriods(draft, ctx(null))
    expect(writes).toHaveLength(6)
    expect(writes[0]!.create).toEqual({ classPeriodName: 'Period 1', startTime: '07:00', endTime: '07:40', sortOrder: 0, periodType: 'instructional', periodSet: 'Early shift', isAcademic: true })
  })

  it('updates only the own periods that changed, latest first when they move later, and marks a rename', () => {
    const draft = draftFromBell(MORNING)
    draft.blocks = rebind(draft.blocks, resizeBlock(draft.blocks, 'p1', 5))
    draft.blocks[1] = { ...draft.blocks[1]!, name: 'Period 2A' }
    const writes = planPeriods(draft, ctx())
    expect(writes.map((w) => w.periodId)).toEqual(['cp-m4', 'cp-m3', 'cp-m2'])
    expect(writes.find((w) => w.periodId === 'cp-m2')).toMatchObject({ renamedFrom: 'Period 2', update: { classPeriodName: 'Period 2A', endTime: '07:25' } })
  })

  it('moves the own periods to the new set when the shift is renamed, and leaves another set’s period alone', () => {
    const draft = { ...draftFromBell(MORNING), name: 'Early shift' }
    draft.blocks[0] = { ...draft.blocks[0]!, classPeriodId: 'cp-d1', name: 'Period 1' }
    const writes = planPeriods(draft, ctx())
    expect(writes.map((w) => w.periodId)).toEqual(['cp-m2', 'cp-m3', 'cp-m4'])
    expect(writes.every((w) => w.update?.periodSet === 'Early shift')).toBe(true)
  })
})

describe('setOverlaps (only within one period set)', () => {
  it('flags a new period over an unbound period of the same set, never one of another set', () => {
    const draft = draftFromBell(MORNING)
    draft.blocks = draft.blocks.filter((b) => b.classPeriodId !== 'cp-m4')
    draft.blocks = addBlock(draft.blocks, 'period', names, '').blocks
    const writes = planPeriods(draft, ctx())
    expect(setOverlaps(draft, ctx(), writes)).toEqual([{ a: 'Period 4', b: 'Period 4', set: 'Morning shift', from: '08:30', to: '09:10' }])
    const other = { ...draft, name: 'Day shift' }
    expect(setOverlaps({ ...other, blocks: [{ ...draft.blocks[0]!, classPeriodId: null, startTime: '10:30', endTime: '11:30' }] }, ctx(), planPeriods(other, ctx()))).toEqual([])
  })
})

describe('setOverlaps: a nameless shift and a separate period set', () => {
  const colliding = () => {
    const draft = draftFromBell(MORNING)
    draft.blocks = draft.blocks.filter((b) => b.classPeriodId !== 'cp-m4')
    draft.blocks = addBlock(draft.blocks, 'period', names, '').blocks
    return draft
  }

  it('names no set while the shift has no name, so unset legacy periods cannot collide', () => {
    const draft = { ...colliding(), name: '' }
    const legacy = PERIODS.map((p) => ({ ...p, periodSet: null }))
    expect(setOverlaps(draft, ctx(MORNING, legacy as typeof PERIODS), planPeriods(draft, ctx(MORNING, legacy as typeof PERIODS)))).toEqual([])
  })

  it('writes the shift\'s new periods into a fresh set when the admin chose to make new periods', () => {
    const draft = colliding()
    const set = freshSetName(draft, ctx())
    expect(set).toBe('Morning shift periods')
    const chosen = { ...draft, periodSet: set }
    const writes = planPeriods(chosen, ctx())
    expect(writes.find((w) => w.create)?.create?.periodSet).toBe(set)
    expect(setOverlaps(chosen, ctx(), writes)).toEqual([])
  })
})

describe('problemsOf', () => {
  it('checks the name: missing, too long, taken by another bell', () => {
    expect(kinds({ ...draftFromBell(MORNING), name: ' ' })).toContain('nameMissing')
    expect(kinds({ ...draftFromBell(MORNING), name: 'x'.repeat(61) })).toContain('nameLong')
    expect(kinds({ ...draftFromBell(MORNING), name: 'day SHIFT' })).toContain('nameTaken')
    expect(kinds(draftFromBell(MORNING))).toEqual([])
  })

  it('needs hours only with grades, in order and around every period', () => {
    expect(kinds({ ...draftFromBell(MORNING), startTime: '' })).toContain('hoursMissing')
    expect(kinds({ ...draftFromBell(MORNING), startTime: '10:00', endTime: '09:00' })).toContain('hoursBackwards')
    expect(kinds({ ...draftFromBell(MORNING), endTime: '09:00' })).toContain('outsideHours')
    expect(kinds({ ...draftFromBell(MORNING), gradeLevels: [], startTime: '' })).toEqual([])
  })

  it('refuses grades on the school default and two blocks on one period', () => {
    expect(kinds({ ...draftFromBell(DAY), gradeLevels: ['1'] }, ctx(DAY))).toContain('defaultHasGrades')
    const draft = draftFromBell(MORNING)
    draft.blocks[1] = { ...draft.blocks[1]!, classPeriodId: 'cp-m1', name: 'Period 2' }
    expect(kinds(draft)).toContain('periodTwice')
  })
})

describe('grades and the save plan', () => {
  it('takes a grade off the shift that has it and says where each grade comes from', () => {
    const draft = { ...draftFromBell(MORNING), gradeLevels: ['PG', 'NUR', '9', '1'] }
    const plan = planShiftSave(draft, ctx())
    expect(plan.releases).toEqual([{ bellScheduleId: 'bell-late', name: 'Late shift', before: ['9', '2'], after: ['2'] }])
    expect(gradeMoves(draft, ctx()).into).toEqual([
      { code: '9', from: 'Late shift' },
      { code: '1', from: 'Day shift' },
    ])
  })

  it('creates a graded shift with its hours and never as the default; an ungraded bell may be', () => {
    const graded = { ...draftFromBell(null), name: 'Early', gradeLevels: ['1'], startTime: '07:00', endTime: '07:40', makeDefault: true, blocks: ribbonPresets('07:00', names, () => '')[1]!.blocks.slice(0, 1) }
    const body = planShiftSave(graded, ctx(null)).bell(new Map([[graded.blocks[0]!.id, 'cp-new']]))
    expect(body).toMatchObject({ create: { isDefault: false, gradeLevels: ['1'], startTime: '07:00', endTime: '07:40', classPeriods: [{ classPeriodId: 'cp-new', periodNumber: 1 }] } })
    const plain = planShiftSave({ ...graded, gradeLevels: [] }, ctx(null)).bell(new Map())
    expect(plain).toMatchObject({ create: { isDefault: true } })
    expect('create' in plain && 'startTime' in plain.create).toBe(false)
    expect(planShiftSave({ ...draftFromBell(MORNING), gradeLevels: [], makeDefault: true }, ctx()).setDefault).toBe(true)
  })
})

describe('runShiftSave', () => {
  const api = (fail?: 'bell' | 'period') => {
    const calls: string[] = []
    const impl: ShiftWriteApi = {
      createPeriod: vi.fn(async (body) => {
        calls.push(`createPeriod ${body.classPeriodName}`)
        if (fail === 'period' && calls.length > 1) throw new Error('409')
        return { periodId: `new-${body.classPeriodName}` } as never
      }),
      updatePeriod: vi.fn(async (id) => void calls.push(`updatePeriod ${id}`)),
      createBell: vi.fn(async (body) => {
        calls.push('createBell')
        return { bellScheduleId: 'bell-new', ...body } as never
      }),
      updateBell: vi.fn(async (id, body) => {
        calls.push(`updateBell ${id} ${JSON.stringify(body.gradeLevels)}`)
        if (fail === 'bell' && id === 'bell-morning') throw new Error('400')
        return { bellScheduleId: id } as never
      }),
      setDefault: vi.fn(async (id) => void calls.push(`setDefault ${id}`)),
    }
    return { calls, impl }
  }

  it('writes periods, then the grades off other shifts, then the bell', async () => {
    const draft = { ...draftFromBell(MORNING), gradeLevels: ['PG', 'NUR', '9'] }
    draft.blocks = addBlock(draft.blocks, 'period', names, '').blocks
    draft.endTime = '09:50'
    const { calls, impl } = api()
    const result = await runShiftSave(planShiftSave(draft, ctx()), impl)
    expect(result.ok).toBe(true)
    expect(calls).toEqual(['createPeriod Period 5', 'updateBell bell-late ["2"]', 'updateBell bell-morning ["PG","NUR","9"]'])
    expect(vi.mocked(impl.updateBell).mock.calls[1]![1].classPeriods!.at(-1)).toMatchObject({ classPeriodId: 'new-Period 5' })
  })

  const backdated = { response: { status: 409, data: { code: 'BELL_BACKDATED_SWAP', meta: { effectiveDate: '2026-05-20', bellScheduleIds: ['bell-day'] } } } }

  it('asks before a backdated swap and resends the bell confirmed, writing the periods only once', async () => {
    const draft = { ...draftFromBell(MORNING), name: 'Morning (winter)' }
    const { calls, impl } = api()
    vi.mocked(impl.updateBell).mockRejectedValueOnce(backdated)
    impl.confirmBackdated = vi.fn(async () => true)
    const result = await runShiftSave(planShiftSave(draft, ctx()), impl)
    expect(result.ok).toBe(true)
    expect(impl.confirmBackdated).toHaveBeenCalledWith(backdated)
    expect(vi.mocked(impl.updateBell).mock.calls.map((c) => (c[1] as { confirmBackdatedSwap?: boolean }).confirmBackdatedSwap)).toEqual([undefined, true])
    const periodWrites = calls.filter((c) => c.startsWith('createPeriod') || c.startsWith('updatePeriod'))
    expect(new Set(periodWrites).size).toBe(periodWrites.length)
  })

  it('leaves the bell unsaved when the backdated swap is declined', async () => {
    const { impl } = api()
    vi.mocked(impl.updateBell).mockRejectedValueOnce(backdated)
    impl.confirmBackdated = vi.fn(async () => false)
    const result = await runShiftSave(planShiftSave(draftFromBell(MORNING), ctx()), impl)
    expect(result).toMatchObject({ ok: false, error: backdated })
    expect(impl.updateBell).toHaveBeenCalledTimes(1)
  })

  it('asks before a school-wide bell ends shift bells, then before a backdated swap, sending both confirmations', async () => {
    const supersedes = { response: { status: 409, data: { code: 'BELL_SUPERSEDES', meta: { effectiveDate: '2026-05-20', endDate: '2026-05-19', bellScheduleIds: ['bell-day'] } } } }
    const { impl } = api()
    vi.mocked(impl.updateBell).mockRejectedValueOnce(supersedes).mockRejectedValueOnce(backdated)
    impl.confirmSupersede = vi.fn(async () => true)
    impl.confirmBackdated = vi.fn(async () => true)
    const result = await runShiftSave(planShiftSave(draftFromBell(MORNING), ctx()), impl)
    expect(result.ok).toBe(true)
    expect(impl.confirmSupersede).toHaveBeenCalledWith(supersedes)
    expect(vi.mocked(impl.updateBell).mock.calls.map((c) => {
      const body = c[1] as { confirmSupersede?: boolean; confirmBackdatedSwap?: boolean }
      return [body.confirmSupersede, body.confirmBackdatedSwap]
    })).toEqual([[undefined, undefined], [true, undefined], [true, true]])
  })

  it('leaves the bell unsaved when replacing the shift bells is declined', async () => {
    const supersedes = { response: { status: 409, data: { code: 'BELL_SUPERSEDES', meta: {} } } }
    const { impl } = api()
    vi.mocked(impl.updateBell).mockRejectedValueOnce(supersedes)
    impl.confirmSupersede = vi.fn(async () => false)
    const result = await runShiftSave(planShiftSave(draftFromBell(MORNING), ctx()), impl)
    expect(result).toMatchObject({ ok: false, error: supersedes })
    expect(impl.updateBell).toHaveBeenCalledTimes(1)
  })

  it('puts the grades back and names the saved periods when the bell is refused', async () => {
    const draft = { ...draftFromBell(MORNING), gradeLevels: ['PG', 'NUR', '9'] }
    draft.blocks = addBlock(draft.blocks, 'period', names, '').blocks
    draft.endTime = '09:50'
    const { calls, impl } = api('bell')
    const result = await runShiftSave(planShiftSave(draft, ctx()), impl)
    expect(result).toMatchObject({ ok: false, savedPeriods: ['Period 5'] })
    expect(calls.at(-1)).toBe('updateBell bell-late ["9","2"]')
  })

  it('stops at the first refused period and never writes the bell', async () => {
    const draft = { ...draftFromBell(null), name: 'Early', blocks: ribbonPresets('07:00', names, () => '')[1]!.blocks }
    const { calls, impl } = api('period')
    const result = await runShiftSave(planShiftSave(draft, ctx(null)), impl)
    expect(result).toMatchObject({ ok: false, savedPeriods: ['Period 1'] })
    expect(calls).toEqual(['createPeriod Period 1', 'createPeriod Period 2'])
  })
})

describe('new timings from a date (winter hours)', () => {
  const winter = () => ({ ...successorDraft(MORNING, '2026-11-15'), name: 'Morning shift (winter)' })
  const fresh = (): ShiftContext => ({ ...ctx(null) })

  it('copies the shift with no name, its grades and times, and no period bindings', () => {
    const draft = successorDraft(MORNING, '2026-11-15')
    expect(draft).toMatchObject({ name: '', gradeLevels: ['PG', 'NUR'], startsOn: '2026-11-15', makeDefault: false })
    expect(draft.blocks.every((b) => b.classPeriodId === null)).toBe(true)
  })

  it('replaces the shift whose grades it takes whole: no release, no grade moves, created open ended from its date', () => {
    const draft = winter()
    expect(replacedBy(draft, fresh()).map((b) => b.bellScheduleId)).toEqual(['bell-morning'])
    expect(releasesFor(draft, fresh())).toEqual([])
    expect(gradeMoves(draft, fresh()).into).toEqual([])
    const plan = planShiftSave(draft, fresh())
    const bell = plan.bell(new Map())
    expect('create' in bell && bell.create).toMatchObject({ effectiveDate: '2026-11-15', gradeLevels: ['PG', 'NUR'] })
    expect('create' in bell && bell.create).not.toHaveProperty('endDate')
  })

  it('starting today replaces nothing, and a past date is a problem', () => {
    expect(replacedBy({ ...winter(), startsOn: '2026-06-01' }, fresh())).toEqual([])
    expect(kinds({ ...winter(), startsOn: '2026-05-01' }, fresh())).toContain('startsInPast')
  })
})

describe('a shift\'s last day (back to one bell in Baisakh)', () => {
  it('sends a new last day, null to reopen, and nothing when unchanged', () => {
    const update = (endsOn: string, self = MORNING) => {
      const bell = planShiftSave({ ...draftFromBell(self), endsOn }, ctx(self)).bell(new Map())
      return 'update' in bell ? bell.update : null
    }
    expect(update('2027-04-13')).toMatchObject({ endDate: '2027-04-13' })
    expect(update('')).not.toHaveProperty('endDate')
    const ended = { ...MORNING, endDate: '2027-04-13' }
    expect(update('', ended)).toMatchObject({ endDate: null })
    expect(kinds({ ...draftFromBell(MORNING), endsOn: '2025-12-31' })).toContain('endsBeforeStart')
  })
})
