/**
 * Lists that refuse a page larger than this with a 400, which a page shows as an
 * empty list. The other lists answer any size. A new list with a maximum goes here.
 */
interface PageLimit {
  path: RegExp
  max: number
  /** When only one view of the list has the maximum. */
  view?: string
}

export const PAGE_LIMITS: readonly PageLimit[] = [
  { path: /^\/staff$/, max: 100 },
  { path: /^\/schools\/[^/]+\/staff$/, max: 100 },
  { path: /^\/schools\/[^/]+\/calendar-dates$/, max: 400 },
  { path: /^\/calendar-blocks$/, max: 200 },
  { path: /^\/users$/, max: 100 },
  { path: /^\/users\/[^/]+\/timeline$/, max: 100 },
  { path: /^\/audit\/people$/, max: 100 },
  { path: /^\/academics\/audit$/, max: 100 },
  { path: /^\/academics\/sections$/, max: 500, view: 'timetable' },
  { path: /^\/academics\/schools\/[^/]+\/guardians$/, max: 100 },
  { path: /^\/academics\/schools\/[^/]+\/families\/search$/, max: 20 },
  { path: /^\/academics\/schools\/[^/]+\/movements$/, max: 200 },
  { path: /^\/finance\/schools\/[^/]+\/audit$/, max: 100 },
]

export function pageMax(url: string, params?: Record<string, unknown>): number | undefined {
  const path = `/${url.split('?')[0]!.replace(/^\/+/, '')}`
  return PAGE_LIMITS.find((l) => l.path.test(path) && (!l.view || params?.view === l.view))?.max
}

/**
 * A read over the maximum fails in development and tests. In production it is
 * logged and sent as written: the server's refusal is shown, where a quietly
 * smaller page would read as the whole list.
 */
export function checkPageSize(url: string, params: Record<string, unknown> | undefined, strict = import.meta.env.DEV): void {
  const max = pageMax(url, params)
  if (max === undefined || !(Number(params?.limit) > max)) return
  const why = `[api] ${url.split('?')[0]} takes at most ${max} rows a page; ${params?.limit} were asked for. Read it to the end with useEveryPage.`
  if (strict) throw new Error(why)
  console.error(why)
}
