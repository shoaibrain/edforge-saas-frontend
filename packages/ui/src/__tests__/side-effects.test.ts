/**
 * package.json says these modules can be dropped when nothing they export is used. A module that
 * does something just by being imported would be lost silently, so each one must be listed there.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'

const SRC = resolve(__dirname, '..')

/** Imports run for their effect, and top-level code that touches something the file doesn't declare. */
function effects(file: string, code: string): string[] {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true)
  const own = new Set<string>()
  for (const s of source.statements) {
    if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) && s.name) own.add(s.name.text)
    if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) own.add(d.name.getText())
  }
  const root = (e: ts.Expression): string =>
    ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e) || ts.isCallExpression(e) ? root(e.expression) : e.getText()
  return source.statements
    .filter((s) => {
      if (ts.isImportDeclaration(s)) return !s.importClause
      if (ts.isExpressionStatement(s)) {
        const e = s.expression
        if (ts.isStringLiteral(e)) return false
        return !own.has(root(ts.isBinaryExpression(e) ? e.left : e))
      }
      return ts.isIfStatement(s) || ts.isForStatement(s) || ts.isForOfStatement(s) || ts.isForInStatement(s) || ts.isWhileStatement(s)
    })
    .map((s) => s.getText().split('\n')[0])
}

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name === '__tests__' ? [] : files(join(dir, e.name))
    return /\.tsx?$/.test(e.name) && !/\.(test|spec)\./.test(e.name) ? [join(dir, e.name)] : []
  })

describe('@edforge/ui side effects', () => {
  it('sees an import or a call that acts on something else', () => {
    expect(effects('a.ts', "import './sprite'\nregisterElsewhere('x')\nwindow.x = 1")).toHaveLength(3)
    expect(effects('b.ts', "function add() {}\nadd()\nconst Table = {}\nTable.Row = 1\nimport x from './x'")).toEqual([])
  })

  it('every module that acts on import is listed in package.json', () => {
    const listed = (file: string) => pkg.sideEffects.some((p) => file.endsWith(p.replace('**/', '').replace(/^\*/, '')))
    const unlisted = files(SRC)
      .map((f) => ({ file: relative(SRC, f).replace(/\.tsx?$/, '.js'), found: effects(f, readFileSync(f, 'utf8')) }))
      .filter((m) => m.found.length && !listed(m.file))
    expect(unlisted).toEqual([])
  })
})
