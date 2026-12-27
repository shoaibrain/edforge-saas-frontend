/**
 * Every cached read in the apps and packages, by the name it is cached under.
 * Two reads under one name must return the same thing: whichever answers first
 * is what the other one gets (a teacher's classes read as none, 27 Dec).
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname, resolve, relative } from 'node:path'
import ts from 'typescript'

/** Names read more than one way: `{ '["a","*"]': ['path:read', …] }`, and how many reads were looked at. */
export function sharedNames(root) {
  const files = []
  const walk = (d) => { for (const n of readdirSync(d)) { if (['node_modules','dist','__tests__','test-utils','build'].includes(n)) continue; const p = join(d,n); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(n) && !/\.(test|spec)\.|\.d\.ts$/.test(n)) files.push(p) } }
  for (const top of ['apps','packages']) for (const n of readdirSync(join(root,top))) { const s = join(root,top,n,'src'); if (existsSync(s)) walk(s) }
  const src = new Map(files.map((f) => [f, ts.createSourceFile(f, readFileSync(f,'utf8'), ts.ScriptTarget.Latest, true)]))
  const decls = new Map(), imports = new Map(), byName = new Map()
  for (const [f, sf] of src) {
    const d = new Map(), im = new Map()
    for (const s of sf.statements) {
      if (ts.isVariableStatement(s)) for (const v of s.declarationList.declarations) if (ts.isIdentifier(v.name) && v.initializer) { d.set(v.name.text, v.initializer); if (!byName.has(v.name.text)) byName.set(v.name.text, []); byName.get(v.name.text).push(f) }
      if (ts.isFunctionDeclaration(s) && s.name) d.set(s.name.text, s)
      if (ts.isImportDeclaration(s) && s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings)) for (const e of s.importClause.namedBindings.elements) im.set(e.name.text, { from: s.moduleSpecifier.text, name: (e.propertyName ?? e.name).text })
    }
    decls.set(f, d); imports.set(f, im)
  }
  const lookup = (f, name) => {
    if (decls.get(f)?.has(name)) return [f, decls.get(f).get(name)]
    const i = imports.get(f)?.get(name)
    if (!i) return null
    if (i.from.startsWith('.')) { const b = resolve(dirname(f), i.from); for (const c of [b+'.ts', b+'.tsx', join(b,'index.ts')]) if (decls.has(c)) { const r = lookup(c, i.name); if (r) return r } }
    const found = byName.get(i.name); return found?.length === 1 ? [found[0], decls.get(found[0]).get(i.name)] : null
  }
  const unwrap = (e) => { while (e && (ts.isAsExpression(e) || ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || ts.isSatisfiesExpression?.(e))) e = e.expression; return e }
  const prop = (f, obj, name) => { for (const p of obj.properties) if (p.name?.getText() === name) return ts.isPropertyAssignment(p) ? p.initializer : p; return null }
  const body = (fn) => { if (!fn.body) return null; if (!ts.isBlock(fn.body)) return fn.body; const r = fn.body.statements.find(ts.isReturnStatement); return r?.expression ?? null }
  // Returns a list of parts, or null when the key can't be read.
  const parts = (f, e, depth = 0) => {
    e = unwrap(e); if (!e || depth > 8) return null
    if (ts.isArrayLiteralExpression(e)) { const out = []; for (const x of e.elements) { if (ts.isSpreadElement(x)) { const s = parts(f, x.expression, depth+1); if (!s) return null; out.push(...s) } else { const u = unwrap(x); if (ts.isStringLiteralLike(u)) out.push(u.text); else if (ts.isObjectLiteralExpression(u)) out.push('{' + u.properties.map((p) => p.name?.getText() ?? '…').sort().join(',') + '}'); else out.push('*') } } return out }
    const target = (x) => { x = unwrap(x); if (ts.isIdentifier(x)) { const r = lookup(f, x.text); return r && [r[0], unwrap(r[1])] } if (ts.isPropertyAccessExpression(x)) { const o = target(x.expression); if (o && o[1] && ts.isObjectLiteralExpression(o[1])) { const v = prop(o[0], o[1], x.name.text); return v && [o[0], unwrap(v)] } } return null }
    if (ts.isCallExpression(e)) { const t = target(e.expression); if (!t) return null; const fn = t[1]; if (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn) || ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn)) return parts(t[0], body(fn), depth+1); return null }
    if (ts.isIdentifier(e) || ts.isPropertyAccessExpression(e)) { const t = target(e); return t ? parts(t[0], t[1], depth+1) : null }
    return null
  }
  const reader = (fnExpr) => fnExpr.getText().replace(/\s+/g, ' ')
  const seen = new Map(); let total = 0, unread = 0
  for (const [f, sf] of src) {
    const visit = (n) => {
      if (ts.isObjectLiteralExpression(n)) {
        const k = prop(f, n, 'queryKey'), q = prop(f, n, 'queryFn') ?? prop(f, n, 'fetch')
        if (k && q) { total++; const key = ts.isShorthandPropertyAssignment(k) ? null : parts(f, k); if (!key) unread++; else { const id = JSON.stringify(key); if (!seen.has(id)) seen.set(id, []); seen.get(id).push({ read: reader(q), at: relative(root, f) + ':' + (sf.getLineAndCharacterOfPosition(n.pos).line+1) }) } }
      }
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  const shared = {}
  for (const [id, list] of seen) {
    if (new Set(list.map((x) => x.read)).size < 2) continue
    shared[id] = [...new Set(list.map((x) => x.at.replace(/:\d+$/, '')))].sort()
  }
  return { shared, total }
}
