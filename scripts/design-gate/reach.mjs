#!/usr/bin/env node
/**
 * Which approved screens a change reaches (G-7), through the import graph.
 *
 *   node scripts/design-gate/reach.mjs [--base origin/uat]       the map.json captures to run, one per line
 *   node scripts/design-gate/reach.mjs --why <capture id>        the import chain from its page to a change
 *
 * Each map.json capture with a route is drawn by its route's component (apps/<app>/src/router.tsx),
 * inside its router's root layout and the shell's own layouts (the chrome). A capture is reached
 * when any of those files imports, at any depth, a file this branch changes. So a change to a
 * package, a layout kit, the table kit or the tokens reaches every page that draws it, not only
 * the routes the branch touches. Imports resolve relative paths, `@/` (the shell), workspace
 * packages through their package.json exports (dist/ read as src/) and CSS files.
 *
 * A change that alters rendering with no import edge reaches every capture: any package.json, the
 * lockfile and workspace files, tsconfig and turbo, and every app or package file outside src/
 * (build and postcss configs, theme token sources, public/, index.html), as well as fonts and
 * pictures under src/, which CSS reaches through url().
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { ROUTERS, routeEntries, shape } from '../design-lock/routes.mjs'
import { goldenKey } from '../design-lock/map-check.mjs'

/** The tree under test: this repository, or the one gate.mjs --app names (read as data). */
const ROOT = resolve(process.env.DESIGN_GATE_APP ?? fileURLToPath(new URL('../..', import.meta.url)))
const EXT = ['', '.ts', '.tsx', '.js', '.mjs', '.css', '/index.ts', '/index.tsx', '/index.js']
const rel = (p) => relative(ROOT, p).split('\\').join('/')

const packages = new Map()
for (const top of ['apps', 'packages']) {
  for (const name of readdirSync(join(ROOT, top))) {
    const pj = join(ROOT, top, name, 'package.json')
    if (existsSync(pj)) packages.set(JSON.parse(readFileSync(pj, 'utf8')).name, join(ROOT, top, name))
  }
}

const firstFile = (base) => EXT.map((e) => base + e).find((p) => existsSync(p) && statSync(p).isFile()) ?? null

/** A workspace package subpath to its source file: exports target, dist/ read as src/. */
function resolvePackage(spec) {
  const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]
  const dir = packages.get(name)
  if (!dir) return null
  const sub = '.' + spec.slice(name.length)
  const pj = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const pick = (t) => (typeof t === 'string' ? t : t && (t.import ?? t.default ?? t.types))
  let target = null
  for (const [key, val] of Object.entries(pj.exports ?? {})) {
    if (key === sub) target = pick(val)
    else if (key.endsWith('/*') && sub.startsWith(key.slice(0, -1))) target = pick(val)?.replace('*', sub.slice(key.length - 1))
    if (target) break
  }
  if (!target && sub === '.') target = pj.module ?? pj.main ?? './src/index'
  if (!target) target = `./src/${sub.slice(2)}`
  const src = target.replace(/^\.\/dist\//, './src/').replace(/\.d\.ts$|\.js$/, '')
  return firstFile(join(dir, src)) ?? firstFile(join(dir, 'src', sub.slice(2)))
}

export function resolveImport(from, spec) {
  if (spec.startsWith('.')) return firstFile(resolve(dirname(from), spec))
  if (spec.startsWith('@/')) return firstFile(join(ROOT, 'apps/shell/src', spec.slice(2)))
  return resolvePackage(spec)
}

const importsCache = new Map()
/** Every import, re-export and dynamic import() a file names, resolved to workspace files. */
export function importsOf(file) {
  if (importsCache.has(file)) return importsCache.get(file)
  const out = []
  importsCache.set(file, out)
  if (file.endsWith('.css')) {
    for (const m of readFileSync(file, 'utf8').matchAll(/@import\s+(?:url\()?['"]([^'"]+)['"]/g)) {
      const r = resolveImport(file, m[1])
      if (r) out.push(r)
    }
    return out
  }
  if (!/\.[cm]?[jt]sx?$/.test(file)) return out
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const add = (spec) => {
    const r = resolveImport(file, spec)
    if (r) out.push(r)
  }
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) add(node.moduleSpecifier.text)
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) add(node.arguments[0].text)
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

/** The first import chain from `start` to a file in `targets`, or null. */
export function chain(start, targets) {
  const prev = new Map([[start, null]])
  const queue = [start]
  while (queue.length) {
    const f = queue.shift()
    if (targets.has(f)) {
      const path = []
      for (let x = f; x; x = prev.get(x)) path.unshift(rel(x))
      return path
    }
    for (const n of importsOf(f)) {
      if (prev.has(n)) continue
      prev.set(n, f)
      queue.push(n)
    }
  }
  return null
}

const layoutsOf = new Map()

/** route shape -> the files that draw it: its component's module and its router's layouts. */
export function pageFiles(readSrc = (router) => (existsSync(join(ROOT, router)) ? readFileSync(join(ROOT, router), 'utf8') : null)) {
  const pages = new Map()
  layoutsOf.clear()
  for (const router of ROUTERS) {
    const file = join(ROOT, router)
    const src = readSrc(router)
    if (src == null) continue
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    const importOf = new Map()
    const visit = (node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.importClause) {
        const spec = node.moduleSpecifier.text
        if (node.importClause.name) importOf.set(node.importClause.name.text, spec)
        const nb = node.importClause.namedBindings
        if (nb && ts.isNamedImports(nb)) for (const el of nb.elements) importOf.set(el.name.text, spec)
      }
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        let dyn = null
        const find = (n) => {
          if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteralLike(n.arguments[0])) dyn = n.arguments[0].text
          else ts.forEachChild(n, find)
        }
        find(node.initializer)
        if (dyn) importOf.set(node.name.text, dyn)
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
    // The layouts: whatever the root route and the path-less (id) routes draw.
    const layouts = new Set()
    const names = (n, out) => {
      if (ts.isIdentifier(n) && importOf.has(n.text)) out.add(n.text)
      ts.forEachChild(n, (c) => names(c, out))
    }
    const findLayouts = (node) => {
      if (ts.isCallExpression(node) && /^create(Root)?Route$/.test(node.expression.getText()) && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
        const o = node.arguments[0]
        const prop = (k) => o.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === k)?.initializer
        if (node.expression.getText() === 'createRootRoute' || (prop('id') && !prop('path'))) for (const k of ['component', 'pendingComponent', 'errorComponent']) if (prop(k)) names(prop(k), layouts)
      }
      ts.forEachChild(node, findLayouts)
    }
    findLayouts(sf)
    const layoutFiles = [...layouts].map((n) => resolveImport(file, importOf.get(n))).filter(Boolean)
    const layoutKey = [...layouts].map((n) => `${n} <- ${importOf.get(n)}`).sort().join(', ')
    for (const { route, component, place, wrapper, bind } of routeEntries(router, src)) {
      const spec = component ? importOf.get(component) : null
      const own = spec ? resolveImport(file, spec) : null
      // A placePage route also draws its place's v2 page, which the bundler finds by folder name, and
      // the wrapper itself (it picks the page by role), counted like a layout.
      const v2 = place ? join(dirname(file), 'pages/v2', place, 'index.tsx') : null
      const wrap = wrapper && importOf.has(wrapper) ? resolveImport(file, importOf.get(wrapper)) : null
      pages.set(shape(route), { router, place: place ?? null, files: [own, ...(v2 && existsSync(v2) ? [v2] : []), wrap, ...layoutFiles].filter(Boolean), key: `${bind} <- ${spec ?? ''} | layouts ${layoutKey}` })
    }
    layoutsOf.set(router, layoutFiles)
  }
  // Golden pages: GoldenPage finds pages/_golden/<name>/index.tsx by folder name, so each name's
  // /dev/golden/<name> and /dev/door/<name> draw that file as well as the generic route's.
  const goldenDir = join(ROOT, 'apps/shell/src/pages/_golden')
  if (existsSync(goldenDir)) {
    for (const name of readdirSync(goldenDir)) {
      const own = join(goldenDir, name, 'index.tsx')
      if (!existsSync(own)) continue
      for (const prefix of ['/dev/golden', '/dev/door']) {
        const generic = pages.get(shape(`${prefix}/$name`))
        if (generic) pages.set(shape(`${prefix}/${name}`), { ...generic, files: [own, ...generic.files] })
      }
    }
  }
  return pages
}

const NOT_SHIPPED = /\.(test|spec|stories)\.[cm]?[jt]sx?$|\/__tests__\/|\.md$|^(apps|packages)\/[^/]+\/(e2e|tests?)\//
const BUILD = /^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc|\.nvmrc|turbo\.json|tsconfig[^/]*\.json)$/
const GRAPH = /^(apps|packages)\/[^/]+\/src\/.*\.([cm]?[jt]sx?|css|json)$/

/** Splits changed paths into what the import graph decides and what reaches every capture. */
export function inputs(changed) {
  const shipped = changed.filter((f) => f && !NOT_SHIPPED.test(f))
  return {
    code: shipped.filter((f) => GRAPH.test(f)),
    everywhere: shipped.filter((f) => BUILD.test(f) || (/^(apps|packages)\//.test(f) && !GRAPH.test(f))),
  }
}

const closures = new Map()
/** Every file `start` imports, directly or not. */
function closure(start) {
  if (!closures.has(start)) {
    const seen = new Set([start])
    const queue = [start]
    while (queue.length) {
      for (const n of importsOf(queue.shift())) {
        if (seen.has(n)) continue
        seen.add(n)
        queue.push(n)
      }
    }
    closures.set(start, seen)
  }
  return closures.get(start)
}

/**
 * Whether a file loads code by a way the import graph can't follow: a computed import(), any require or
 * require.context, import.meta.glob or webpackContext, or new URL(..., import.meta.url). What it pulls in
 * is unknown, so its folder counts whole.
 */
export function unfollowed(file, src) {
  if (!/\.[cm]?[jt]sx?$/.test(file)) return false
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const meta = (n) => !!n && ts.isMetaProperty(n) && n.name.text === 'meta'
  let found = false
  const visit = (node) => {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) found ||= !node.arguments[0] || !ts.isStringLiteralLike(node.arguments[0])
    else if (ts.isIdentifier(node)) found ||= node.text === 'require'
    else if (ts.isPropertyAccessExpression(node)) found ||= meta(node.expression) && /^(glob|globEager|webpackContext)$/.test(node.name.text)
    else if (ts.isNewExpression(node) && node.expression.getText() === 'URL') found ||= !!node.arguments?.[1]?.getText().startsWith('import.meta')
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return found
}

/**
 * Whether a change under a page's folder is one the page loads: a file in its import closure. A file that
 * is gone counts too (its importers may now resolve elsewhere), and so does everything in the folder when
 * a loaded file there loads by a way the graph can't follow.
 */
function loads(files, dir, t) {
  if (!t.startsWith(dir)) return false
  if (!existsSync(t)) return true
  const loaded = files.flatMap((f) => [...closure(f)])
  return loaded.includes(t) || loaded.some((f) => f.startsWith(dir) && unfollowed(f, readFileSync(f, 'utf8')))
}

let reachCount = null
/** App files (apps/, not shared packages/) in `component`'s import closure that no other route component or layout reaches. */
function privateFiles(component, pages) {
  if (!component) return new Set()
  if (!reachCount) {
    reachCount = new Map()
    const roots = new Set([...pages.values()].flatMap((p) => p.files))
    for (const r of roots) for (const f of closure(r)) reachCount.set(f, (reachCount.get(f) ?? 0) + 1)
  }
  return new Set([...closure(component)].filter((f) => reachCount.get(f) === 1 && /^apps\//.test(rel(f))))
}

/**
 * What a place's v2 page is built for (pages/v2/<place>/roles.ts): `roles`, the roles PlacePage shows it to
 * (any other role sees the old page), and `units`, each screen id the page draws for a role (its own view,
 * a panel it opens, a view by school state) with the roles it is switched on for. A unit is one screen for
 * one role, with all its states and devices. With no `units`, every screen at the route is on for every role.
 */
export function placeContract(place) {
  const file = join(ROOT, 'apps/shell/src/pages/v2', place, 'roles.ts')
  if (!existsSync(file)) return { roles: [], units: null, problems: [] }
  const where = `pages/v2/${place}/roles.ts`
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const problems = []
  const unwrap = (n) => (n && (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n)) ? unwrap(n.expression) : n)
  // The gate reads the contract without running the app, so it must be written out: a literal array of role
  // names, and an object literal of screen id -> literal array. Anything computed is refused, never guessed.
  const literalList = (n, what) => {
    const v = unwrap(n)
    if (v && ts.isArrayLiteralExpression(v) && v.elements.every((e) => ts.isStringLiteralLike(e))) return v.elements.map((e) => e.text)
    problems.push(`${where}: ${what} must be a literal array of names (['admin', ...]), so the gate reads exactly what the app imports`)
    return []
  }
  let roles = null
  let units = null
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st) || !st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue
    for (const d of st.declarationList.declarations) {
      if (!ts.isIdentifier(d.name)) continue
      if (d.name.text === 'roles') roles = literalList(d.initializer, '`roles`')
      if (d.name.text === 'units') {
        const o = unwrap(d.initializer)
        if (!o || !ts.isObjectLiteralExpression(o)) {
          problems.push(`${where}: \`units\` must be an object literal of screen id -> literal array of roles`)
          units = {}
          continue
        }
        units = {}
        for (const prop of o.properties) {
          if (!ts.isPropertyAssignment(prop) || !(ts.isStringLiteralLike(prop.name) || ts.isIdentifier(prop.name))) {
            problems.push(`${where}: each unit is \`'<screen id>': [roles]\`, nothing computed or spread`)
            continue
          }
          units[prop.name.text] = literalList(prop.initializer, `unit ${prop.name.text}`)
        }
      }
    }
  }
  const named = /\bexport\b[^;]*\b(roles|units)\b/.test(sf.text)
  if (roles === null && named) problems.push(`${where}: export \`roles\` as \`export const roles = [...]\``)
  return { roles: roles ?? [], units, problems }
}

/**
 * The v2 role the app shows a map persona (config/nav-v2.ts v2Role): the persona's backend role through
 * map.json `personas`, then the role switch. A librarian or a driver signs in as Staff, so the app shows
 * them the staff page; null (a visitor) never sees a v2 page.
 */
let ROLE_OF = null
export function runtimeRole(persona, personas) {
  if (!ROLE_OF) {
    const src = readFileSync(join(ROOT, 'apps/shell/src/config/nav-v2.ts'), 'utf8')
    const body = /export function v2Role[\s\S]*?\n}/.exec(src)?.[0] ?? ''
    ROLE_OF = new Map([...body.matchAll(/case '([A-Za-z]+)':\s*return '([a-z-]+)'/g)].map((m) => [m[1], m[2]]))
    const admin = /globalRole === '([A-Za-z]+)'\) return '([a-z-]+)'/.exec(body)
    if (admin) ROLE_OF.set(admin[1], admin[2])
  }
  return ROLE_OF.get(personas?.[persona] ?? '') ?? null
}

/**
 * Why a capture's `"waitsForRole"` mark does not count, or null when it does. The mark is for a persona the
 * design draws and the app has no role for yet, signing them in as Staff (a librarian, a driver). It is
 * void once the app's role switch names them. `shown` is the role the app shows the persona.
 */
export function waitProblem(e, personas, shown = runtimeRole) {
  if (e.waitsForRole !== e.persona) return `"waitsForRole" must name the capture's own persona (${e.persona})`
  if (e.status !== 'not built yet') return '"waitsForRole" is only for a capture that is "not built yet"'
  const role = shown(e.persona, personas)
  if (role === e.persona) return `the app has the ${e.persona} role: build the capture and remove "waitsForRole"`
  if (role !== 'staff') return `"waitsForRole" is only for a persona the app shows as staff; it shows ${e.persona} as ${role}`
  return null
}

const waits = (e, personas, shown) => e.waitsForRole !== undefined && waitProblem(e, personas, shown) === null

/** The captures waiting for a role, one line each for every gate report: they are unbuilt, not passed. */
export function waitingCaptures(map, shown) {
  return Object.entries(map.screens)
    .filter(([, e]) => waits(e, map.personas, shown))
    .map(([id, e]) => `${id}: waits for a ${e.waitsForRole} role (${(e.devices ?? []).join(', ')}; ${(e.themes ?? []).join(', ')}). Not built, not scored`)
}

/** Design places the app frame draws over whichever page is open. */
const SURFACES = new Set(['search/search'])
/** Such a place opened over a page's route (`open` or `steps`) is no unit of that page, so roles.ts doesn't hold it. It is still scored. */
const overPage = (e) => SURFACES.has(e.place) && !!(e.open || e.steps?.length)

const PAGE_STATES = ['empty', 'error', 'loading', 'offline']

/** map.json's captures with each `as` persona as its own capture, `<id>@<persona>` with its own status (the parity run's ids). */
export function capturesWithAs(map) {
  return Object.entries(map.screens).flatMap(([id, e]) => [[id, e], ...Object.entries(e.as ?? {}).map(([p, status]) => [`${id}@${p}`, { ...e, persona: p, status, as: undefined, waitsForRole: undefined }])])
}

/** Whether the capture's unit (its screen, for the role the app shows it) is switched on in the place's v2 page. */
function unitOn(contract, id, role) {
  if (!role || !contract.roles.includes(role)) return false
  if (!contract.units) return true
  return (contract.units[id.split('--')[0]] ?? []).includes(role)
}

function pageOf(pages, route) {
  return pages.get(route) ?? [...pages.entries()].find(([r]) => new RegExp(`^${r.split('$').map((part) => part.replace(/[.*+?^{}()|[\]\\]/g, '\\$&')).join('[^/]+')}$`).test(route))?.[1]
}

/** The states a page is refused in, as the design names them. */
const REFUSED = ['no-access', 'denied']

/**
 * A place route draws its v2 page's units for the roles they are on for, and the old page otherwise. A unit
 * is either on and every capture of it mapped (scored at the pass mark), or off with every capture still
 * "not built yet" (offUnits lists those a live role could reach, for the gate to prove they still don't show).
 */
export function roleProblems(map, contractOf = placeContract, shown = runtimeRole, waived = new Set(), noted = [], excused = new Set()) {
  const pages = pageFiles()
  const out = []
  const places = new Map()
  const judged = new Map()
  for (const [id, e] of capturesWithAs(map)) {
    if (e.waitsForRole !== undefined) {
      const why = waitProblem(e, map.personas, shown)
      if (!why) continue
      out.push(`${id}: ${why}`)
    }
    if (!e.route || !e.persona || e.route.startsWith('/dev/') || goldenKey(id) || overPage(e)) continue
    const page = pageOf(pages, shape(e.route.split('?')[0]))
    if (!page?.place) continue
    const c = contractOf(page.place)
    const role = runtimeRole(e.persona, map.personas)
    const on = unitOn(c, id, role)
    const built = e.status !== 'not built yet'
    const where = `pages/v2/${page.place}/roles.ts`
    const who = role && role !== e.persona ? `${e.persona} (the app shows ${role})` : e.persona
    if (!places.has(page.place)) places.set(page.place, { c, where, mapped: new Set() })
    const screen = id.split('--')[0].split('@')[0]
    const open = waived.has(screen) ? noted : out
    if (on && (built || waived.has(screen))) places.get(page.place).mapped.add(role)
    if (on && !built && !excused.has(id)) open.push(`${id}: ${id.split('--')[0]} is on for ${who} in ${where}, but this capture is "not built yet". Map every state and device of the unit, or switch it off`)
    // A refused page is judged as the person it refuses, whom the page is never on for.
    if (built && !on && !REFUSED.includes(e.state)) out.push(`${id}: mapped, but ${id.split('--')[0]} is not on for ${who} in ${where}, so ${e.route} doesn't draw it from the v2 page`)
    const unit = `${id.split('--')[0].split('@')[0]}|${page.place}`
    if (!judged.has(unit)) judged.set(unit, { states: new Set(), roles: new Map(), where })
    const u = judged.get(unit)
    u.states.add(e.state ?? 'default')
    if (on) {
      if (!u.roles.has(role)) u.roles.set(role, { who, states: new Set() })
      u.roles.get(role).states.add(e.state ?? 'default')
    }
  }
  // A role whose unit is on is judged in every page state the screen has (empty, error, loading, offline):
  // the lock gives them for the screen's own persona, and `as` judges them as another. Content states
  // (a big school, an open panel) stay with the persona the design draws them for.
  for (const [unit, { states, roles, where }] of judged) {
    for (const [, r] of roles) {
      const missing = [...states].filter((st) => PAGE_STATES.includes(st) && !r.states.has(st))
      if (missing.length) (waived.has(unit.split('|')[0]) ? noted : out).push(`${unit.split('|')[0]}: on for ${r.who} in ${where}, but not judged as them in ${missing.join(', ')}. Add "${r.who.split(' ')[0]}" to "as" on ${missing.map((st) => `${unit.split('|')[0]}--${st}`).join(', ')}`)
    }
  }
  const v2 = join(ROOT, 'apps/shell/src/pages/v2')
  if (existsSync(v2)) for (const place of readdirSync(v2)) if (!places.has(place) && existsSync(join(v2, place, 'roles.ts'))) places.set(place, { c: contractOf(place), where: `pages/v2/${place}/roles.ts`, mapped: new Set() })
  for (const [, { c, where, mapped }] of places) {
    out.push(...(c.problems ?? []))
    if (c.units) for (const unit of Object.keys(c.units)) if (!Object.keys(map.screens).some((k) => k.split('--')[0] === unit)) out.push(`${where}: unit ${unit} is no screen id in map.json`)
    for (const role of c.roles) if (!mapped.has(role)) out.push(`${where}: ${role} is shown the v2 page, but no capture of it there is mapped, so nothing it sees is scored`)
  }
  return [...new Set(out)]
}

/** Captures of units switched off for a role the place's v2 page is shown to: the page must not draw them yet. */
export function offUnits(map, contractOf = placeContract) {
  const pages = pageFiles()
  return capturesWithAs(map)
    .filter(([id, e]) => e.route && e.persona && !goldenKey(id) && !overPage(e) && e.status === 'not built yet')
    .filter(([id, e]) => {
      const page = pageOf(pages, shape(e.route.split('?')[0]))
      if (!page?.place) return false
      const c = contractOf(page.place)
      const role = runtimeRole(e.persona, map.personas)
      return !!role && c.roles.includes(role) && !unitOn(c, id, role)
    })
    .map(([id]) => id)
}

/** The units on for the role an off capture is opened as, at its route: what the v2 page may draw there instead. */
export function onUnits(map, id, contractOf = placeContract) {
  const e = Object.fromEntries(capturesWithAs(map))[id]
  const page = e && pageOf(pageFiles(), shape(e.route.split('?')[0]))
  if (!page?.place) return []
  const c = contractOf(page.place)
  const role = runtimeRole(e.persona, map.personas)
  return Object.keys(c.units ?? {}).filter((unit) => unitOn(c, unit, role))
}

/** Route shapes whose page the branch points somewhere else: a changed component, loader, beforeLoad or layout. */
export function rebound(readBase) {
  const before = pageFiles(readBase)
  const now = pageFiles()
  return new Set([...now].filter(([r, p]) => before.has(r) && before.get(r).key !== p.key).map(([r, p]) => `${r}\u0000${p.router}`))
}

/** map.json capture ids reached by `changed` (repo-relative paths), each with its chain. */
export function reached(changed, map, contractOf = placeContract, added = [], moved = new Set()) {
  const isNew = new Set(added.filter((f) => f.endsWith('.tsx')).map((f) => join(ROOT, f)))
  const { code, everywhere } = inputs(changed)
  if (everywhere.length) {
    return Object.entries(map.screens)
      .filter(([id, e]) => e.route && e.status !== 'not built yet' && (!e.route.startsWith('/dev/') || goldenKey(id)))
      .map(([id]) => ({ id, chain: [everywhere[0], 'a build input: reaches every capture'] }))
  }
  const targets = new Set(code.map((c) => join(ROOT, c)))
  const pages = pageFiles()
  const entry = ['apps/shell/src/main.tsx', 'apps/shell/src/bootstrap.tsx', 'apps/shell/src/index.css'].map((f) => join(ROOT, f)).filter(existsSync)
  const chrome = [...entry.filter((f) => f.endsWith('.css')), ...(layoutsOf.get('apps/shell/src/router.tsx') ?? [])]
  const out = []
  for (const [id, e] of Object.entries(map.screens)) {
    if (!e.route || (e.route.startsWith('/dev/') && !goldenKey(id))) continue
    const route = shape(e.route.split('?')[0])
    const page = pageOf(pages, route)
    if (!page) continue
    const swapped = [...moved].map((m) => m.split('\u0000')).find(([r, router]) => router === page.router && pages.get(r) === page)
    if (swapped) {
      out.push({ id, unbuilt: e.status === 'not built yet', chain: [swapped[1], `points ${e.route} at a different page, loader or layout`] })
      continue
    }
    if (waits(e, map.personas)) continue
    if (e.status === 'not built yet') {
      // Not built to its frame yet: only a change to the page's own files counts (the route's component,
      // what it loads from its folder under pages/, routes/ or features/, and any app file only this page
      // imports), so a kit change doesn't hold every unbuilt page, nor does a neighbour's file that only
      // shares the folder, but reshaping one through its components does.
      // A unit switched off is drawn by the old page, or not at all (roleProblems and offUnits hold roles.ts
      // to that), so the v2 folder is not its own: the page being built for other units doesn't hold it.
      const v2dir = page.place && !unitOn(contractOf(page.place), id, runtimeRole(e.persona, map.personas)) ? join(ROOT, 'apps/shell/src/pages/v2', page.place) + '/' : null
      const own = page.files.filter((f) => /\/src\/(pages|routes|features)\//.test(f) && !(v2dir && f.startsWith(v2dir))).flatMap((f) => [f, ...(/\/src\/(pages|routes|features)\/[^/]+\//.test(f) ? [dirname(f) + '/'] : [])])
      const priv = privateFiles(page.files[0], pages)
      const hits = [...targets].filter((t) => priv.has(t) || own.some((o) => (o.endsWith('/') ? loads(page.files, o, t) : t === o)))
      // A new component on the page is the page being built, not an old page being touched up.
      const fresh = hits.find((t) => isNew.has(t))
      const hit = fresh ?? hits[0]
      if (hit) out.push({ id, unbuilt: true, ...(fresh ? { built: relative(ROOT, fresh) } : {}), chain: [relative(ROOT, hit), `the page of ${e.route}, not built to its design 2 frame yet`] })
      continue
    }
    const starts = [...new Set([...page.files, ...chrome])]
    for (const s of starts) {
      const c = chain(s, targets)
      if (c) {
        out.push({ id, chain: c })
        break
      }
    }
  }
  return out
}

function main() {
  const argv = process.argv.slice(2)
  const opt = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback)
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' })
  const base = opt('--base', 'origin/uat')
  const mergeBase = git('merge-base', 'HEAD', base).trim()
  const changed = [...new Set([...git('diff', '--name-only', '--no-renames', '--diff-filter=ACMRD', mergeBase).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')])].filter(Boolean)
  const { code, everywhere } = inputs(changed)
  const map = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/map.json'), 'utf8'))
  const unnamed = Object.keys(map.screens ?? {}).filter((id) => !id || /^(null|undefined)(--|$)/.test(id))
  if (unnamed.length) {
    console.error(`reach: map.json has ${unnamed.length} capture(s) with no screen id (${unnamed.map((id) => JSON.stringify(id)).join(', ')}); key each capture by its design screen id`)
    return 1
  }
  const added = [...git('diff', '--name-only', '--no-renames', '--diff-filter=A', mergeBase).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean)
  const readBase = (router) => {
    try {
      return git('show', `${mergeBase}:${router}`)
    } catch {
      return null
    }
  }
  const hits = reached(changed, map, placeContract, added, rebound(readBase))
  const why = opt('--why')
  if (why) {
    const h = hits.find((x) => x.id === why)
    console.log(h ? h.chain.join('\n  -> ') : `${why} is not reached by this branch`)
    return 0
  }
  // `!id`: an unbuilt page's own files changed. `!+id\tfile`: the branch adds a component to it.
  for (const h of hits) console.log(h.built ? `!+${h.id}\t${h.built}` : h.unbuilt ? `!${h.id}` : h.id)
  console.error(`reach: ${code.length + everywhere.length} changed app files${everywhere.length ? ` (${everywhere.length} build inputs)` : ''} reach ${hits.filter((h) => !h.unbuilt).length} of ${Object.entries(map.screens).filter(([id, e]) => e.route && e.status !== 'not built yet' && (!e.route.startsWith('/dev/') || goldenKey(id))).length} captures${hits.some((h) => h.unbuilt) ? `, and the own pages of ${hits.filter((h) => h.unbuilt).length} captures not built yet` : ''}`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main())
