import { describe, expect, it } from 'vitest'
import { CALENDAR_LAYERS, createCalendarEngine, createKindRegistry, glyphOf, type CalendarFeed, type CalendarItem } from '../index'

const viewer = { schoolId: 'alder-ridge', personas: ['principal'] }
const week = { from: '2027-02-08', to: '2027-02-14' }
const item = (id: string, kind: string, start: string, o: Partial<CalendarItem> = {}): CalendarItem => ({ id, kind, title: id, start, ...o })
const feed = (id: string, kinds: string[], items: CalendarItem[] | (() => Promise<never>)): CalendarFeed => ({
  id,
  kinds,
  read: typeof items === 'function' ? items : async () => ({ state: 'ready', items }),
})

describe('kinds (CL-8)', () => {
  it('gives every built-in kind a glyph and one of the seven layers', () => {
    const kinds = createKindRegistry()
    const layers = new Set(CALENDAR_LAYERS.map((l) => l.id))
    expect(kinds.all().length).toBeGreaterThan(0)
    for (const k of kinds.all()) {
      expect(layers.has(k.layer)).toBe(true)
      expect(k.glyph).toBeTruthy()
    }
  })

  it('keeps the drawn layer order and marks leave and holidays as absence', () => {
    expect(CALENDAR_LAYERS.map((l) => l.id)).toEqual(['events', 'health', 'holidays', 'exams', 'staff', 'fees', 'leave'])
    expect(CALENDAR_LAYERS.filter((l) => l.absence).map((l) => l.id)).toEqual(['holidays', 'leave'])
  })

  it('maps the kinds to their layers as the design draws them', () => {
    const kinds = createKindRegistry()
    expect(kinds.layerOf('exam')).toBe('exams')
    expect(kinds.layerOf('deadline')).toBe('exams')
    expect(kinds.layerOf('health')).toBe('health')
    expect(kinds.layerOf('meeting')).toBe('staff')
    expect(kinds.layerOf('fees')).toBe('fees')
    expect(kinds.layerOf('holiday')).toBe('holidays')
    expect(kinds.layerOf('leave')).toBe('leave')
    expect(kinds.kindsOf('events').map((k) => k.id).sort()).toEqual(['academic', 'club', 'drill', 'school', 'transport'])
  })

  it('lets a school add a descriptor value, and refuses a repeat or an unknown layer', () => {
    const kinds = createKindRegistry()
    const base = kinds.get('club')!
    kinds.add({ id: 'field-trip', glyph: base.glyph, layer: 'events', word: 'Field trip' })
    expect(kinds.layerOf('field-trip')).toBe('events')
    expect(() => kinds.add({ ...base })).toThrow()
    expect(() => kinds.add({ id: 'x', glyph: base.glyph, layer: 'nope' as never, word: 'X' })).toThrow()
  })

  it('draws unlayered and unknown kinds without a layer', () => {
    const kinds = createKindRegistry()
    expect(kinds.layerOf('period')).toBeUndefined()
    expect(glyphOf(kinds, 'period').word).toBe('Period')
    expect(glyphOf(kinds, 'something-new').word).toBe('School event')
  })
})

describe('feed contract', () => {
  it('merges feeds, orders all-day first, then by time', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    engine.register(feed('a', ['exam'], [item('a1', 'exam', '2027-02-12', { startMinute: 600 })]))
    engine.register(feed('b', ['school', 'holiday'], [
      item('b1', 'school', '2027-02-08', { startMinute: 600 }),
      item('b2', 'holiday', '2027-02-08'),
      item('b3', 'school', '2027-02-08', { startMinute: 555 }),
    ]))
    const read = await engine.read(week, viewer)
    expect(read.items.map((i) => i.id)).toEqual(['b2', 'b3', 'b1', 'a1'])
  })

  it('refuses a second feed with the same id and a feed naming an unknown kind', () => {
    const engine = createCalendarEngine(createKindRegistry())
    engine.register(feed('a', ['exam'], []))
    expect(() => engine.register(feed('a', ['exam'], []))).toThrow()
    expect(() => engine.register(feed('z', ['unicorn'], []))).toThrow()
  })

  it('drops items of kinds the feed does not own, outside the range, or repeated', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    engine.register(feed('a', ['exam'], [
      item('a1', 'exam', '2027-02-12'),
      item('a2', 'fees', '2027-02-12'),
      item('a3', 'exam', '2027-03-01'),
      item('a1', 'exam', '2027-02-12'),
      item('a4', 'exam', '2027-02-01', { end: '2027-02-09' }),
    ]))
    const read = await engine.read(week, viewer)
    expect(read.items.map((i) => i.id)).toEqual(['a4', 'a1'])
  })

  it('hides a layer but keeps its count, so a struck-through chip still says how many', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    engine.register(feed('a', ['exam', 'deadline'], [item('a1', 'exam', '2027-02-12'), item('a2', 'deadline', '2027-02-11')]))
    engine.register(feed('b', ['school'], [item('b1', 'school', '2027-02-10')]))
    const read = await engine.read(week, viewer, { hidden: new Set(['exams']) })
    expect(read.items.map((i) => i.id)).toEqual(['b1'])
    const exams = read.layers.find((l) => l.id === 'exams')!
    expect(exams).toMatchObject({ count: 2, hidden: true, absent: false })
  })

  it('finds by title, where and who, ignoring case and accents, and leaves the counts alone', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    engine.register(feed('b', ['school', 'health'], [
      item('b1', 'school', '2027-02-10', { title: 'Science fair set-up', where: 'Lab' }),
      item('b2', 'health', '2027-02-11', { title: 'Hearing screening', who: 'Grace Holloway' }),
      item('b3', 'school', '2027-02-11', { title: 'Café morning' }),
    ]))
    expect((await engine.read(week, viewer, { find: 'SCIENCE' })).items.map((i) => i.id)).toEqual(['b1'])
    expect((await engine.read(week, viewer, { find: 'holloway' })).items.map((i) => i.id)).toEqual(['b2'])
    const cafe = await engine.read(week, viewer, { find: 'cafe' })
    expect(cafe.items.map((i) => i.id)).toEqual(['b3'])
    expect(cafe.layers.find((l) => l.id === 'health')!.count).toBe(1)
  })

  it('counts an item once when an all-day line stands for it', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    engine.register(feed('a', ['exam'], [item('a1', 'exam', '2027-02-12', { startMinute: 600 }), item('begin', 'exam', '2027-02-12', { opens: 'a1' })]))
    const read = await engine.read(week, viewer)
    expect(read.items).toHaveLength(2)
    expect(read.layers.find((l) => l.id === 'exams')!.count).toBe(1)
  })

  it('leaves out a layer the viewer may not see, and names one that failed instead of drawing it empty', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    engine.register({ id: 'fees', kinds: ['fees'], read: async () => ({ state: 'hidden' }) })
    engine.register(feed('leave', ['leave'], () => Promise.reject(new Error('timeout'))))
    engine.register({ id: 'exams', kinds: ['exam'], read: async () => ({ state: 'unavailable', reason: 'offline' }) })
    const read = await engine.read(week, viewer)
    const by = Object.fromEntries(read.layers.map((l) => [l.id, l]))
    expect(by.fees).toMatchObject({ absent: true, unavailable: false })
    expect(by.leave).toMatchObject({ absent: false, unavailable: true })
    expect(by.exams).toMatchObject({ absent: false, unavailable: true })
    expect(read.failed).toEqual([{ feed: 'leave', reason: 'timeout' }, { feed: 'exams', reason: 'offline' }])
  })

  it('shows an unlisted feed’s items without offering their layer, unless another feed offers it', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    engine.register({ id: 'dates', kinds: ['exam'], read: async () => ({ state: 'ready', items: [item('Winter term exams', 'exam', '2027-02-12')], unlisted: true }) })
    const exams = async () => {
      const { items, layers } = await engine.read(week, viewer)
      return [items.length, layers.find((l) => l.id === 'exams')!.absent]
    }
    expect(await exams()).toEqual([1, true])
    engine.register(feed('exams', ['exam'], []))
    expect(await exams()).toEqual([1, false])
  })
  it('names a layer unavailable when only one of its feeds failed, and still shows what the other gave', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    engine.register(feed('exams', ['exam'], [item('a1', 'exam', '2027-02-12')]))
    engine.register(feed('deadlines', ['deadline'], () => Promise.reject(new Error('timeout'))))
    const read = await engine.read(week, viewer)
    expect(read.items.map((i) => i.id)).toEqual(['a1'])
    expect(read.layers.find((l) => l.id === 'exams')).toMatchObject({ count: 1, absent: false, unavailable: true })
    expect(read.failed).toEqual([{ feed: 'deadlines', reason: 'timeout' }])
  })

  it('rejects a cancelled read with the AbortError instead of naming layers unavailable', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    let reads = 0
    engine.register({
      id: 'exams',
      kinds: ['exam'],
      read: (_r, _v, signal) =>
        new Promise((_resolve, reject) => {
          reads += 1
          signal?.addEventListener('abort', () => reject(signal.reason))
        }),
    })
    const control = new AbortController()
    const read = engine.read(week, viewer, { signal: control.signal })
    control.abort()
    await expect(read).rejects.toMatchObject({ name: 'AbortError' })
    await expect(engine.read(week, viewer, { signal: control.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(reads).toBe(1)
  })

  it('passes the viewer to every feed, so scoping is the feed’s answer', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    const seen: string[] = []
    engine.register({ id: 'a', kinds: ['exam'], read: async (_r, v) => (seen.push(...v.personas), { state: 'ready', items: [] }) })
    await engine.read(week, { schoolId: 's', personas: ['teacher', 'warden'], staffId: 't1' })
    expect(seen).toEqual(['teacher', 'warden'])
  })

  it('unregisters a feed', async () => {
    const engine = createCalendarEngine(createKindRegistry())
    const off = engine.register(feed('a', ['exam'], [item('a1', 'exam', '2027-02-12')]))
    off()
    expect(engine.feeds()).toHaveLength(0)
    expect((await engine.read(week, viewer)).items).toHaveLength(0)
  })
})
