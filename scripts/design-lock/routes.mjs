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
 * match any name). A place with status "decided" (drawn and settled by the team, not yet approved)
 * passes only while its route is built under a switch that is off unless set:
 * `import.meta.env.PUBLIC_X === 'on' ? [createRoute(...)] : []`, directly or through a const that
 * is null otherwise. Taking the switch away makes the route new again. What a deployment sets the
 * variable to is outside this check. Anything else fails with "no approved screen: send to design". /dev/ pages
 * are dev-only and exempt. In-page tabs, sheets and steps can't be read reliably from code, so
 * the structural parity check catches those instead.
 *
 * Routes are declared only in the four routers, each with a literal path or a const naming one.
 * A route factory (createRoute, createRootRoute and their kin, under any name an import, a
 * namespace or a const gives them) anywhere else, or a route whose path the check can't read (a
 * helper's parameter, a template, options spread in or passed whole, no path and no layout id),
 * fails at HEAD: a route the check can't read is a route it can't hold. The one exception is a
 * redirect: no component and a beforeLoad, as the shell's legacyRoute helper declares them.
 *
 * places.json is part of the private approved design: it comes from the folder that
 * scripts/design-lock/lock.mjs fetch writes (DESIGN_LOCKED_DIR, default /tmp/design-locked), or
 * --places. The fast PR gate has no design checkout: it matches routes against `routes` in
 * design.lock.json, the sha256 of each approved route, which v2.mjs builds from the pinned
 * places.json and lock.mjs check holds to it wherever the design is there. With neither, every
 * new route fails: nothing is approved yet.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

/** The tree under test: this repository, or the one gate.mjs --app names (read as data). */
const ROOT = resolve(process.env.DESIGN_GATE_APP ?? fileURLToPath(new URL('../..', import.meta.url)))
export const ROUTERS = ['shell', 'academics', 'finance', 'people'].map((app) => `apps/${app}/src/router.tsx`)

const objProp = (obj, name) => obj.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === name)?.initializer
const FACTORY = /^create(Root|File|LazyFile|Lazy)?Route(WithContext)?$/
const ROUTER = /^create(Remote)?Router$/

/**
 * What each local name calls: an import (`createRoute as cr`), a namespace (`R.createRoute`) or a
 * const (`const cr = createRoute`, `const { createRoute: cr } = R`) all resolve to the factory.
 */
function factories(sf) {
  const names = new Map()
  const spaces = new Set()
  const resolveName = (expr) => {
    if (ts.isIdentifier(expr)) return names.get(expr.text) ?? (FACTORY.test(expr.text) || ROUTER.test(expr.text) ? expr.text : null)
    if (ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression) && spaces.has(expr.expression.text)) return expr.name.text
    return null
  }
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && node.importClause) {
      const b = node.importClause.namedBindings
      if (b && ts.isNamespaceImport(b)) spaces.add(b.name.text)
      if (b && ts.isNamedImports(b)) for (const el of b.elements) names.set(el.name.text, (el.propertyName ?? el.name).text)
    }
    if (ts.isVariableDeclaration(node) && node.initializer) {
      if (ts.isIdentifier(node.name)) {
        const target = resolveName(node.initializer)
        if (target) names.set(node.name.text, target)
        else if (ts.isIdentifier(node.initializer) && spaces.has(node.initializer.text)) spaces.add(node.name.text)
      } else if (ts.isObjectBindingPattern(node.name) && ts.isIdentifier(node.initializer) && spaces.has(node.initializer.text)) {
        for (const el of node.name.elements) if (ts.isIdentifier(el.name)) names.set(el.name.text, (el.propertyName ?? el.name).getText())
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  const called = (node) => (ts.isCallExpression(node) ? resolveName(node.expression) : null)
  return { called, mentions: [...names.values()].some((n) => FACTORY.test(n)) || sf.text.split(/\W+/).some((w) => FACTORY.test(w)) }
}

/** Every route path one router file declares, full from the app's root. */
export function routesOf(file, src) {
  return [...new Set(routeEntries(file, src).map((r) => r.route))].sort()
}

/**
 * `placePage('<place>', Before)` (components/layout/PlacePage): the route draws Before, or the place's
 * v2 page (pages/v2/<place>/index.tsx) once it is built for the signed-in role.
 */
const isPlacePage = (expr) => !!expr && ts.isCallExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === 'placePage'
function placed(expr) {
  if (!isPlacePage(expr)) return null
  const [place, before] = expr.arguments
  return { place: place && ts.isStringLiteralLike(place) ? place.text : null, before: before && ts.isIdentifier(before) ? before.text : null }
}

/** The routes of one router file that no build has unless a switch is turned on. */
export function offRoutes(file, src) {
  const entries = routeEntries(file, src)
  const open = new Set(entries.filter((r) => !r.switched).map((r) => shape(r.route)))
  return entries.filter((r) => r.switched && !open.has(shape(r.route))).map((r) => shape(r.route))
}

/** Each route one router file declares: its full path, the identifier its `component` names, and its place when placePage draws it. */
export function routeEntries(file, src) {
  return readRouter(file, src).entries
}

/** Routes in one router file the check can't read: a path it can't resolve, on anything but a redirect. */
export function unreadable(file, src) {
  return readRouter(file, src).unreadable
}

const sourceFile = (file, src) => ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

/** Files outside the four routers that declare a route or reach a route factory. `files` maps a path to its source. */
export function strayRoutes(files) {
  return Object.entries(files)
    .filter(([f, src]) => !ROUTERS.includes(f) && /^(apps|packages)\/[^/]+\/src\/.*\.[cm]?[jt]sx?$/.test(f) && !/\.(test|spec|stories)\.[cm]?[jt]sx?$|\/__tests__\//.test(f) && /Route/.test(src) && factories(sourceFile(f, src)).mentions)
    .map(([f]) => f)
}

/**
 * A route can reach placePage through its router's own names: `const Page = placePage(...)`, or a function there that
 * draws `<Page />` (for a redirect first), maybe inside `Object.assign(Function, { preload })`. Returns what a
 * `component` expression draws, so such a route still counts as the place's page.
 */
function drawnBy(sf) {
  const consts = new Map()
  const functions = new Map()
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name) functions.set(st.name.text, st)
    if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && isPlacePage(d.initializer)) consts.set(d.name.text, d.initializer)
  }
  const tagged = (node) => {
    let found
    const visit = (n) => {
      if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && consts.has(n.tagName.getText())) found ??= consts.get(n.tagName.getText())
      ts.forEachChild(n, visit)
    }
    visit(node)
    return found
  }
  return (expr) => {
    const inner = expr && ts.isCallExpression(expr) && expr.expression.getText() === 'Object.assign' ? expr.arguments[0] : expr
    if (!inner || !ts.isIdentifier(inner)) return expr
    return consts.get(inner.text) ?? (functions.has(inner.text) ? tagged(functions.get(inner.text)) : undefined) ?? inner
  }
}

const unwrap = (node) => {
  let n = node
  while (n && ts.isParenthesizedExpression(n)) n = n.expression
  return n
}

/** `import.meta.env.PUBLIC_X === 'on'`: false in any build that doesn't ask for it. */
function isEnvOn(node) {
  const n = unwrap(node)
  return !!n && ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken && /^import\.meta\.env\.PUBLIC_[A-Z0-9_]+$/.test(n.left.getText()) && ts.isStringLiteralLike(n.right) && n.right.text === 'on'
}

/** Whether a node is built only in the "on" branch of such a switch, given the file's switched consts. */
function underSwitch(node, switches) {
  for (let n = node; n.parent; n = n.parent) {
    const up = n.parent
    if (ts.isConditionalExpression(up) && up.whenTrue === n && (isEnvOn(up.condition) || (ts.isIdentifier(up.condition) && switches.has(up.condition.text)))) return true
  }
  return false
}

function readRouter(file, src) {
  const sf = sourceFile(file, src)
  const { called } = factories(sf)
  const drawn = drawnBy(sf)
  const consts = new Map()
  /** Consts that are null unless their switch is on. */
  const switches = new Set()
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue
    for (const d of st.declarationList.declarations) {
      const value = unwrap(d.initializer)
      if (ts.isIdentifier(d.name) && value && ts.isConditionalExpression(value) && isEnvOn(value.condition) && value.whenFalse.kind === ts.SyntaxKind.NullKeyword) switches.add(d.name.text)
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
  const at = (node) => `${file}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`
  const visit = (node) => {
    const name = called(node)
    if (name && FACTORY.test(name) && name !== 'createRootRoute') {
      const opts = node.arguments[0]
      if (!opts || !ts.isObjectLiteralExpression(opts)) {
        unread.push(`${at(node)} ${name}(${opts ? opts.getText() : ''}) has no options object`)
      } else {
        const path = objProp(opts, 'path') ?? opts.properties.find((p) => ts.isShorthandPropertyAssignment(p) && p.name.text === 'path')?.name
        const parent = objProp(opts, 'getParentRoute')
        const component = drawn(objProp(opts, 'component'))
        const text = literal(path)
        const spread = opts.properties.find((p) => ts.isSpreadAssignment(p))
        const redirect = !spread && !component && opts.properties.some((p) => p.name?.getText() === 'beforeLoad')
        if (spread) unread.push(`${at(node)} options spread ${spread.getText()}`)
        else if (isPlacePage(component) && !(placed(component)?.place && placed(component)?.before)) unread.push(`${at(node)} component ${component.getText()}: placePage takes a place name in quotes and a page identifier`)
        else if (path && text == null && !redirect) unread.push(`${at(node)} path ${path.getText()}`)
        else if (!path && !objProp(opts, 'id') && !redirect) unread.push(`${at(node)} has no path`)
        const route = {
          path: text ?? '',
          component: component && ts.isIdentifier(component) ? component.text : placed(component)?.before ?? null,
          place: placed(component)?.place ?? null,
          wrapper: isPlacePage(component) ? 'placePage' : null,
          parent: parent && ts.isArrowFunction(parent) && ts.isIdentifier(parent.body) ? parent.body.text : null,
          root: false,
          switched: underSwitch(node, switches),
        }
        all.push(route)
        if (ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)) named.set(node.parent.name.text, route)
      }
    }
    if (name === 'createRootRoute') {
      const route = { path: '', component: null, parent: null, root: true }
      all.push(route)
      if (ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)) named.set(node.parent.name.text, route)
    }
    if (name && ROUTER.test(name) && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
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
  const entries = all.filter((r) => !r.root && r.path).map((r) => ({ route: `${basepath}${full(r)}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1'), component: r.component, place: r.place, wrapper: r.wrapper, ...(r.switched ? { switched: true } : {}) }))
  return { entries, unreadable: unread }
}

/** Path params match whatever they are called: /staff/$staffId and /staff/$id are one route. */
export const shape = (route) => route.replace(/\$[A-Za-z_]\w*/g, '$').replace(/(.)\/$/, '$1')

function withStatus(places, status) {
  const pages = (places.places ?? []).filter((p) => p.status === status && p.route).map((p) => p.route)
  // A view can name its own address (the shared kits have no status of their own, only their views).
  const views = [...(places.places ?? []), ...(places.kits ?? [])]
    .filter((p) => (p.status ?? status) === status)
    .flatMap((p) => (p.views ?? []).filter((v) => v.status === status && v.route).map((v) => v.route))
  return new Set([...pages, ...views].map((route) => shape(route.split('?')[0])))
}
export const approvedRoutes = (places) => withStatus(places, 'approved')
export const decidedRoutes = (places) => withStatus(places, 'decided')

export const routeHash = (route) => createHash('sha256').update(shape(route)).digest('hex')

/** What design.lock.json's `routes` holds for one places.json. */
export const lockedRoutes = (places) => [...approvedRoutes(places)].map(routeHash).sort()
export const lockedDecidedRoutes = (places) => [...decidedRoutes(places)].map(routeHash).sort()

/** approvedRoutes as the lock holds them, for a checkout with no places.json. */
export function routesInLock(lock, key = 'routes') {
  const hashes = new Set(lock[key] ?? [])
  return { size: hashes.size, has: (route) => hashes.has(routeHash(route)) }
}

/**
 * The routes that are new or changed at HEAD and have no approved place. `off` and `baseOff` are the
 * routes behind a switch at HEAD and at the base; a `decided` place passes only among `off`.
 */
export function unapproved(head, base, approved, { decided = new Set(), off = new Set(), baseOff = new Set() } = {}) {
  const before = new Set(base.map(shape))
  return head.filter((r) => {
    const at = shape(r)
    const switchedOn = baseOff.has(at) && !off.has(at)
    if ((before.has(at) && !switchedOn) || /^\/dev(\/|$)/.test(r) || approved.has(at)) return false
    return !(off.has(at) && decided.has(at))
  })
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
  const atBase = ROUTERS.flatMap((f) => {
    try {
      return [[f, git('show', `${mergeBase}:${f}`)]]
    } catch {
      return []
    }
  })
  const baseRoutes = atBase.flatMap(([f, src]) => routesOf(f, src))
  const baseOff = new Set(atBase.flatMap(([f, src]) => offRoutes(f, src)))
  const off = new Set(ROUTERS.flatMap((f) => (existsSync(join(ROOT, f)) ? offRoutes(f, readFileSync(join(ROOT, f), 'utf8')) : [])))
  const placesFile = opt('--places', join(process.env.DESIGN_LOCKED_DIR ?? '/tmp/design-locked', 'places/places.json'))
  const lockFile = process.env.DESIGN_LOCK_FILE ?? join(ROOT, 'design.lock.json')
  const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
  const approved = existsSync(placesFile) ? approvedRoutes(readJson(placesFile)) : routesInLock(existsSync(lockFile) ? readJson(lockFile) : {})
  const decided = existsSync(placesFile) ? decidedRoutes(readJson(placesFile)) : routesInLock(existsSync(lockFile) ? readJson(lockFile) : {}, 'decidedRoutes')
  const bad = unapproved(headRoutes, baseRoutes, approved, { decided, off, baseOff })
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
    for (const r of bad) console.error(`  ${r}  ${decided.has(shape(r)) ? 'decided, not approved: build it behind a switch that is off' : 'no approved screen: send to design'}`)
    return 1
  }
  console.log(`routes: ${headRoutes.length} routes, ${added} new or changed since ${baseRef}, each an approved place`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main())
