/**
 * Writes test-utils/mocks/school-routes.json: every route of the identity,
 * academics and finance services, and for those the server's PermissionGuard
 * covers, where a request names its school. Generated, never typed.
 *
 *   node scripts/school-routes/generate.mjs <path to an edforge checkout> [--check]
 *
 * --check fails when the committed list differs from that checkout's routes.
 */
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import ts from 'typescript'

const OUT = resolve(import.meta.dirname, '../../test-utils/mocks/school-routes.json')
const SERVICES = ['identity', 'academics', 'finance']
const VERBS = ['Get', 'Post', 'Put', 'Patch', 'Delete']

const [edforge, flag] = process.argv.slice(2)
if (!edforge) {
  console.error('usage: node scripts/school-routes/generate.mjs <edforge checkout> [--check]')
  process.exit(2)
}

const sources = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(join(dir, entry.name))
    return /(?<!\.spec|\.test|\.d)\.ts$/.test(entry.name) ? [join(dir, entry.name)] : []
  })

const decorators = (node) =>
  ((ts.canHaveDecorators(node) && ts.getDecorators(node)) || []).flatMap(({ expression }) =>
    ts.isCallExpression(expression) && ts.isIdentifier(expression.expression) ? [{ name: expression.expression.text, args: [...expression.arguments] }] : [],
  )
const text = (node) => (node && ts.isStringLiteralLike(node) ? node.text : '')

/** `{ resource, action }`, written at the decorator or in a constant of the same file. */
function permissionOf(decorator, constants) {
  let arg = decorator.args[0]
  if (arg && ts.isIdentifier(arg)) arg = constants.get(arg.text)
  while (arg && ts.isAsExpression(arg)) arg = arg.expression
  if (!arg || !ts.isObjectLiteralExpression(arg)) return { anySchool: false }
  return { anySchool: arg.properties.some((p) => p.name?.getText() === 'allowAnySchool' && p.initializer?.kind === ts.SyntaxKind.TrueKeyword) }
}

function routesOf(file) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const constants = new Map()
  const routes = []
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) constants.set(node.name.text, node.initializer)
    const controller = ts.isClassDeclaration(node) && decorators(node).find((d) => d.name === 'Controller')
    if (controller) {
      const onClass = decorators(node)
      for (const member of node.members.filter(ts.isMethodDeclaration)) {
        const own = decorators(member)
        const verb = own.find((d) => VERBS.includes(d.name))
        if (!verb) continue
        const all = [...onClass, ...own]
        const path = '/' + [text(controller.args[0]), text(verb.args[0])].join('/').split('/').filter(Boolean).join('/')
        const guarded = all.some((d) => d.name === 'UseGuards' && d.args.some((a) => a.getText() === 'PermissionGuard'))
        const required = own.find((d) => d.name === 'RequirePermission') ?? onClass.find((d) => d.name === 'RequirePermission')
        const method = verb.name.toUpperCase()
        let school
        if (guarded && required && !permissionOf(required, constants).anySchool) {
          // An optional one the handler names `_…` is never read: the guard is happy with the body.
          const fromQuery = member.parameters.some((p) => decorators(p).some((d) => d.name === 'Query' && text(d.args[0]) === 'schoolId') && !(p.questionToken && p.name.getText().startsWith('_')))
          // A handler that reads the query never sees a school sent only in the body.
          school = path.split('/').includes(':schoolId') ? 'path' : method === 'GET' || fromQuery ? 'query' : 'query-or-body'
        }
        routes.push(school ? `${method} ${path} ${school}` : `${method} ${path}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return routes
}

const routes = SERVICES.flatMap((service) => sources(join(edforge, 'server/application/microservices', service, 'src')).flatMap(routesOf))
const sorted = [...new Set(routes)].sort()

if (flag === '--check') {
  const committed = JSON.parse(readFileSync(OUT, 'utf8'))
  const added = sorted.filter((r) => !committed.routes.includes(r))
  const gone = committed.routes.filter((r) => !sorted.includes(r))
  for (const r of added) console.log(`+ ${r}`)
  for (const r of gone) console.log(`- ${r}`)
  console.log(added.length || gone.length ? `school-routes.json (${committed.serverSha}) is out of date` : 'school-routes.json matches')
  process.exit(added.length || gone.length ? 1 : 0)
}

const serverSha = process.env.SERVER_SHA || execFileSync('git', ['-C', edforge, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
writeFileSync(OUT, JSON.stringify({ serverSha, routes: sorted }, null, 1) + '\n')
console.log(`${sorted.length} routes, ${sorted.filter((r) => r.split(' ').length === 3).length} need a school → ${OUT}`)
