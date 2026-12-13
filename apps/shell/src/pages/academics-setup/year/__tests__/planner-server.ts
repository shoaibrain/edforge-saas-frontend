/**
 * The planner's server for write tests (S5): MSW serves the reads from the
 * BS 2083 fixtures, and every write the page sends is logged (method, path,
 * body), so a test asserts the exact request the backend gets. A test
 * overrides a write's answer with `answer(method, path, response)`.
 */
import { http, HttpResponse, type JsonBodyType } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'
import { calendarDates2083, ledger2083, PERIODS, YEARS } from './fixtures'

export interface Captured {
  method: string
  path: string
  body: unknown
}

type Answer = { status: number; body?: JsonBodyType } | ((body: unknown) => { status: number; body?: JsonBodyType })

export function servePlanner({
  years = YEARS as unknown[],
  periods = PERIODS as unknown[],
  schoolDays = [0, 1, 2, 3, 4, 5],
  blocks = [] as unknown[],
  seed = null as unknown,
  /** The seed read's `appliedFallback`; by default `exact` with a seed and `none` without. */
  fallback = undefined as 'exact' | 'country' | 'none' | undefined,
} = {}) {
  const writes: Captured[] = []
  const reads: string[] = []
  const answers = new Map<string, Answer[]>()
  const ledger = ledger2083()

  const answer = (method: string, pathPattern: string, response: Answer) => {
    const key = `${method} ${pathPattern}`
    answers.set(key, [...(answers.get(key) ?? []), response])
  }

  const write = (method: string) => async ({ request }: { request: Request }) => {
    const url = new URL(request.url)
    const path = url.pathname.replace(/^.*?(\/schools\/|\/calendar-blocks)/, '$1') + (url.pathname.includes('/calendar-blocks') ? url.search : '')
    const text = await request.text()
    const body = text ? JSON.parse(text) : undefined
    writes.push({ method, path, body })
    for (const [key, list] of answers) {
      const [m, pattern] = key.split(' ')
      if (m === method && new RegExp(`^${pattern}$`).test(path) && list.length) {
        const next = list.length > 1 ? list.shift()! : list[0]
        const res = typeof next === 'function' ? next(body) : next
        return res.status === 204 ? new HttpResponse(null, { status: 204 }) : HttpResponse.json(res.body ?? null, { status: res.status })
      }
    }
    return HttpResponse.json({ ...(body as object), termId: 'gp-new', blockId: 'blk-new' }, { status: method === 'POST' ? 201 : 200 })
  }

  const read = (path: string, body: () => JsonBodyType) => ({ request }: { request: Request }) => {
    reads.push(`${path}${new URL(request.url).search}`)
    return HttpResponse.json(body())
  }

  server.use(
    http.get('*/schools/:sid/academic-years', read('academic-years', () => ({ items: years, hasMore: false }))),
    http.get('*/schools/:sid/academic-years/:yid/grading-periods', read('grading-periods', () => ({ items: periods.map((p) => ({ ...(p as object), termId: (p as { id: string }).id })), hasMore: false }))),
    http.get('*/calendar-blocks', read('calendar-blocks', () => ({ items: blocks, hasMore: false }) as JsonBodyType)),
    http.get('*/academics/attendance/school-calendar', read('school-calendar', () => ledger)),
    http.get('*/schools/:sid/calendar-dates', read('calendar-dates', () => calendarDates2083())),
    http.get('*/schools/:sid/configuration', read('configuration', () => ({ schoolDays }))),
    // Like the server, the archetype's list is found only with a region.
    http.get('*/holiday-seeds', (info) => {
      const found = seed && new URL(info.request.url).searchParams.get('region') ? seed : null
      return read('holiday-seeds', () => ({ appliedFallback: fallback ?? (found ? 'exact' : 'none'), seed: found }) as JsonBodyType)(info)
    }),
    http.post('*/schools/*', write('POST')),
    http.put('*/schools/*', write('PUT')),
    http.patch('*/schools/*', write('PATCH')),
    http.delete('*/schools/*', write('DELETE')),
    http.post('*/calendar-blocks', write('POST')),
    http.patch('*/calendar-blocks/:id', write('PATCH')),
    http.delete('*/calendar-blocks/:id', write('DELETE')),
  )
  return { writes, reads, answer }
}
