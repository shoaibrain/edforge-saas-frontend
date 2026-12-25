import { describe, expect, it } from 'vitest'
import type { ScoreSheetResponseDto } from '@aibrains/shared-types'
import { partOpen, returnedNote, sentAt, stageOf, toSend } from '../sheets'

const sheet = (o: Partial<ScoreSheetResponseDto>): ScoreSheetResponseDto => ({
  examId: 'e',
  examCourseId: 'p',
  courseId: 'c',
  sectionId: 's',
  part: 'theory',
  state: 'entering',
  version: 0,
  progress: { students: 2, entered: 2, notTaking: 0, missing: 0 },
  pendingChangeRequests: 0,
  allowed: [],
  history: [],
  ...o,
})

describe('score sheets', () => {
  it('stands where its furthest-behind part stands', () => {
    expect(stageOf([sheet({ state: 'checked' }), sheet({ part: 'practical', state: 'submitted' })])).toBe('submitted')
    expect(stageOf([sheet({ state: 'locked' })])).toBe('locked')
  })

  it('opens and sends only what the server allows', () => {
    const sheets = [sheet({ allowed: ['edit', 'submit'] }), sheet({ part: 'practical' })]
    expect(partOpen(sheets, 'theory')).toBe(true)
    expect(partOpen(sheets, 'practical')).toBe(false)
    expect(partOpen([], 'theory')).toBe(false)
    expect(toSend(sheets).map((s) => s.part)).toEqual(['theory'])
  })

  it('shows a return note only while the part is being redone', () => {
    expect(returnedNote([sheet({ returnNote: 'Check two totals' })])?.returnNote).toBe('Check two totals')
    expect(returnedNote([sheet({ state: 'submitted', returnNote: 'old' })])).toBeUndefined()
    expect(sentAt([sheet({ submittedAt: '2027-02-09T09:00:00Z' }), sheet({ submittedAt: '2027-02-09T10:00:00Z' })])).toBe('2027-02-09T10:00:00Z')
  })
})
