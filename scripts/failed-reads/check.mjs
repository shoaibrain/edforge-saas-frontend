/**
 * Fails when a new read is added whose failure nothing looks at: a failed or
 * refused read would then draw as empty, zero or "none".
 *
 *   node scripts/failed-reads/check.mjs            # check
 *   node scripts/failed-reads/check.mjs --update   # drop entries that are fixed
 *
 * A read is any `use…()` call whose type is a query result (data, isError,
 * refetch), however the hook is named. It passes when the caller reads `error`,
 * `isError`, `isLoadingError` or `status`, or hands the whole result on. Show
 * the failure with `ReadState` or `ErrorState` from @edforge/ui.
 *
 * reads-open.json lists the reads that were already like this. It may only
 * shrink: --update removes, never adds. Workspace packages must be built first.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(import.meta.dirname, '../..')
const OPEN = join(import.meta.dirname, 'reads-open.json')
const FAILURE = new Set(['error', 'isError', 'isLoadingError', 'status'])

/** Whether the property read off a query result says it failed. */
const tellsFailure = (name) => Boolean(name) && FAILURE.has(name)

function isQueryResult(type) {
  return ['data', 'isError', 'refetch'].every((name) => type.getProperty(name))
}

const outer = (node) => {
  let n = node
  while (ts.isParenthesizedExpression(n.parent) || ts.isAsExpression(n.parent) || ts.isNonNullExpression(n.parent)) n = n.parent
  return n
}

/** `const q = useX()`: looked at if any use of `q` reads a failure or passes `q` on whole. */
function followed(declaration, checker, source) {
  const symbol = checker.getSymbolAtLocation(declaration.name)
  let looked = false
  const visit = (node) => {
    if (looked) return
    if (ts.isIdentifier(node) && node !== declaration.name) {
      const found = ts.isShorthandPropertyAssignment(node.parent) ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node)
      if (found === symbol) {
        const use = outer(node)
        const parent = use.parent
        if (ts.isPropertyAccessExpression(parent) && parent.expression === use) looked = tellsFailure(parent.name.text)
        else if (ts.isVariableDeclaration(parent) && ts.isObjectBindingPattern(parent.name)) looked = bindsFailure(parent.name)
        // Listed as a hook dependency is not a use of the result.
        else if (!(ts.isArrayLiteralExpression(parent) && ts.isCallExpression(parent.parent) && /^use[A-Z]/.test(parent.parent.expression.getText()))) looked = true
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return looked
}

const bindsFailure = (pattern) =>
  pattern.elements.some((e) => e.dotDotDotToken || tellsFailure((e.propertyName ?? e.name).getText()))

function looksAtFailure(call, checker, source) {
  const node = outer(call)
  const parent = node.parent
  if (ts.isPropertyAccessExpression(parent)) return tellsFailure(parent.name.text)
  if (ts.isVariableDeclaration(parent)) {
    if (ts.isObjectBindingPattern(parent.name)) return bindsFailure(parent.name)
    if (ts.isIdentifier(parent.name)) return followed(parent, checker, source)
  }
  // Returned, passed on, or called for the cache alone: the caller is judged, or there is nothing to draw.
  return true
}

function scan(dir, seen, found) {
  const config = ts.getParsedCommandLineOfConfigFile(join(dir, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })
  const program = ts.createProgram(config.fileNames, { ...config.options, noEmit: true })
  const checker = program.getTypeChecker()
  for (const source of program.getSourceFiles()) {
    const full = source.fileName
    if (!full.startsWith(join(dir, 'src/')) || /__tests__|\.test\.|\.stories\.|\/mocks?\//.test(full) || seen.has(full)) continue
    seen.add(full)
    const file = relative(ROOT, full)
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const name = ts.isIdentifier(node.expression) ? node.expression.text : ''
        if (/^use[A-Z]/.test(name) && isQueryResult(checker.getTypeAtLocation(node)) && !looksAtFailure(node, checker, source)) {
          found.push({ key: `${file} ${name}`, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 })
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
}

const seen = new Set()
const found = []
for (const top of ['apps', 'packages']) {
  for (const name of readdirSync(join(ROOT, top))) {
    const dir = join(ROOT, top, name)
    if (existsSync(join(dir, 'tsconfig.json')) && existsSync(join(dir, 'src'))) scan(dir, seen, found)
  }
}

const now = found.reduce((all, f) => ({ ...all, [f.key]: (all[f.key] ?? 0) + 1 }), {})
const write = (list) => writeFileSync(OPEN, JSON.stringify(Object.fromEntries(Object.entries(list).sort(([a], [b]) => a.localeCompare(b))), null, 2) + '\n')
const total = (list) => Object.values(list).reduce((a, b) => a + b, 0)

if (!existsSync(OPEN)) {
  // First run only: there is no list to hold the reads against.
  write(now)
  console.log(`failed reads: wrote ${total(now)} to ${relative(ROOT, OPEN)}`)
  process.exit(0)
}

const open = JSON.parse(readFileSync(OPEN, 'utf8'))
const added = Object.keys(now).filter((key) => now[key] > (open[key] ?? 0))
const fixed = Object.keys(open).filter((key) => open[key] > (now[key] ?? 0))

if (process.argv.includes('--update')) {
  write(Object.fromEntries(Object.entries(open).map(([key, n]) => [key, Math.min(n, now[key] ?? 0)]).filter(([, n]) => n > 0)))
}

console.log(`failed reads: ${total(now)} read(s) whose failure nothing looks at (listed in ${relative(ROOT, OPEN)})`)
if (fixed.length && !process.argv.includes('--update')) console.log(`  ${fixed.length} listed entr(ies) are fixed: run with --update and commit the list`)
if (added.length) {
  for (const key of added) console.error(`✗ a failed read draws as nothing (line ${found.filter((f) => f.key === key).map((f) => f.line).join(', ')}): ${key}`)
  console.error('\nCheck the read\'s error and show it (ReadState or ErrorState from @edforge/ui). The list in reads-open.json never grows.')
  process.exit(1)
}
console.log('✓ no new read that hides a failure')
