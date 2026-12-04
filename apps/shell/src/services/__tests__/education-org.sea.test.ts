import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), apiGet }))

import { getStateEducationAgency } from '../education-org.service'

describe('getStateEducationAgency (ST-4)', () => {
  beforeEach(() => {
    apiGet.mockReset()
  })

  it('reads 200 { item: null } as no agency', async () => {
    apiGet.mockResolvedValue({ item: null })
    await expect(getStateEducationAgency()).resolves.toBeNull()
  })

  it('still reads a 404 from older servers as no agency', async () => {
    apiGet.mockRejectedValue({ response: { status: 404 } })
    await expect(getStateEducationAgency()).resolves.toBeNull()
  })

  it('returns the agency when there is one, and rethrows other errors', async () => {
    apiGet.mockResolvedValue({ id: 'sea-1', nameOfInstitution: 'Agency' })
    await expect(getStateEducationAgency()).resolves.toMatchObject({ id: 'sea-1' })
    apiGet.mockRejectedValue({ response: { status: 500 } })
    await expect(getStateEducationAgency()).rejects.toMatchObject({ response: { status: 500 } })
  })
})
