/**
 * No read in the web source may ask a list for more rows than it accepts.
 * Sizes only known at run time are checked by the client.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { checkPageSize, pageMax } from '../page-limits'

const ROOT = resolve(__dirname, '../../../..')

/** Reads that name their list by function: which list, and which argument carries the query. */
const BY_NAME: Record<string, [path: string, argument: number]> = {
  useStaffList: ['/staff', 1],
  getCalendarDates: ['/schools/x/calendar-dates', 1],
  searchFamilies: ['/academics/schools/x/families/search', 1],
  getGuardianDirectory: ['/academics/schools/x/guardians', 1],
  listPeopleAudit: ['/audit/people', 0],
  listAcademicAudit: ['/academics/audit', 0],
  getUserTimeline: ['/users/x/timeline', 1],
}

/** Still over the maximum; frontend pull requests 2385 and 2386 fix them. Remove once both are in. */
const KNOWN = new Set([
  'apps/people/src/routes/residence/give.tsx',
  'apps/people/src/routes/residence/overview.tsx',
  'apps/people/src/routes/residence/room.tsx',
  'apps/people/src/routes/residence/rooms.tsx',
  'apps/people/src/routes/transport/add-route.tsx',
  'apps/people/src/routes/transport/gate.tsx',
  'apps/people/src/routes/transport/trips.tsx',
  'apps/people/src/routes/transport/vehicles.tsx',
])

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'dist', '__tests__', '__mocks__', '.turbo'].includes(name)) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) sources(path, out)
    else if (/\.tsx?$/.test(name) && !/\.(test|spec)\./.test(name)) out.push(path)
  }
  return out
}

function overMaximum(text: string, file = 'read.tsx'): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const numbers = new Map<string, number>()
  const found: string[] = []
  const numberOf = (node: ts.Expression) =>
    ts.isNumericLiteral(node) ? Number(node.text) : ts.isIdentifier(node) ? numbers.get(node.text) : undefined

  const collect = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isNumericLiteral(node.initializer)) {
      numbers.set(node.name.text, Number(node.initializer.text))
    }
    ts.forEachChild(node, collect)
  }
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const name = node.expression.text
      const [first] = node.arguments
      let path = BY_NAME[name]?.[0]
      let at = BY_NAME[name]?.[1] ?? 1
      if (name === 'apiGet' && first) {
        at = 1
        if (ts.isStringLiteralLike(first)) path = first.text
        else if (ts.isTemplateExpression(first)) path = first.head.text + first.templateSpans.map((s) => `x${s.literal.text}`).join('')
      }
      const query = node.arguments[at]
      if (path && query && ts.isObjectLiteralExpression(query)) {
        const params: Record<string, unknown> = {}
        for (const p of query.properties) {
          if (ts.isShorthandPropertyAssignment(p)) params[p.name.text] = numbers.get(p.name.text)
          else if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name)) {
            params[p.name.text] = ts.isStringLiteralLike(p.initializer) ? p.initializer.text : numberOf(p.initializer)
          }
        }
        const max = pageMax(path, params)
        if (max !== undefined && Number(params.limit) > max) found.push(`${name} asks ${path} for ${params.limit}; it takes ${max}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  collect(source)
  visit(source)
  return found
}

describe('page sizes', () => {
  it('finds a size over the maximum, written as a number, a constant or a path', () => {
    expect(overMaximum('useStaffList(schoolId, { limit: 200 })')).toHaveLength(1)
    expect(overMaximum("const PAGE = 500\napiGet(`/schools/${id}/calendar-dates`, { limit: PAGE })")).toHaveLength(1)
    expect(overMaximum("apiGet('/staff', { schoolId, limit: 100 })")).toHaveLength(0)
    expect(overMaximum("apiGet('/academics/sections', { limit: 900 })")).toHaveLength(0)
  })

  it('has no read over the maximum in the web source', () => {
    const files = ['apps', 'packages'].flatMap((top) =>
      readdirSync(join(ROOT, top))
        .map((name) => join(ROOT, top, name, 'src'))
        .filter((dir) => statSync(dir, { throwIfNoEntry: false })?.isDirectory())
        .flatMap((dir) => sources(dir)),
    )
    expect(files.length).toBeGreaterThan(500)
    const found = files.flatMap((file) => {
      const path = relative(ROOT, file).split('\\').join('/')
      return KNOWN.has(path) ? [] : overMaximum(readFileSync(file, 'utf8'), file).map((why) => `${path}: ${why}`)
    })
    expect(found).toEqual([])
  }, 30_000)

  it('fails a read over the maximum in development, and only logs it in production', () => {
    expect(() => checkPageSize('/staff', { limit: 200 }, true)).toThrow('takes at most 100')
    expect(() => checkPageSize('/staff', { limit: 100 }, true)).not.toThrow()
    expect(() => checkPageSize('/academics/sections', { limit: 900 }, true)).not.toThrow()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const params = { limit: 200 }
    checkPageSize('/staff', params, false)
    expect(log).toHaveBeenCalledTimes(1)
    expect(params.limit).toBe(200)
    log.mockRestore()
  })
})
