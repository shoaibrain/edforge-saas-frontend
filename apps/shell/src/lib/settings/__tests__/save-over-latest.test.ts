import { describe, expect, it, vi } from 'vitest'
import { saveOverLatest } from '../save-over-latest'

type Week = { schoolDays: number[]; startTime?: string; version?: number }

const refusal = { response: { data: { code: 'VERSION_CONFLICT' } } }
const save = (stored: () => Week, write = vi.fn().mockResolvedValue(undefined)) => ({
  write,
  result: saveOverLatest<Week, 'schoolDays'>({
    base: { schoolDays: [1, 2, 3, 4, 5] },
    mine: { schoolDays: [0, 1, 2, 3, 4, 5] },
    read: async () => stored(),
    pick: (r) => ({ schoolDays: r.schoolDays }),
    write,
  }),
})

describe('saveOverLatest', () => {
  it('writes with the version just read when nobody changed those values', async () => {
    const { write, result } = save(() => ({ schoolDays: [1, 2, 3, 4, 5], startTime: '09:00', version: 7 }))
    expect(await result).toEqual({ saved: true })
    expect(write).toHaveBeenCalledWith(7)
  })

  it('writes nothing and says what changed when someone else changed the same list', async () => {
    const latest = { schoolDays: [1, 2, 3, 4], version: 8 }
    const { write, result } = save(() => latest)
    expect(await result).toEqual({ saved: false, latest, changed: ['schoolDays'] })
    expect(write).not.toHaveBeenCalled()
  })

  it('does not ask when both people made the same change', async () => {
    const { result } = save(() => ({ schoolDays: [0, 1, 2, 3, 4, 5] }))
    expect(await result).toEqual({ saved: true })
  })

  it('reads again after a refusal and writes when the change was elsewhere', async () => {
    let version = 1
    const write = vi.fn().mockRejectedValueOnce(refusal).mockResolvedValue(undefined)
    const { result } = save(() => ({ schoolDays: [1, 2, 3, 4, 5], version: version++ }), write)
    expect(await result).toEqual({ saved: true })
    expect(write.mock.calls).toEqual([[1], [2]])
  })

  it('gives up after three refusals, and passes other failures on at once', async () => {
    const stored = () => ({ schoolDays: [1, 2, 3, 4, 5], version: 1 })
    const always = vi.fn().mockRejectedValue(refusal)
    await expect(save(stored, always).result).rejects.toBe(refusal)
    expect(always).toHaveBeenCalledTimes(3)
    const down = vi.fn().mockRejectedValue(new Error('down'))
    await expect(save(stored, down).result).rejects.toThrow('down')
    expect(down).toHaveBeenCalledTimes(1)
  })
})
