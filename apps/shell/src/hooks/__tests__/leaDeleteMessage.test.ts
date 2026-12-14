import { beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { leaDeleteMessage } from '../useEducationOrgs'

const refusal = (meta?: object) => ({ isAxiosError: true, response: { status: 409, data: { code: 'LEA_HAS_ACTIVE_SCHOOLS', ...(meta && { meta }) } } })

beforeAll(async () => {
  await initI18n('en')
})

describe('leaDeleteMessage', () => {
  it('names how many active schools block the delete', () => {
    expect(leaDeleteMessage(refusal({ schoolCount: 3 }))).toBe('This district still has 3 active schools. Move or close them first.')
    expect(leaDeleteMessage(refusal({ schoolCount: 1 }))).toMatch(/1 active school\./)
    expect(leaDeleteMessage(refusal())).toMatch(/still has active schools/)
  })

  it('leaves every other error to the generic message', () => {
    expect(leaDeleteMessage({ response: { status: 409, data: { code: 'OTHER' } } })).toBeUndefined()
  })
})
