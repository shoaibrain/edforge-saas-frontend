/** The server pages the staff list (20 unless asked, 100 at most): every page is read. */
import { describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../test-utils/mocks/server'

vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => undefined,
}))

import { getSchoolStaff } from '../../services/staff.service'

const SCHOOL = '11111111-1111-4111-8111-111111111111'
const staff = Array.from({ length: 230 }, (_, i) => ({ staffId: `s-${i}` }))

describe('getSchoolStaff', () => {
  it('reads all 230 staff across pages', async () => {
    const asked: string[] = []
    server.use(
      http.get('*/schools/:schoolId/staff', ({ request }) => {
        const url = new URL(request.url)
        asked.push(url.search)
        const limit = Math.min(Number(url.searchParams.get('limit') ?? 20), 100)
        const from = Number(url.searchParams.get('cursor') ?? 0)
        const hasMore = from + limit < staff.length
        return HttpResponse.json({ items: staff.slice(from, from + limit), hasMore, ...(hasMore && { lastEvaluatedKey: String(from + limit) }) })
      }),
    )
    const all = await getSchoolStaff(SCHOOL)
    expect(all.items.map((s) => s.staffId)).toEqual(staff.map((s) => s.staffId))
    expect(asked).toHaveLength(3)
  })
})
