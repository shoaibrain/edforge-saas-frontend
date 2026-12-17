/**
 * Pure matchers for the guardrails pack. Each takes a string and returns the
 * offending substrings, so the rules can be unit-tested without touching disk.
 */

/** Status tags that read as unfinished product: "Coming soon" anywhere, or a whole string that is just a tag. */
const COMING_SOON = /\bcoming soon\b/gi
const TAG_ONLY = /^[\s([{·•-]*(planned|soon|beta|coming soon)[\s)\]}.!·•-]*$/i
const BETA = /\bBeta\b/g

/** i18n interpolations (`{{roll}}`, `{count}`) and `$t(...)` nesting are variable names, not copy. */
export function stripPlaceholders(text) {
  return text.replace(/\{\{[^}]*\}\}/g, ' ').replace(/\{[\w.,\s]*\}/g, ' ').replace(/\$t\([^)]*\)/g, ' ')
}

export function findSlopTags(raw) {
  const text = stripPlaceholders(raw)
  const hits = []
  if (TAG_ONLY.test(text)) return [text.trim()]
  for (const m of text.matchAll(COMING_SOON)) hits.push(m[0])
  for (const m of text.matchAll(BETA)) hits.push(m[0])
  return hits
}

/** The word "AI" in copy. Case-sensitive so "ai" inside other words or i18n keys never matches. */
export function findAiMentions(raw) {
  const text = stripPlaceholders(raw)
  return [...text.matchAll(/(?<![A-Za-z0-9_-])AI(?![A-Za-z0-9_-])/g)].map((m) => m[0])
}

/**
 * Honorifics and custom greetings — a port of the design review's
 * tools/matrix-sweep/voice.py pattern, plus the W-12 list (ji, हजुर, ज्यू).
 */
const HONORIFIC_LATIN =
  /\bnamaste\b|\bnamaskar\b|\bsir\b|\bma'?am\b|\bmadam\b|\bji\b|\bdai\b|\bdidi\b|\bdear (?:valued|parents?|guardians?|sir|madam|teacher)\b|\brespected\b|this is to inform|\bkindly\b/gi
const HONORIFIC_DEVANAGARI =
  /नमस्ते|नमस्कार|आदरणीय|ज्यू|हजुर(?![\u0900-\u097F])|(?<![\u0900-\u097F])(?:सर|म्याम|मिस|दाइ|दिदी|मेडम)(?![\u0900-\u097F])|महोदय/g

export function findHonorifics(raw) {
  const text = stripPlaceholders(raw)
  return [...text.matchAll(HONORIFIC_LATIN), ...text.matchAll(HONORIFIC_DEVANAGARI)].map((m) => m[0])
}

/**
 * "Roll" used for attendance: a bare "Roll"/"Rolls" label, "roll call",
 * "take/mark/call (the) roll", "roll sheet/register/book". A student's roll
 * number ("Roll 12", "search by roll") is a real identifier and stays, and so
 * does the verb "roll back".
 */
const ROLL_LABEL = /^\s*rolls?\s*[:.]?\s*$/i
const ROLL_ATTENDANCE =
  /\broll[ -]?call\b|\b(?:take|takes|taking|took|mark|marks|marking|marked|call|calls|calling|called)\s+(?:the\s+)?roll\b|\broll\s+(?:sheet|register|book|page|status)s?\b/gi

export function findRollWording(raw) {
  const text = stripPlaceholders(raw)
  if (ROLL_LABEL.test(raw)) return [raw.trim()]
  return [...text.matchAll(ROLL_ATTENDANCE)].map((m) => m[0])
}

/** First-person plural in UI copy: the product speaks to the operator, not as "we". */
export function findFirstPerson(raw) {
  const text = stripPlaceholders(raw)
  return [...text.matchAll(/\b(?:we(?:['’](?:re|ve|ll|d))?|ours?)\b/gi)].map((m) => m[0])
}

function classTokens(classString) {
  return classString.split(/\s+/).filter(Boolean).map((t) => t.replace(/^!/, '').split(':').pop())
}

const TINY_TEXT = /^text-(?:2xs|xs|\[(?:[0-9.]+)(?:px|rem|em)\])$/

/** An uppercase micro-label: `uppercase` with letter-spacing or a tiny type size in the same class list. */
export function isUppercaseMicroLabel(classString) {
  const tokens = classTokens(classString)
  if (!tokens.includes('uppercase')) return false
  return tokens.some((t) => t.startsWith('tracking-') || TINY_TEXT.test(t))
}

/** Decorative gradient backgrounds (Tailwind v3 `bg-gradient-*` and the v4 `bg-linear-*` / radial / conic forms). */
export function findGradientClasses(classString) {
  return classTokens(classString).filter((t) => /^-?bg-(?:gradient-|linear-|radial(?:-|$)|conic(?:-|$))/.test(t))
}

/** A CSS rule block that upper-cases and letter-spaces its text. */
export function countCssMicroLabels(css) {
  let count = 0
  for (const m of css.matchAll(/\{([^{}]*)\}/g)) {
    const body = m[1]
    if (/text-transform\s*:\s*uppercase/.test(body) && /letter-spacing\s*:/.test(body)) count++
  }
  return count
}

const COUNTRY_BRANCH =
  /[=!]==?\s*['"`]NPL['"`]|['"`]NPL['"`]\s*[=!]==?|\bcase\s+['"`]NPL['"`]\s*:/

/** `country === 'NPL'` / `case 'NPL':` — branch on archetype instead (see backend CLAUDE.md). */
export function isCountryBranch(line) {
  const trimmed = line.trim()
  if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return false
  if (line.includes('allow-country-branch')) return false
  return COUNTRY_BRANCH.test(line)
}

/** Every resolved version of a package in a pnpm v9 lockfile's `packages:` section. */
export function lockfileVersions(lockfile, name) {
  const versions = new Set()
  const escaped = name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  const re = new RegExp(`^  '?${escaped}@([^(:'\\s]+)`, 'gm')
  for (const m of lockfile.matchAll(re)) versions.add(m[1])
  return [...versions].sort()
}

export function isReactSpringSpecifier(spec) {
  return spec === 'react-spring' || spec.startsWith('react-spring/') || spec.startsWith('@react-spring/')
}

/** The classes that set the display face (Anek): the T-2 title and figure styles, `ef-display`, the portal's `font-display`. */
const DISPLAY_CLASSES = new Set(['large-title', 'title-1', 'title-2', 'title-ne', 'figure', 'figure-hero', 'ef-display', 'font-display', 'font-display-hero'])

/** A class list that sets the display face. */
export function hasDisplayClass(classString) {
  return classTokens(classString).some((t) => DISPLAY_CLASSES.has(t))
}

/** Where Anek never goes (T-1): rows, cells, fields and buttons. Tags, ARIA roles and the kit components that draw them. */
const ROW_OR_CONTROL_TAGS = new Set(['tr', 'td', 'th', 'li', 'button', 'input', 'select', 'textarea', 'option', 'label'])
const ROW_OR_CONTROL_ROLES = new Set(['row', 'gridcell', 'cell', 'columnheader', 'rowheader', 'listitem', 'option', 'button', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'tab', 'switch', 'checkbox', 'radio', 'textbox', 'combobox'])
const ROW_OR_CONTROL_COMPONENTS = new Set([
  'Button', 'IconButton', 'BandAction', 'ListRow', 'MobileCardRow', 'TableRow', 'TableCell', 'TableHead',
  'Input', 'Textarea', 'Select', 'SelectItem', 'DropdownMenuItem', 'MenuItem', 'Checkbox', 'Switch', 'RadioGroupItem',
])

/** A JSX element (its tag name and role) that is a row, a cell, a field or a button. */
export function isRowOrControl(tag, role) {
  if (role && ROW_OR_CONTROL_ROLES.has(role)) return true
  return ROW_OR_CONTROL_TAGS.has(tag) || ROW_OR_CONTROL_COMPONENTS.has(tag)
}

const CSS_ROW_OR_CONTROL = /(?:^|[\s>+~,(])(?:tr|td|th|li|button|input|select|textarea|option|label)(?=$|[\s.:#[>+~,)])|\[role=["']?(?:row|gridcell|cell|listitem|option|button|menuitem)["']?\]/

/** CSS rules that put the display face on a row, a cell, a field or a button. */
export function countCssDisplayInRows(css) {
  let count = 0
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const [selector, body] = [m[1].trim(), m[2]]
    if (selector.startsWith('@')) continue
    if (!/font(?:-family)?\s*:[^;]*(?:--font-display|Anek)/.test(body)) continue
    if (selector.split(',').some((s) => CSS_ROW_OR_CONTROL.test(s.trim()))) count++
  }
  return count
}
