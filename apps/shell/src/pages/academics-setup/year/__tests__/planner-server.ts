/**
 * The planner's server for write tests (S5): MSW serves the reads from the
 * BS 2083 fixtures, and every write the page sends is logged (method, path,
 * body), so a test asserts the exact request the backend gets. A test
 * overrides a write's answer with `answer(method, path, response)`.
 *
 * Like the server (identity calendar-block.service), a block POST on any day
 * a live block already holds is refused with 409 BLOCK_CONFLICTS_OPERATOR_DATES
 * (a block's day rows are user-written, so they are never taken over), and a
 * block DELETE frees its days (#1070 review).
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
  config = {} as Record<string, unknown>,
  blocks = [] as unknown[],
  seed = null as unknown,
  /** The seed read's `appliedFallback`; by default `exact` with a seed and `none` without. */
  fallback = undefined as 'exact' | 'country' | 'none' | undefined,
} = {}) {
  const writes: Captured[] = []
  const reads: string[] = []
  const answers = new Map<string, Answer[]>()
  const ledger = ledger2083()
  type Live = { blockId: string; startDate: string; endDate: string }
  let live: Live[] = (blocks as Live[]).map((b) => ({ blockId: b.blockId, startDate: b.startDate.slice(0, 10), endDate: b.endDate.slice(0, 10) }))
  const blockWrite = (method: string, path: string, body: unknown) => {
    if (!path.startsWith('/calendar-blocks')) return null
    if (method === 'DELETE') {
      const id = path.split('?')[0]!.split('/').pop()
      live = live.filter((b) => b.blockId !== id)
      return null
    }
    if (method !== 'POST') return null
    const b = body as { startDate: string; endDate: string }
    const taken = live.find((l) => l.startDate <= b.endDate && b.startDate <= l.endDate)
    if (taken) return HttpResponse.json({ errorCode: 'BLOCK_CONFLICTS_OPERATOR_DATES', message: 'Block range overlaps operator-edited CalendarDate rows.' }, { status: 409 })
    live.push({ blockId: `blk-${live.length + 1}`, startDate: b.startDate, endDate: b.endDate })
    return null
  }

  let savedWeek = schoolDays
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
    const refused = blockWrite(method, path, body)
    if (refused) return refused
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
    http.get('*/schools/:sid/configuration', read('configuration', () => ({ schoolDays: savedWeek, ...config }))),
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
  /** Someone else saves the school week. */
  const saveWeekElsewhere = (days: number[]) => {
    savedWeek = days
  }
  return { writes, reads, answer, saveWeekElsewhere }
}
