import { describe, expect, it, vi } from 'vitest'
import { mapLimit, readAllPages } from './paging'
import {
  changedByOthers,
  chunk,
  chunkSignature,
  correlationIdFor,
  dirtyRows,
  editFromSaved,
  groupScoresByPaper,
  markRowState,
  markSheetDiff,
  subjectProgress,
  blankEdit,
  notTakingEdit,
  type MarkPaper,
  type SavedScore,
} from './marks'

const single: MarkPaper = { examCourseId: 'p1', maxMarks: 100, passingMarks: 35 }
const split: MarkPaper = {
  examCourseId: 'p2',
  maxMarks: 100,
  passingMarks: 35,
  components: [
    { code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27 },
    { code: 'PR', label: 'Practical', fullMarks: 25, passMarks: 9 },
  ],
}
const score = (o: Partial<SavedScore> & { enrollmentId: string }): SavedScore => ({ examScoreId: `s-${o.enrollmentId}`, examCourseId: 'p1', rawScore: 50, version: 1, ...o })

describe('readAllPages', () => {
  it('keeps reading past empty and short pages until hasMore is false', async () => {
    const pages = [
      { items: [], hasMore: true, lastEvaluatedKey: 'a' },
      { items: [1], hasMore: true, lastEvaluatedKey: 'b' },
      { items: [2, 3], hasMore: false },
    ]
    const fetch = vi.fn(async (cursor?: string) => pages[cursor === undefined ? 0 : cursor === 'a' ? 1 : 2]!)
    const read = await readAllPages(fetch)
    expect(read).toEqual({ items: [1, 2, 3], complete: true, pages: 3 })
    expect(fetch.mock.calls.map((c) => c[0])).toEqual([undefined, 'a', 'b'])
  })

  it('reports an incomplete read at the page cap', async () => {
    const read = await readAllPages(async () => ({ items: [1], hasMore: true, lastEvaluatedKey: 'x' }), 3)
    expect(read.complete).toBe(false)
    expect(read.items).toHaveLength(3)
  })

  it('mapLimit keeps order and bounds concurrency', async () => {
    let live = 0
    let peak = 0
    const out = await mapLimit([1, 2, 3, 4, 5], 2, async (n) => {
      live++
      peak = Math.max(peak, live)
      await new Promise((r) => setTimeout(r, 1))
      live--
      return n * 2
    })
    expect(out).toEqual([2, 4, 6, 8, 10])
    expect(peak).toBeLessThanOrEqual(2)
  })
})

describe('groupScoresByPaper', () => {
  it('groups across pages by paper and keeps the latest duplicate once', () => {
    const grouped = groupScoresByPaper([
      score({ enrollmentId: 'e1', rawScore: 40, updatedAt: '2026-01-01' }),
      score({ enrollmentId: 'e1', examScoreId: 'dup', rawScore: 44, updatedAt: '2026-01-02' }),
      score({ enrollmentId: 'e2', examCourseId: 'p2' }),
    ])
    expect(grouped.get('p1')?.size).toBe(1)
    expect(grouped.get('p1')?.get('e1')?.rawScore).toBe(44)
    expect(grouped.get('p2')?.has('e2')).toBe(true)
  })
})

describe('markRowState', () => {
  it('reads single-part marks', () => {
    expect(markRowState({ text: '' }, single).state).toBe('notMarked')
    expect(markRowState({ text: '20' }, single).state).toBe('belowPart')
    expect(markRowState({ text: '35' }, single).state).toBe('passed')
    expect(markRowState({ text: '101' }, single).state).toBe('invalid')
    expect(markRowState({ text: 'abc' }, single).state).toBe('invalid')
  })

  it('needs every part on a split paper and checks each part pass mark', () => {
    expect(markRowState({ components: { TH: '60' } }, split).state).toBe('incomplete')
    expect(markRowState({ components: { TH: '20', PR: '20' } }, split)).toMatchObject({ state: 'belowPart', total: 40 })
    expect(markRowState({ components: { TH: '60', PR: '20' } }, split)).toMatchObject({ state: 'passed', total: 80, parts: { TH: 60, PR: 20 } })
    expect(markRowState({ components: { TH: '80', PR: '20' } }, split)).toMatchObject({ state: 'invalid', badParts: ['TH'] })
  })
})

describe('markSheetDiff', () => {
  it('sends new marks to bulk and changed single-part marks to PATCH', () => {
    const saved = new Map([['e1', score({ enrollmentId: 'e1', rawScore: 50 })], ['e3', score({ enrollmentId: 'e3', rawScore: 70 })]])
    const d = markSheetDiff({ e1: { text: '55' }, e2: { text: '40' }, e3: { text: '70' }, e4: { text: '' } }, saved, single)
    expect(d.creates).toEqual([{ enrollmentId: 'e2', rawScore: 40 }])
    expect(d.patches).toEqual([{ scoreId: 's-e1', enrollmentId: 'e1', rawScore: 55 }])
    expect(d.deletes).toEqual([])
  })

  it('patches a changed saved split mark with its parts and their total (A2)', () => {
    const saved = new Map([['e1', score({ enrollmentId: 'e1', examCourseId: 'p2', rawScore: 80, componentScores: { TH: 60, PR: 20 } })]])
    expect(markSheetDiff({ e1: { components: { TH: '61', PR: '20' } } }, saved, split).patches).toEqual([{ scoreId: 's-e1', enrollmentId: 'e1', rawScore: 81, componentScores: { TH: 61, PR: 20 } }])
    expect(markSheetDiff({ e1: { components: { TH: '60', PR: '20' } } }, saved, split)).toMatchObject({ creates: [], patches: [], deletes: [] })
  })

  it('holds a half-filled split correction back as invalid, so the save waits for every part', () => {
    const saved = new Map([['e1', score({ enrollmentId: 'e1', examCourseId: 'p2', rawScore: 80, componentScores: { TH: 60, PR: 20 } })]])
    expect(markSheetDiff({ e1: { components: { TH: '61', PR: '' } } }, saved, split)).toMatchObject({ patches: [], invalid: ['e1'] })
  })

  it('deletes a saved mark emptied on the sheet (A2)', () => {
    const one = new Map([['e1', score({ enrollmentId: 'e1' })]])
    expect(markSheetDiff({ e1: { text: '' } }, one, single)).toMatchObject({ creates: [], patches: [], deletes: [{ scoreId: 's-e1', enrollmentId: 'e1' }] })
    const parts = new Map([['e1', score({ enrollmentId: 'e1', examCourseId: 'p2', rawScore: 80, componentScores: { TH: 60, PR: 20 } })]])
    expect(markSheetDiff({ e1: { components: { TH: '', PR: '' } } }, parts, split).deletes).toEqual([{ scoreId: 's-e1', enrollmentId: 'e1' }])
  })

  it('creates split marks with their parts and lists invalid rows', () => {
    const d = markSheetDiff({ e1: { components: { TH: '60', PR: '20' } }, e2: { components: { TH: '60' } } }, new Map(), split)
    expect(d.creates).toEqual([{ enrollmentId: 'e1', rawScore: 80, componentScores: { TH: 60, PR: 20 } }])
    expect(d.invalid).toEqual(['e2'])
  })
})

describe('sheet helpers', () => {
  it('seeds edits from saved marks and finds dirty rows', () => {
    const saved = new Map([['e1', score({ enrollmentId: 'e1', rawScore: 50 })]])
    expect(editFromSaved(saved.get('e1'), single)).toEqual({ text: '50' })
    expect(editFromSaved(undefined, split)).toEqual({ components: { TH: '', PR: '' } })
    expect(dirtyRows({ e1: { text: '50' }, e2: { text: '' }, e3: { text: '9' } }, saved, single)).toEqual(['e3'])
  })

  it('reuses a chunk id only for the identical chunk', () => {
    const store = new Map<string, string>()
    let n = 0
    const make = () => `id-${++n}`
    const a = chunkSignature('p1', [{ enrollmentId: 'e1', rawScore: 5 }, { enrollmentId: 'e2', rawScore: 6 }])
    const b = chunkSignature('p1', [{ enrollmentId: 'e2', rawScore: 6 }, { enrollmentId: 'e1', rawScore: 5 }])
    const c = chunkSignature('p1', [{ enrollmentId: 'e1', rawScore: 7 }])
    expect(a).toBe(b)
    expect(correlationIdFor(store, a, make)).toBe('id-1')
    expect(correlationIdFor(store, b, make)).toBe('id-1')
    expect(correlationIdFor(store, c, make)).toBe('id-2')
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  })

  it('flags rows someone else saved meanwhile', () => {
    const before = new Map([['e1', score({ enrollmentId: 'e1' })]])
    const after = new Map([['e1', score({ enrollmentId: 'e1', version: 2, rawScore: 60 })], ['e2', score({ enrollmentId: 'e2' })]])
    expect(changedByOthers(before, after, ['e1', 'e2', 'e3'])).toEqual(['e1', 'e2'])
  })

  it('counts distinct students for progress', () => {
    const saved = groupScoresByPaper([score({ enrollmentId: 'e1' }), score({ enrollmentId: 'e1', examScoreId: 'x' }), score({ enrollmentId: 'e2' })]).get('p1')
    expect(subjectProgress(saved, 4)).toEqual({ marked: 2, expected: 4, pct: 50 })
    expect(subjectProgress(saved, null).pct).toBeNull()
  })
})

describe('Not taking (EXM-3)', () => {
  it('is its own row state, distinct from a blank (absent) row', () => {
    expect(markRowState(notTakingEdit(single), single)).toEqual({ state: 'notTaking', total: null, badParts: [] })
    expect(markRowState(notTakingEdit(split), split).state).toBe('notTaking')
    expect(markRowState(blankEdit(single), single).state).toBe('notMarked')
  })

  it('seeds a saved Not taking score as Not taking and only a changed flag is dirty', () => {
    const saved = new Map([['e1', score({ enrollmentId: 'e1', rawScore: 0, notTaking: true })]])
    expect(editFromSaved(saved.get('e1'), single)).toEqual({ notTaking: true, text: '' })
    expect(dirtyRows({ e1: notTakingEdit(single) }, saved, single)).toEqual([])
    expect(dirtyRows({ e1: { text: '40' } }, saved, single)).toEqual(['e1'])
    expect(dirtyRows({ e2: notTakingEdit(single) }, saved, single)).toEqual(['e2'])
  })

  it('sends notTaking with no rawScore, sets the flag on a saved mark, clears it with marks, and deletes an emptied one', () => {
    const saved = new Map([
      ['e2', score({ enrollmentId: 'e2', rawScore: 55 })],
      ['e3', score({ enrollmentId: 'e3', rawScore: 0, notTaking: true })],
      ['e4', score({ enrollmentId: 'e4', rawScore: 0, notTaking: true })],
    ])
    const d = markSheetDiff({ e1: notTakingEdit(single), e2: notTakingEdit(single), e3: { text: '62' }, e4: { text: '' } }, saved, single)
    expect(d.creates).toEqual([{ enrollmentId: 'e1', notTaking: true }])
    expect(d.creates[0]).not.toHaveProperty('rawScore')
    expect(d.patches).toEqual([
      { scoreId: 's-e2', enrollmentId: 'e2', notTaking: true },
      { scoreId: 's-e3', enrollmentId: 'e3', rawScore: 62, notTaking: false },
    ])
    expect(d.deletes).toEqual([{ scoreId: 's-e4', enrollmentId: 'e4' }])
  })

  it('patches a split paper back from Not taking with its parts', () => {
    const saved = new Map([['e1', score({ enrollmentId: 'e1', examCourseId: 'p2', rawScore: 0, notTaking: true })]])
    const d = markSheetDiff({ e1: { components: { TH: '50', PR: '20' } } }, saved, split)
    expect(d.patches).toEqual([{ scoreId: 's-e1', enrollmentId: 'e1', rawScore: 70, componentScores: { TH: 50, PR: 20 }, notTaking: false }])
  })

  it('counts Not taking as entered for progress and tells a chunk with it apart', () => {
    const saved = groupScoresByPaper([score({ enrollmentId: 'e1' }), score({ enrollmentId: 'e2', rawScore: 0, notTaking: true })]).get('p1')
    expect(subjectProgress(saved, 2)).toEqual({ marked: 2, expected: 2, pct: 100 })
    expect(chunkSignature('p1', [{ enrollmentId: 'e1', notTaking: true }])).not.toBe(chunkSignature('p1', [{ enrollmentId: 'e1', rawScore: 0 }]))
  })

  it('flags a row whose Not taking flag someone else changed', () => {
    const before = new Map([['e1', score({ enrollmentId: 'e1', rawScore: 0 })]])
    const after = new Map([['e1', score({ enrollmentId: 'e1', rawScore: 0, notTaking: true })]])
    expect(changedByOthers(before, after, ['e1'])).toEqual(['e1'])
  })
})
