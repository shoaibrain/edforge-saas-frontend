import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const switches = new Set<string>()
const asked = vi.fn()
vi.mock('@edforge/api-client/features', () => ({ useFeature: (key: string) => switches.has(key) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useSetupAttention: (_s: string, o: { canRead: boolean }) => {
    asked(o.canRead)
    return { state: 'ready', data: { items: [
      { kind: 'no_teacher', sections: [] },
      { kind: 'exam_not_ready', examId: 'w', examName: 'Winter term exams', startDate: '2027-02-12', papers: 31, papersNotWritten: 4, papersWithoutWriter: 4 },
    ] } }
  },
}))

import { useExamsToWrite } from '../useExamsToWrite'

describe('useExamsToWrite (edforge #2426)', () => {
  it('reads and says nothing while acadExamWriters is off', () => {
    expect(renderHook(() => useExamsToWrite('s', '2027-02-10', { canRead: true })).result.current).toEqual([])
    expect(asked).toHaveBeenLastCalledWith(false)
  })

  it('gives the exams with papers to write once it is on', () => {
    switches.add('acadExamWriters')
    expect(renderHook(() => useExamsToWrite('s', '2027-02-10', { canRead: true })).result.current).toEqual([
      { examName: 'Winter term exams', startDate: '2027-02-12', papersNotWritten: 4, papersWithoutWriter: 4 },
    ])
    switches.clear()
  })
})
