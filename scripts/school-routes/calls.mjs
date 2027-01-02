/**
 * Reads every API call in the apps and packages and fails when one can reach a
 * server route that needs a school without naming it. Uses the same generated
 * route list as the test check (test-utils/mocks/school-routes.json), and needs
 * no test to make the call.
 *
 *   node scripts/school-routes/calls.mjs            # check
 *   node scripts/school-routes/calls.mjs --update   # drop entries that are fixed
 *
 * calls-open.json lists the calls that are known to name no school, or that
 * can't be judged from the source. It may only shrink: --update removes, never
 * adds. Workspace packages must be built first (types are read through them).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(import.meta.dirname, '../..')
const OPEN = join(import.meta.dirname, 'calls-open.json')

const routes = JSON.parse(readFileSync(join(ROOT, 'test-utils/mocks/school-routes.json'), 'utf8')).routes.map((line) => {
  const [method, pattern, where] = line.split(' ')
  const parts = pattern.split('/').slice(1)
  return { method, pattern, parts, where, rank: parts.map((p) => (p.startsWith(':') ? '0' : '1')).join('') }
})

/** The request helpers, by name. `raw` calls on an axios instance take a config where the helpers take params. */
const HELPERS = { apiGet: 'GET', apiPost: 'POST', apiPostWithStatus: 'POST', apiPut: 'PUT', apiPatch: 'PATCH', apiDelete: 'DELETE' }
const SHORT = { get: 'GET', post: 'POST', put: 'PUT', patch: 'PATCH', del: 'DELETE', delete: 'DELETE' }
const CLIENT = /(^|\.)(api|apiClient|client|http)$/i
/** A value the source doesn't spell out, kept in the path as its own marker. */
const HOLE = /«[^»]*»/g
const GATE = /(!!\s*|Boolean\()[\w.?]*[sS]chool(Id)?\b|[\w.?]*[sS]choolId\s*!==?\s*(''|undefined|null)/

function callee(node) {
  const e = node.expression
  if (ts.isIdentifier(e)) return { method: HELPERS[e.text] ?? (Object.hasOwn(SHORT, e.text) ? SHORT[e.text] : undefined), raw: false, helper: e.text in HELPERS }
  if (ts.isPropertyAccessExpression(e) && CLIENT.test(e.expression.getText())) return { method: SHORT[e.name.text], raw: true, helper: false }
  return {}
}

function scan(dir, seen, found) {
  const config = ts.getParsedCommandLineOfConfigFile(join(dir, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })
  const program = ts.createProgram(config.fileNames, { ...config.options, noEmit: true })
  const checker = program.getTypeChecker()
  const env = []

  /** The body of a one-expression path builder, so `recordPath(id)` reads as what it returns. */
  const builder = (declaration) => {
    let fn = declaration && ts.isVariableDeclaration(declaration) ? declaration.initializer : declaration
    if (!fn || !(ts.isArrowFunction(fn) || ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn)) || !fn.body) return undefined
    let body = fn.body
    if (ts.isBlock(body)) {
      const returns = body.statements.filter(ts.isReturnStatement)
      body = returns.length === 1 ? returns[0].expression : undefined
    }
    return body && { fn, body }
  }

  const text = (node, depth = 0) => {
    const hole = () => `«${node.getText()}»`
    if (depth > 8) return hole()
    if (ts.isStringLiteralLike(node)) return node.text
    if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((s) => text(s.expression, depth + 1) + s.literal.text).join('')
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) return text(node.left, depth + 1) + text(node.right, depth + 1)
    if (ts.isParenthesizedExpression(node)) return text(node.expression, depth + 1)
    if (ts.isConditionalExpression(node)) {
      const [a, b] = [text(node.whenTrue, depth + 1), text(node.whenFalse, depth + 1)]
      return a.length >= b.length ? a : b
    }
    if (ts.isIdentifier(node)) for (let i = env.length - 1; i >= 0; i--) if (env[i].has(node.text)) return env[i].get(node.text)
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      let symbol = checker.getSymbolAtLocation(node.expression)
      if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
      const built = builder(symbol?.valueDeclaration)
      if (built) {
        env.push(new Map(built.fn.parameters.map((p, i) => [p.name.getText(), node.arguments[i] ? text(node.arguments[i], depth + 1) : ''])))
        const result = text(built.body, depth + 1)
        env.pop()
        return result
      }
    }
    const type = checker.getTypeAtLocation(node)
    if (type.isStringLiteral()) return type.value
    if (depth < 4 && ts.isIdentifier(node)) {
      const declared = checker.getSymbolAtLocation(node)?.valueDeclaration
      const value = declared && ts.isVariableDeclaration(declared) ? declared.initializer : undefined
      if (value && (ts.isTemplateExpression(value) || ts.isStringLiteralLike(value))) return text(value, depth + 1)
    }
    return hole()
  }

  const mayBeMissing = (type) => Boolean(type.flags & ts.TypeFlags.Undefined) || (type.isUnion() && type.types.some((t) => t.flags & ts.TypeFlags.Undefined))

  /** Whether the value handed over carries a school: 'always', 'maybe', 'never', or 'open' when its type says nothing. */
  const schoolIn = (node) => {
    if (ts.isObjectLiteralExpression(node)) {
      let best = 'never'
      for (const property of node.properties) {
        if (ts.isSpreadAssignment(property)) {
          const spread = schoolIn(property.expression)
          if (spread === 'always') return spread
          if (spread !== 'never') best = spread
        } else if (property.name?.getText() === 'schoolId') {
          const value = ts.isShorthandPropertyAssignment(property) ? property.name : property.initializer
          return mayBeMissing(checker.getTypeAtLocation(value)) ? 'maybe' : 'always'
        }
      }
      return best
    }
    if (ts.isConditionalExpression(node)) {
      const [a, b] = [schoolIn(node.whenTrue), schoolIn(node.whenFalse)]
      return a === b ? a : 'maybe'
    }
    // `...(schoolId && { schoolId })`
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      return schoolIn(node.right) === 'never' ? 'never' : 'maybe'
    }
    const type = checker.getTypeAtLocation(node)
    if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return 'open'
    const present = checker.getNonNullableType(type)
    const property = present.getProperty('schoolId')
    if (property) {
      const optional = property.flags & ts.SymbolFlags.Optional || mayBeMissing(checker.getTypeOfSymbolAtLocation(property, node))
      return optional || present !== type ? 'maybe' : 'always'
    }
    return present.getStringIndexType() || /URLSearchParams|FormData/.test(checker.typeToString(present)) ? 'open' : 'never'
  }

  /** A read that waits for the school: `ready: !!schoolId`, `enabled: !!schoolId`. */
  const waitsForSchool = (node) => {
    for (let up = node.parent; up && !ts.isSourceFile(up); up = up.parent) {
      if (!ts.isObjectLiteralExpression(up)) continue
      const gate = up.properties.find((p) => ['ready', 'enabled'].includes(p.name?.getText()))
      if (gate && GATE.test(gate.getText())) return true
    }
    return false
  }

  const judge = (node, { method, raw }, url, file) => {
    let [path, ...rest] = url.split('?')
    let query = rest.join('?')
    let built = ''
    // A value glued to the last segment is a query string built elsewhere.
    const glued = path.match(/^(.*[^/])(«[^»]*»)$/)
    if (glued) [, path, built] = glued
    const parts = path.replace(HOLE, ':x').replace(/^\/api(?=\/)/, '').split('/').filter(Boolean)
    const route = routes
      .filter((r) => r.method === method && r.parts.length === parts.length && r.parts.every((p, i) => p.startsWith(':') || p === parts[i]))
      .sort((a, b) => b.rank.localeCompare(a.rank))[0]
    // A route the list doesn't have yet still names its school when the path does.
    if (!route) return parts[parts.indexOf('schools') + 1] === ':x' && parts.includes('schools') ? 'named' : 'unjudged'
    if (!route.where || route.where === 'path') return 'named'

    const [, first, second] = node.arguments
    const member = (object, name) => {
      const property = ts.isObjectLiteralExpression(object) ? object.properties.find((p) => p.name?.getText() === name) : undefined
      return property && (ts.isShorthandPropertyAssignment(property) ? property.name : property.initializer)
    }
    const inQuery = []
    const inBody = []
    const fromConfig = (value) => {
      if (!value) return
      if (!ts.isObjectLiteralExpression(value)) return void inQuery.push(value)
      inQuery.push(member(value, 'params'))
      inBody.push(member(value, 'data'))
    }
    if (method === 'GET') {
      if (raw) fromConfig(first)
      else inQuery.push(first)
    }
    // The academics helper takes a delete's body where the shared one takes a config.
    else if (method === 'DELETE') {
      if (!raw && file.startsWith('apps/academics/')) inBody.push(first)
      else fromConfig(first)
    }
    else {
      inBody.push(first)
      fromConfig(second)
    }

    const states = /schoolId=/.test(query + built) ? ['always'] : []
    states.push(...inQuery.filter(Boolean).map(schoolIn))
    if (route.where === 'query-or-body') states.push(...inBody.filter(Boolean).map(schoolIn))
    if (states.includes('always')) return 'named'
    if ((states.includes('maybe') || states.includes('open') || query.includes('«') || built) && waitsForSchool(node)) return 'named'
    if (states.includes('maybe') || states.includes('open') || query.includes('«') || built) return 'unjudged'
    return 'missing'
  }

  for (const source of program.getSourceFiles()) {
    const full = source.fileName
    if (!full.startsWith(join(dir, 'src/')) || /__tests__|\.test\.|\.stories\.|\/mocks?\//.test(full) || seen.has(full)) continue
    seen.add(full)
    const file = relative(ROOT, full)
    const visit = (node) => {
      if (ts.isCallExpression(node) && node.arguments.length) {
        const call = callee(node)
        const url = call.method ? text(node.arguments[0]) : ''
        if (url.startsWith('/') || (url.startsWith('«') && call.helper)) {
          const verdict = judge(node, call, url, file)
          const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1
          if (verdict !== 'named') found.push({ verdict, line, key: `${call.method} ${file} ${url.replace(HOLE, '·')}` })
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
}

const workspaces = ['apps', 'packages']
  .flatMap((top) => readdirSync(join(ROOT, top)).map((name) => join(ROOT, top, name)))
  .filter((dir) => existsSync(join(dir, 'tsconfig.json')) && existsSync(join(dir, 'src')))

const found = []
const seen = new Set()
for (const dir of workspaces) scan(dir, seen, found)

const open = existsSync(OPEN) ? JSON.parse(readFileSync(OPEN, 'utf8')) : null
const count = (verdict) => found.filter((f) => f.verdict === verdict).reduce((all, f) => ({ ...all, [f.key]: (all[f.key] ?? 0) + 1 }), {})
const now = { missing: count('missing'), unjudged: count('unjudged') }
const sorted = (entries) => Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)))
const write = (lists) => writeFileSync(OPEN, JSON.stringify({ missing: sorted(lists.missing), unjudged: sorted(lists.unjudged) }, null, 2) + '\n')
const total = (entries) => Object.values(entries).reduce((a, b) => a + b, 0)

if (!open) {
  // First run only: there is no list to hold the calls against.
  write(now)
  console.log(`school calls: wrote ${total(now.missing)} missing and ${total(now.unjudged)} unjudged to ${relative(ROOT, OPEN)}`)
  process.exit(0)
}

const added = []
const fixed = []
for (const verdict of ['missing', 'unjudged']) {
  for (const [key, n] of Object.entries(now[verdict])) if (n > (open[verdict][key] ?? 0)) added.push({ verdict, key })
  for (const [key, n] of Object.entries(open[verdict])) if (n > (now[verdict][key] ?? 0)) fixed.push({ verdict, key })
}

if (process.argv.includes('--update')) {
  const kept = (verdict) =>
    Object.fromEntries(Object.entries(open[verdict]).map(([key, n]) => [key, Math.min(n, now[verdict][key] ?? 0)]).filter(([, n]) => n > 0))
  write({ missing: kept('missing'), unjudged: kept('unjudged') })
}

console.log(`school calls: ${total(now.missing)} name no school, ${total(now.unjudged)} can't be judged from the source (listed in ${relative(ROOT, OPEN)})`)
if (fixed.length && !process.argv.includes('--update')) console.log(`  ${fixed.length} listed call(s) are fixed: run with --update and commit the list`)
if (added.length) {
  for (const { verdict, key } of added) {
    const at = found.filter((f) => f.verdict === verdict && f.key === key).map((f) => f.line)
    console.error(`✗ ${verdict === 'missing' ? 'names no school' : 'school can’t be judged'} (line ${at.join(', ')}): ${key}`)
  }
  console.error('\nPass the school the server checks (query, body or path). The list in calls-open.json never grows.')
  process.exit(1)
}
console.log('✓ no new call without a school')
