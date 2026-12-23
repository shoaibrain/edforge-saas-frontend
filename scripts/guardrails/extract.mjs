/**
 * Source walkers for the guardrails pack: user-facing copy, class lists and
 * module specifiers, read from the TypeScript AST so comments, imports and
 * i18n keys are never mistaken for copy.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', '.cache', 'build', 'coverage', '__tests__', '__mocks__'])

export function isTestFile(path) {
  return /\.(test|spec|stories)\.[cm]?[jt]sx?$/.test(path) || /\/(__tests__|__mocks__)\//.test(path)
}

export function walk(dir, filter, out = [], { includeTests = false } = {}) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name) && !(includeTests && (name === '__tests__' || name === '__mocks__'))) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, filter, out, { includeTests })
    else if (filter(full) && (includeTests || !isTestFile(full))) out.push(full)
  }
  return out
}

/** Attribute / property names whose string value is shown to the operator. */
const COPY_NAME =
  /(?:^|[a-z])(?:label|Label|title|Title|text|Text|placeholder|Placeholder|description|Description|message|Message|hint|Hint|caption|Caption|heading|Heading|tooltip|Tooltip|subtitle|Subtitle|badge|Badge|eyebrow|Eyebrow|summary|Summary|helper|Helper|copy|Copy|tag|Tag|cta|Cta|CTA)$|^(?:alt|children|aria-label|aria-description|aria-roledescription|aria-valuetext|defaultValue)$/

export function isCopyName(name) {
  return COPY_NAME.test(name) && !/^(?:className|classNames)$/.test(name)
}

function propertyName(name) {
  if (!name) return null
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isPrivateIdentifier?.(name)) return name.text
  if (ts.isJsxNamespacedName?.(name)) return `${name.namespace.text}:${name.name.text}`
  return null
}

/** String leaves of an expression: literals, template text, both arms of ?:, && / || / ??. */
function stringLeaves(node, out) {
  if (!node) return out
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) out.push(node)
  else if (ts.isTemplateExpression(node)) {
    out.push(node.head)
    for (const span of node.templateSpans) {
      out.push(span.literal)
      stringLeaves(span.expression, out)
    }
  } else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) stringLeaves(node.expression, out)
  else if (ts.isConditionalExpression(node)) {
    stringLeaves(node.whenTrue, out)
    stringLeaves(node.whenFalse, out)
  } else if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) stringLeaves(node.right, out)
    else if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken || op === ts.SyntaxKind.PlusToken) {
      stringLeaves(node.left, out)
      stringLeaves(node.right, out)
    }
  }
  return out
}

function leafText(node) {
  return node.text ?? ''
}

function isTranslateCall(node) {
  const callee = node.expression
  if (ts.isIdentifier(callee)) return callee.text === 't'
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text === 't'
  return false
}

export function parse(file, src) {
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS
  return ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind)
}

function lineOf(sf, node) {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
}

/**
 * User-facing copy in a TS/TSX file: JSX text, string literals rendered as JSX
 * children, copy-named JSX attributes and object properties, and `t()` defaults.
 */
export function extractCopy(sf) {
  const out = []
  const push = (node, text) => {
    const value = text.replace(/\s+/g, ' ').trim()
    if (value) out.push({ line: lineOf(sf, node), text: value })
  }
  const pushLeaves = (expr) => {
    for (const leaf of stringLeaves(expr, [])) push(leaf, leafText(leaf))
  }
  const visit = (node) => {
    if (ts.isJsxText(node)) push(node, node.text)
    else if (ts.isJsxExpression(node) && node.expression && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      pushLeaves(node.expression)
    } else if (ts.isJsxAttribute(node)) {
      const name = propertyName(node.name)
      if (name && isCopyName(name) && node.initializer) {
        if (ts.isStringLiteral(node.initializer)) push(node.initializer, node.initializer.text)
        else if (ts.isJsxExpression(node.initializer)) pushLeaves(node.initializer.expression)
      }
    } else if (ts.isPropertyAssignment(node)) {
      const name = propertyName(node.name)
      if (name && isCopyName(name)) pushLeaves(node.initializer)
    } else if (ts.isCallExpression(node) && isTranslateCall(node)) {
      const second = node.arguments[1]
      if (second) {
        if (ts.isObjectLiteralExpression(second)) {
          for (const prop of second.properties) {
            if (ts.isPropertyAssignment(prop) && propertyName(prop.name) === 'defaultValue') pushLeaves(prop.initializer)
          }
        } else pushLeaves(second)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

/**
 * Class lists: string text grouped by the JSX attribute or outermost call
 * (`cn(...)`, `clsx(...)`) it sits in, so `cn('uppercase', 'tracking-wide')`
 * is read as one list.
 */
export function extractClassGroups(sf) {
  const groups = new Map()
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      let owner = node
      for (let p = node.parent; p && !ts.isSourceFile(p); p = p.parent) {
        if (ts.isJsxAttribute(p)) {
          owner = p
          break
        }
        if (ts.isCallExpression(p)) owner = p
        if (ts.isBlock(p) || ts.isVariableStatement(p)) break
      }
      if (ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent)) return
      const group = groups.get(owner) ?? { line: lineOf(sf, owner), parts: [] }
      group.parts.push(node.text ?? '')
      groups.set(owner, group)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return [...groups.values()].map((g) => ({ line: g.line, text: g.parts.join(' ') }))
}

/**
 * The class lists one element can end up with: per JSX `className` or outermost
 * call, the always-present strings on their own and with each conditional one
 * (a `?:` arm, an `&&` / `||` / `??` operand, a `${…}` or an object key) added,
 * so the two arms of a ternary are never read as one list.
 */
export function extractClassVariants(sf) {
  const groups = new Map()
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      if (ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent)) return
      let owner = node
      let conditional = false
      let pending = false
      let child = node
      for (let p = node.parent; p && !ts.isSourceFile(p); child = p, p = p.parent) {
        if (ts.isJsxAttribute(p)) {
          owner = p
          conditional ||= pending
          break
        }
        if (
          (ts.isConditionalExpression(p) && child !== p.condition) ||
          (ts.isBinaryExpression(p) && p.operatorToken.kind !== ts.SyntaxKind.PlusToken) ||
          ts.isTemplateSpan(p) ||
          ts.isPropertyAssignment(p) ||
          ts.isObjectLiteralExpression(p)
        ) {
          if (!(ts.isTemplateSpan(p) && child === p.literal)) pending = true
        }
        if (ts.isCallExpression(p)) {
          owner = p
          conditional ||= pending
          pending = false
        }
        if (ts.isBlock(p) || ts.isVariableStatement(p)) break
      }
      const group = groups.get(owner) ?? { line: lineOf(sf, owner), always: [], sometimes: [] }
      ;(owner !== node && conditional ? group.sometimes : group.always).push(node.text ?? '')
      groups.set(owner, group)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return [...groups.values()].map((g) => {
    const always = g.always.join(' ')
    return { line: g.line, variants: [always, ...g.sometimes.map((s) => `${always} ${s}`)] }
  })
}

/** Module specifiers: static imports/exports, `import()`, `require()` and `vi.mock()`. */
export function extractSpecifiers(sf) {
  const out = []
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      out.push({ line: lineOf(sf, node), spec: node.moduleSpecifier.text })
    } else if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      const callee = node.expression
      const isDynamic = callee.kind === ts.SyntaxKind.ImportKeyword
      const isRequire = ts.isIdentifier(callee) && callee.text === 'require'
      const isMock =
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        (callee.expression.text === 'vi' || callee.expression.text === 'jest') &&
        /^(?:mock|doMock|importActual|importMock)$/.test(callee.name.text)
      if (isDynamic || isRequire || isMock) out.push({ line: lineOf(sf, node), spec: node.arguments[0].text })
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

/** Every string leaf of a locale JSON tree, with its dotted key. */
export function flattenLocale(tree, prefix = '') {
  const out = []
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out.push({ key: path, text: value })
    else if (value && typeof value === 'object') out.push(...flattenLocale(value, path))
  }
  return out
}

/** Lines carrying `guardrail-allow <rule-id>` exempt themselves and the line below. */
export function allowedLines(src, ruleId) {
  const allowed = new Set()
  src.split('\n').forEach((line, i) => {
    const m = line.match(/guardrail-allow\s+([\w/,-]+)/)
    if (m && m[1].split(',').some((id) => id === ruleId || ruleId.startsWith(id + '/'))) {
      allowed.add(i + 1)
      allowed.add(i + 2)
    }
  })
  return allowed
}

function jsxTag(opening) {
  const name = opening.tagName
  if (ts.isIdentifier(name)) return name.text
  if (ts.isPropertyAccessExpression(name)) return name.name.text
  return ''
}

/** Every string in an expression, calls included: `cn('title-2', x && 'mt-2')`. */
function allStrings(node, out = []) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) out.push(node.text)
  ts.forEachChild(node, (child) => {
    allStrings(child, out)
  })
  return out
}

function jsxAttr(opening, attrName) {
  for (const prop of opening.attributes.properties) {
    if (!ts.isJsxAttribute(prop) || propertyName(prop.name) !== attrName || !prop.initializer) continue
    return allStrings(prop.initializer).join(' ')
  }
  return ''
}

/** The inline style of an element, as source text (to find `var(--font-display)`). */
function jsxStyleText(sf, opening) {
  for (const prop of opening.attributes.properties) {
    if (ts.isJsxAttribute(prop) && propertyName(prop.name) === 'style' && prop.initializer) return prop.initializer.getText(sf)
  }
  return ''
}

/**
 * JSX elements that set the display face (`isDisplay(className)` or an inline
 * `var(--font-display)`) while they, or an element around them in the same
 * file, are a row, a cell, a field or a button (`isRowOrControl(tag, role)`).
 */
export function findDisplayInRows(sf, { isDisplay, isRowOrControl }) {
  const out = []
  const visit = (node, inside) => {
    let here = inside
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node
      const tag = jsxTag(opening)
      const role = jsxAttr(opening, 'role')
      if (isRowOrControl(tag, role)) here = here ?? tag
      const display = isDisplay(jsxAttr(opening, 'className')) || /--font-display|Anek/.test(jsxStyleText(sf, opening))
      if (display && here) out.push({ line: lineOf(sf, opening), tag, within: here })
    }
    ts.forEachChild(node, (child) => visit(child, here))
  }
  visit(sf, null)
  return out
}

function jsxChildElements(node) {
  if (!ts.isJsxElement(node)) return []
  const out = []
  for (const child of node.children) {
    if (ts.isJsxText(child) && !child.text.trim()) continue
    if (ts.isJsxExpression(child) && !child.expression) continue
    out.push(child)
  }
  return out
}

function openingOf(node) {
  return ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null
}

/** Nearest enclosing JSX element, and whether a `.map(…)` callback lies between. */
function parentElement(node) {
  let mapped = false
  for (let p = node.parent; p && !ts.isSourceFile(p); p = p.parent) {
    if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && p.expression.name.text === 'map') mapped = true
    if (ts.isJsxElement(p) && p.openingElement !== node && p.closingElement !== node) return { parent: p, mapped }
    if (ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p)) break
  }
  return { parent: null, mapped }
}

/**
 * True when the node is drawn the same on every item of a list: inside a `.map(…)` callback and
 * not one arm of a condition there (a glyph chosen per row tells rows apart).
 */
function insideMap(node) {
  for (let p = node.parent; p && !ts.isSourceFile(p); p = p.parent) {
    if (ts.isConditionalExpression(p) || (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)) return false
    if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && p.expression.name.text === 'map') return true
    if (ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p)) return false
  }
  return false
}

/** `x === 'a' && …` guards above a node, as [subject, literal] (and `!x` / `x` as [x, false] / [x, true]). */
function guards(node, sf) {
  const out = []
  for (let n = node; n && !ts.isSourceFile(n); n = n.parent) {
    const p = n.parent
    if (!p || !ts.isBinaryExpression(p) || p.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken || p.right !== n) continue
    const c = p.left
    if (ts.isBinaryExpression(c) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken].includes(c.operatorToken.kind) && (ts.isStringLiteral(c.right) || ts.isNumericLiteral(c.right))) out.push([c.left.getText(sf), c.right.text])
    else if (ts.isPrefixUnaryExpression(c) && c.operator === ts.SyntaxKind.ExclamationToken) out.push([c.operand.getText(sf), false])
    else out.push([c.getText(sf), true])
  }
  return out
}

/** True when two nodes never render together: opposite arms of one `a ? b : c`, or `x === 'a' &&` vs `x === 'b' &&`. */
function exclusive(a, b, sf) {
  const ga = guards(a, sf)
  if (guards(b, sf).some(([sb, vb]) => ga.some(([sa, va]) => sa === sb && va !== vb))) return true
  const arm = new Map()
  for (let n = a; n && !ts.isSourceFile(n); n = n.parent) {
    const p = n.parent
    if (p && ts.isConditionalExpression(p) && (p.whenTrue === n || p.whenFalse === n)) arm.set(p, p.whenTrue === n)
  }
  for (let n = b; n && !ts.isSourceFile(n); n = n.parent) {
    const p = n.parent
    if (p && arm.has(p) && (p.whenTrue === n || p.whenFalse === n) && arm.get(p) !== (p.whenTrue === n)) return true
  }
  return false
}

const OVERLAY = /^(?:Sheet|Modal|Dialog|Drawer|ConfirmDialog|AlertDialog|Popover|BottomSheet)$/

/** The view a node renders in: the nearest sheet/modal/dialog around it, else its outermost JSX. */
function viewOf(node) {
  let top = node
  for (let p = node.parent; p && !ts.isSourceFile(p); p = p.parent) {
    const opening = openingOf(p)
    if (opening && OVERLAY.test(jsxTag(opening))) return p
    if (ts.isJsxElement(p) || ts.isJsxSelfClosingElement(p) || ts.isJsxFragment(p)) top = p
    if (ts.isFunctionLike(p)) break
  }
  return top
}

function literalAttr(opening, name) {
  for (const prop of opening.attributes.properties) {
    if (!ts.isJsxAttribute(prop) || propertyName(prop.name) !== name) continue
    if (!prop.initializer) return true
    if (ts.isStringLiteral(prop.initializer)) return prop.initializer.text
    const e = prop.initializer.expression
    if (e && (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e))) return e.text
    return null
  }
  return undefined
}

/**
 * Layout slop read from the JSX tree (P-0): stat tiles, a card inside a card, more
 * than one filled button on one screen, and an icon in a filled tile beside a heading.
 * `m` supplies the class predicates (matchers.mjs).
 */
export function findLayoutSlop(sf, m) {
  const out = []
  const lucide = new Set()
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && st.moduleSpecifier.text === 'lucide-react') {
      const named = st.importClause?.namedBindings
      if (named && ts.isNamedImports(named)) for (const el of named.elements) lucide.add(el.name.text)
    }
  }
  const isIcon = (tag) => lucide.has(tag) || /Icon$|^Icon$|^Glyph$/.test(tag)
  const elements = []
  const visit = (node) => {
    const opening = openingOf(node)
    if (opening) elements.push({ node, opening, tag: jsxTag(opening), cls: jsxAttr(opening, 'className') })
    ts.forEachChild(node, visit)
  }
  visit(sf)
  const info = new Map(elements.map((e) => [e.node, e]))
  const isCard = (e) => m.isCardElement(e.tag, e.cls)
  const hasFigure = (node) => {
    let found = false
    const walkFig = (n) => {
      const e = info.get(n)
      if (e && m.hasFigureClass(e.cls)) found = true
      if (!found) ts.forEachChild(n, walkFig)
    }
    walkFig(node)
    return found
  }

  const tileParents = new Set()
  const filled = new Map()
  for (const e of elements) {
    const line = lineOf(sf, e.opening)
    if (m.isStatTileTag(e.tag)) out.push({ id: 'style/stat-tiles', line, detail: `<${e.tag}> — a stat-tile row; lead with one figure in a sentence` })

    if (isCard(e)) {
      for (let p = parentElement(e.node).parent; p; p = parentElement(p).parent) {
        const pe = info.get(p)
        if (pe && isCard(pe)) {
          out.push({ id: 'style/boxed-card', line, detail: `<${e.tag}> card inside <${pe.tag}> card (line ${lineOf(sf, pe.opening)})` })
          break
        }
      }
      if (hasFigure(e.node)) {
        const { parent, mapped } = parentElement(e.node)
        const siblings = parent ? jsxChildElements(parent).filter((c) => info.get(c) && isCard(info.get(c)) && hasFigure(c)).length : 0
        const key = parent ?? e.node
        if ((mapped || siblings >= 2) && !tileParents.has(key)) {
          tileParents.add(key)
          out.push({ id: 'style/stat-tiles', line, detail: `${mapped ? 'mapped' : siblings} figure cards side by side` })
        }
      }
    }

    if (e.tag === 'Button') {
      const variant = literalAttr(e.opening, 'variant')
      if (variant === undefined || variant === 'primary' || variant === 'danger') {
        const root = viewOf(e.node)
        const list = filled.get(root) ?? []
        list.push(e)
        filled.set(root, list)
      }
    }

    if (m.isIconTile(e.tag, e.cls)) {
      const kids = jsxChildElements(e.node)
      const only = kids.length === 1 ? info.get(kids[0]) : null
      if (only && isIcon(only.tag)) {
        const { parent } = parentElement(e.node)
        const head = parent && jsxChildElements(parent).some((c) => {
          if (c === e.node) return false
          const ce = info.get(c)
          if (!ce) return false
          if (m.isHeadingLike(ce.tag, ce.cls)) return true
          return jsxChildElements(c).some((g) => info.get(g) && m.isHeadingLike(info.get(g).tag, info.get(g).cls))
        })
        if (head) out.push({ id: 'style/icon-in-tile-head', line, detail: `<${only.tag}> in a filled tile beside a heading` })
      }
    }
  }

  // Equal tiles (P-0): a grid of icon cards side by side, the hub-menu pattern.
  const gridParents = new Set()
  const hasIcon = (node) => {
    let found = false
    const walkIcon = (n) => {
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'map') return
      const e = info.get(n)
      if (e && lucide.has(e.tag)) found = true
      if (!found) ts.forEachChild(n, walkIcon)
    }
    walkIcon(node)
    return found
  }
  for (const e of elements) {
    if (!isCard(e) || !hasIcon(e.node) || hasFigure(e.node)) continue
    const { parent, mapped } = parentElement(e.node)
    const pe = parent && info.get(parent)
    if (!pe || gridParents.has(parent) || !/(?:^|\s)(?:[\w-]+:)*grid(?:\s|$)/.test(pe.cls ?? '') || !/grid-cols-(?:[2-9]|1[0-2])\b/.test(pe.cls ?? '')) continue
    const siblings = jsxChildElements(parent).filter((c) => info.get(c) && isCard(info.get(c)) && hasIcon(c)).length
    if (mapped || siblings >= 3) {
      gridParents.add(parent)
      out.push({ id: 'style/equal-tile-grid', line: lineOf(sf, e.opening), detail: `${mapped ? 'mapped' : siblings} icon cards in a grid; lead with the list or the one thing to do` })
    }
  }

  // I-10: the same glyph in a filled tile on every row of a list.
  for (const e of elements) {
    if (!m.isIconTile(e.tag, e.cls)) continue
    const kids = jsxChildElements(e.node)
    const only = kids.length === 1 ? info.get(kids[0]) : null
    if (!only || !lucide.has(only.tag)) continue
    if (insideMap(e.node)) out.push({ id: 'style/row-icon-tile', line: lineOf(sf, e.opening), detail: `<${only.tag}> in a tile on every row; a row icon must tell rows apart (I-10)` })
  }

  for (const list of filled.values()) {
    for (let i = 1; i < list.length; i++) {
      const clash = list.slice(0, i).find((prev) => !exclusive(prev.node, list[i].node, sf))
      if (clash) out.push({ id: 'style/second-filled-button', line: lineOf(sf, list[i].opening), detail: `second filled <Button> (first on line ${lineOf(sf, clash.opening)}); one filled action per view` })
    }
  }
  return out
}
