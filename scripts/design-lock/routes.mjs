#!/usr/bin/env node
/**
 * No frame, no code, for routes (G-3).
 *
 *   node scripts/design-lock/routes.mjs [--base origin/uat] [--places <places.json>]
 *   node scripts/design-lock/routes.mjs --list            every route the app serves, one per line
 *
 * Reads every route the four routers declare (apps/<app>/src/router.tsx: each createRoute's
 * path joined through getParentRoute, under the module router's basepath) at HEAD and at the
 * merge-base with --base. A route that is new or changed since then must be an approved place:
 * a place with status "approved" in the locked places.json whose route matches (path params
 * match any name). Anything else fails with "no approved screen: send to design". /dev/ pages
 * are dev-only and exempt. In-page tabs, sheets and steps can't be read reliably from code, so
 * the structural parity check catches those instead.
 *
 * Routes are declared only in the four routers, each with a literal path or a const naming one.
 * A createRoute anywhere else, or one whose path is computed (a helper's parameter, a template),
 * fails at HEAD: a route the check can't read is a route it can't hold. The one exception is a
 * redirect: no component and a beforeLoad, as the shell's legacyRoute helper declares them.
 *
 * places.json is part of the private approved design: it comes from the folder that
 * scripts/design-lock/lock.mjs fetch writes (DESIGN_LOCKED_DIR, default /tmp/design-locked), or
 * --places. With no locked places every new route fails: nothing is approved yet.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

/** The tree under test: this repository, or the one gate.mjs --app names (read as data). */
const ROOT = resolve(process.env.DESIGN_GATE_APP ?? fileURLToPath(new URL('../..', import.meta.url)))
export const ROUTERS = ['shell', 'academics', 'finance', 'people'].map((app) => `apps/${app}/src/router.tsx`)

const objProp = (obj, name) => obj.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === name)?.initializer
const callName = (node) => (ts.isCallExpression(node) ? node.expression.getText().replace(/<.*$/, '') : '')

/** Every route path one router file declares, full from the app's root. */
export function routesOf(file, src) {
  return [...new Set(routeEntries(file, src).map((r) => r.route))].sort()
}

/** Each route one router file declares: its full path and the identifier its `component` names. */
export function routeEntries(file, src) {
  return readRouter(file, src).entries
}

/** Routes in one router file the check can't read: a computed path on anything but a redirect. */
export function unreadable(file, src) {
  return readRouter(file, src).unreadable
}

const ROUTE_CALL = /\bcreate(Root|File|LazyFile|Lazy)?Route(WithContext)?\s*(<[^>(]*>)?\s*\(/

/** Files outside the four routers that declare a route. `files` maps a path to its source. */
export function strayRoutes(files) {
  return Object.entries(files)
    .filter(([f, src]) => !ROUTERS.includes(f) && /^(apps|packages)\/[^/]+\/src\/.*\.[cm]?[jt]sx?$/.test(f) && !/\.(test|spec|stories)\.[cm]?[jt]sx?$|\/__tests__\//.test(f) && ROUTE_CALL.test(src))
    .map(([f]) => f)
}

function readRouter(file, src) {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const consts = new Map()
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue
    for (const d of st.declarationList.declarations) {
      let init = d.initializer
      while (init && (ts.isAsExpression(init) || ts.isSatisfiesExpression?.(init) || ts.isParenthesizedExpression(init))) init = init.expression
      if (ts.isIdentifier(d.name) && init && ts.isStringLiteralLike(init)) consts.set(d.name.text, init.text)
    }
  }
  const literal = (node) => (node && ts.isStringLiteralLike(node) ? node.text : node && ts.isIdentifier(node) && consts.has(node.text) ? consts.get(node.text) : null)
  const named = new Map()
  const all = []
  const unread = []
  let basepath = ''
  const visit = (node) => {
    const name = callName(node)
    if ((name === 'createRoute' || name === 'createRootRoute') && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
      const opts = node.arguments[0]
      const path = objProp(opts, 'path') ?? opts.properties.find((p) => ts.isShorthandPropertyAssignment(p) && p.name.text === 'path')?.name
      const parent = objProp(opts, 'getParentRoute')
      const component = objProp(opts, 'component')
      const text = literal(path)
      const redirect = !component && opts.properties.some((p) => p.name?.getText() === 'beforeLoad')
      if (path && text == null && !redirect) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart())
        unread.push(`${file}:${line + 1} path ${path.getText()}`)
      }
      const route = {
        path: text ?? '',
        component: component && ts.isIdentifier(component) ? component.text : null,
        parent: parent && ts.isArrowFunction(parent) && ts.isIdentifier(parent.body) ? parent.body.text : null,
        root: name === 'createRootRoute',
      }
      all.push(route)
      if (ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)) named.set(node.parent.name.text, route)
    }
    if (/^create(Remote)?Router$/.test(name) && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
      const b = objProp(node.arguments[0], 'basepath')
      if (b && ts.isStringLiteralLike(b)) basepath = b.text
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  const full = (route, depth = 0) => {
    if (route.root || depth > 20) return ''
    const up = route.parent ? named.get(route.parent) : null
    return `${up ? full(up, depth + 1) : ''}/${route.path.replace(/^\/|\/$/g, '')}`.replace(/\/+/g, '/')
  }
  const entries = all.filter((r) => !r.root && r.path).map((r) => ({ route: `${basepath}${full(r)}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1'), component: r.component }))
  return { entries, unreadable: unread }
}

/** Path params match whatever they are called: /staff/$staffId and /staff/$id are one route. */
export const shape = (route) => route.replace(/\$[A-Za-z_]\w*/g, '$').replace(/(.)\/$/, '$1')

export function approvedRoutes(places) {
  return new Set((places.places ?? []).filter((p) => p.status === 'approved' && p.route).map((p) => shape(p.route)))
}

/** The routes that are new or changed at HEAD and have no approved place. */
export function unapproved(head, base, approved) {
  const before = new Set(base.map(shape))
  return head.filter((r) => !before.has(shape(r)) && !/^\/dev(\/|$)/.test(r) && !approved.has(shape(r)))
}

function main() {
  const argv = process.argv.slice(2)
  const opt = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback)
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const headRoutes = ROUTERS.flatMap((f) => (existsSync(join(ROOT, f)) ? routesOf(f, readFileSync(join(ROOT, f), 'utf8')) : []))
  if (argv.includes('--list')) {
    console.log(headRoutes.join('\n'))
    return 0
  }
  const baseRef = opt('--base', 'origin/uat')
  let mergeBase
  try {
    mergeBase = git('merge-base', 'HEAD', baseRef).trim()
  } catch {
    console.error(`routes: no merge-base with ${baseRef}; fetch it or pass --base`)
    return 2
  }
  const baseRoutes = ROUTERS.flatMap((f) => {
    try {
      return routesOf(f, git('show', `${mergeBase}:${f}`))
    } catch {
      return []
    }
  })
  const placesFile = opt('--places', join(process.env.DESIGN_LOCKED_DIR ?? '/tmp/design-locked', 'places/places.json'))
  const approved = existsSync(placesFile) ? approvedRoutes(JSON.parse(readFileSync(placesFile, 'utf8'))) : new Set()
  const bad = unapproved(headRoutes, baseRoutes, approved)
  const added = headRoutes.filter((r) => !new Set(baseRoutes.map(shape)).has(shape(r))).length
  const sources = Object.fromEntries(git('ls-files', '-co', '--exclude-standard', 'apps', 'packages').split('\n').filter((f) => f && existsSync(join(ROOT, f)) && /\.[cm]?[jt]sx?$/.test(f)).map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]))
  const stray = strayRoutes(sources)
  const hidden = ROUTERS.flatMap((f) => (existsSync(join(ROOT, f)) ? unreadable(f, readFileSync(join(ROOT, f), 'utf8')) : []))
  if (stray.length || hidden.length) {
    console.error(`routes: ${stray.length + hidden.length} route declaration(s) the check can't read; declare each route in its app's router.tsx with a literal path:`)
    for (const f of stray) console.error(`  ${f}  declares a route outside the four routers`)
    for (const h of hidden) console.error(`  ${h}  is computed`)
    return 1
  }
  if (bad.length) {
    console.error(`routes: ${bad.length} new or changed route(s) with no approved place${approved.size ? '' : ' (no places are locked yet)'}:`)
    for (const r of bad) console.error(`  ${r}  no approved screen: send to design`)
    return 1
  }
  console.log(`routes: ${headRoutes.length} routes, ${added} new or changed since ${baseRef}, each an approved place`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main())
