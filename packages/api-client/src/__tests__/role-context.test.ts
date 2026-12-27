import { describe, it, expect, vi } from 'vitest'
import type { InternalAxiosRequestConfig } from 'axios'

vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => null,
}))

import { api, type ExtraConfig } from '../index'

async function sentHeaders(url: string, extra: ExtraConfig = {}) {
  let sent: InternalAxiosRequestConfig | undefined
  await api.get(url, {
    ...extra,
    adapter: async (config) => {
      sent = config
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config }
    },
  })
  return sent!.headers
}

describe('X-Role-Context', () => {
  it('is sent on an academics request that names a role context', async () => {
    const headers = await sentHeaders('/academics/students', { meta: { roleContext: 'Parent' } })
    expect(headers.get('X-Role-Context')).toBe('Parent')
  })

  it('carries each role as given', async () => {
    for (const roleContext of ['Staff', 'Parent', 'Student'] as const) {
      const headers = await sentHeaders('/academics/students/s-1/grades', { meta: { roleContext } })
      expect(headers.get('X-Role-Context')).toBe(roleContext)
    }
  })

  it('is sent on messages, so a parent who also teaches writes as the parent on the family pages', async () => {
    const headers = await sentHeaders('/messages/conversations', { meta: { roleContext: 'Parent' } })
    expect(headers.get('X-Role-Context')).toBe('Parent')
  })

  it('is not sent without a role context, so staff pages act as the most senior role', async () => {
    const headers = await sentHeaders('/academics/students')
    expect(headers.has('X-Role-Context')).toBe(false)
  })

  it('is not sent to the other services', async () => {
    for (const url of ['/users/me/permissions', '/finance/schools/x/invoices', '/schools/x/bell-schedules', '/academicsx']) {
      const headers = await sentHeaders(url, { meta: { roleContext: 'Parent' } })
      expect(headers.has('X-Role-Context')).toBe(false)
    }
  })
})
