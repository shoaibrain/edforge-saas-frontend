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
