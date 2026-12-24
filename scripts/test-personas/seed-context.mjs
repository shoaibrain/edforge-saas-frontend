/**
 * Reads, writes and the refusals shared by the two seed rounds.
 * `call(persona, method, path, body, headers)` returns `{ status, body }`.
 */
export const SEED_SCHOOL = 'DPPSW'
export const HOME_SCHOOL = 'QASARAS'
const SINK_PATHS = ['/users/test-sink', '/messages/test-sink']

/** The same UUID for the same name, so a repeated write is recognised. */
export async function stableUuid(name) {
  const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name)))].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export const list = (body) => body?.items ?? body?.data ?? (Array.isArray(body) ? body : [])

export async function openSeed({ call, apply, log }) {
  const report = { made: [], kept: [], planned: [], failed: [] }

  const read = async (path, { optional = false, as = 'admin' } = {}) => {
    const res = await call(as, 'GET', path)
    if (res.status === 404 && optional) return undefined
    if (res.status >= 300) throw new Error(`GET ${path.split('?')[0]} answered ${res.status}`)
    return res.body
  }
  const readAll = async (path, limit = 200) => {
    const items = []
    let cursor
    do {
      const body = await read(`${path}${path.includes('?') ? '&' : '?'}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)
      items.push(...list(body))
      cursor = body.lastEvaluatedKey ?? body.nextCursor ?? body.cursor
    } while (cursor)
    return items
  }

  /** One write. A dry run only records it; 409 means a run before this one made it. */
  const write = async (what, method, path, body, { as = 'admin', headers } = {}) => {
    if (!apply) {
      report.planned.push(what)
      return undefined
    }
    const res = await call(as, method, path, body, headers)
    // 409: a run before this one made it. A holiday takes no attendance.
    if ((res.status === 409 && res.body?.code !== 'STAFF_EMPLOYMENT_ENDED') || res.body?.code === 'DATE_NOT_INSTRUCTIONAL') {
      report.kept.push(what)
      return undefined
    }
    if (res.status >= 300) {
      report.failed.push(`${what}: ${res.status} ${res.body?.code ?? res.body?.error ?? ''}`.trim())
      log(report.failed.at(-1))
      return undefined
    }
    // A bulk save answers 2xx and names the rows it did not keep.
    const lost = res.body?.errors ?? []
    if (lost.length) {
      report.failed.push(`${what}: ${lost.length} rows not saved (${[...new Set(lost.map((e) => e.error))].join(', ')})`)
      log(report.failed.at(-1))
      return res.body
    }
    report.made.push(what)
    log(what)
    return res.body ?? {}
  }
  const kept = (what) => report.kept.push(what)

  if (apply) {
    for (const path of SINK_PATHS) {
      const res = await call('admin', 'GET', path)
      if (res.status !== 200) throw new Error(`Refused: the test sink ${path} is off (${res.status}), so a message could leave. Nothing was written.`)
    }
  }

  const schools = list(await read('/schools'))
  const school = schools.find((s) => s.schoolCode === SEED_SCHOOL)
  const home = schools.find((s) => s.schoolCode === HOME_SCHOOL)
  if (!school || !home) throw new Error(`The test tenant has no school ${SEED_SCHOOL} or ${HOME_SCHOOL}`)
  const year = list(await read(`/schools/${school.schoolId}/academic-years`)).find((y) => y.isCurrent)
  if (!year) throw new Error(`${SEED_SCHOOL} has no current year`)
  return { report, read, readAll, write, kept, home, sid: school.schoolId, year, yid: year.yearId }
}
