import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

// Only the design gate's Playwright loader reads this file. It refuses a name imported twice, which vitest
// accepts, so a bad merge showed on every pull request's design-gate and in no fast check.
describe('sample-school-scenarios', () => {
  it('imports no name twice', () => {
    const file = join(__dirname, 'sample-school-scenarios.ts')
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
    const names = source.statements.filter(ts.isImportDeclaration).flatMap((s) => {
      const bound = s.importClause?.namedBindings
      return bound && ts.isNamedImports(bound) ? bound.elements.map((e) => e.name.text) : []
    })
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([])
  })
})
