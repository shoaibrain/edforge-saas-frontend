/**
 * Every read that asks the server with typed words takes them through
 * `useSettledTerm` (or `useSettledQuery`), so no box can reload on each letter.
 * A file that reads with a search term and does neither fails here.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../../../..')
/** Reads that don't need it, with why. */
const ALLOWED: Record<string, string> = {
  'packages/api-client/src/hooks/useSchoolSearch.ts': 'the search surface settles for 150ms, as the command bar is drawn',
  'packages/api-client/src/hooks/kinds/leave.ts': 'its key is a queue filter, not typed words',
  'apps/finance/src/components/billing/payments-list/usePaymentsData.ts': 'its search goes through useSchoolPaymentsInfinite, which settles it; its useQueries reads payments by id',
}

// useFinancePaginatedQuery is not listed: it settles the words itself.
const QUERY_HOOK = /\b(useQuery|useInfiniteQuery|useQueries|useKindPages)\b\s*[(<]/
const TYPED_WORDS = /queryKey:[^\n]*\b(search|searchTerm|namePrefix|term|q)\b|\b(searchTerm|namePrefix)\??:|\bsearch\??: string/

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return /node_modules|dist|__tests__/.test(e.name) ? [] : files(join(dir, e.name))
    return /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [join(dir, e.name)] : []
  })
const sources = ['apps', 'packages'].flatMap((top) =>
  readdirSync(join(ROOT, top), { withFileTypes: true }).flatMap((p) => {
    try {
      return files(join(ROOT, top, p.name, 'src'))
    } catch {
      return []
    }
  }),
)

it('no read sends typed words to the server without the shared pause', () => {
  const around = sources.filter((file) => {
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    return QUERY_HOOK.test(code) && TYPED_WORDS.test(code) && !/useSettled(Term|Query)\(/.test(code)
  })
  expect(around.map((f) => relative(ROOT, f)).filter((f) => !ALLOWED[f])).toEqual([])
})
