import { beforeEach, describe, expect, it, vi } from 'vitest'
import { writeOnLatestGrades } from '../latest-grades'

const read = vi.fn()
vi.mock('@/services/bell-schedule.service', () => ({ getBellSchedules: (...a: unknown[]) => read(...a) }))

const saved = (gradeLevels: string[], version?: number) => ({ items: [{ bellScheduleId: 'b', gradeLevels, version }] })
const conflict = Object.assign(new Error('409'), { response: { status: 409, data: { code: 'VERSION_CONFLICT' } } })

describe('writeOnLatestGrades', () => {
  beforeEach(() => read.mockReset())

  it('takes out and adds only what this person did', async () => {
    read.mockResolvedValue(saved(['1', '2', '5'], 4))
    const write = vi.fn().mockResolvedValue('ok')
    await writeOnLatestGrades('s', 'b', ['1', '2'], ['2', '3'], write)
    expect(write).toHaveBeenCalledWith({ gradeLevels: ['2', '5', '3'], expectedVersion: 4 })
  })

  it('reads again when someone saves in between', async () => {
    read.mockResolvedValueOnce(saved(['1'], 1)).mockResolvedValueOnce(saved(['1', '6'], 2))
    const write = vi.fn().mockRejectedValueOnce(conflict).mockResolvedValue('ok')
    await writeOnLatestGrades('s', 'b', ['1'], [], write)
    expect(write).toHaveBeenLastCalledWith({ gradeLevels: ['6'], expectedVersion: 2 })
  })
})
