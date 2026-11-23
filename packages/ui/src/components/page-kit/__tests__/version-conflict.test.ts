import { describe, it, expect, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { info: vi.fn() } }))

import { toast } from 'sonner'
import { isVersionConflict, onVersionConflict } from '../version-conflict'

describe('version conflict', () => {
  it('recognises the three codes', () => {
    for (const code of ['VERSION_CONFLICT', 'STUDENT_CHANGED', 'ENROLLMENT_CHANGED']) {
      expect(isVersionConflict({ response: { data: { code } } })).toBe(true)
    }
    expect(isVersionConflict({ response: { data: { code: 'OTHER', errorCode: 'CONFLICT' } } })).toBe(false)
  })

  it('refetches every key and tells the user, without resubmitting', async () => {
    const invalidateQueries = vi.fn().mockResolvedValue(undefined)
    await onVersionConflict({ invalidateQueries }, [['staff'], ['user', 'u']], 'reloaded')
    expect(invalidateQueries.mock.calls.map((c) => c[0].queryKey)).toEqual([['staff'], ['user', 'u']])
    expect(toast.info).toHaveBeenCalledWith('reloaded', { id: 'version-conflict' })
  })
})
