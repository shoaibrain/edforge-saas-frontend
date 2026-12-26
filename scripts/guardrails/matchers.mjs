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
 * "take/mark/call (the) roll", "on/off the roll", "roll sheet/register/book",
 * and the Nepali "रोलमा"/"रोल कल". A student's roll
 * number ("Roll 12", "search by roll") is a real identifier and stays, and so
 * does the verb "roll back".
 */
const ROLL_LABEL = /^\s*rolls?\s*[:.]?\s*$/i
const ROLL_ATTENDANCE =
  /\broll[ -]?call\b|\b(?:take|takes|taking|took|mark|marks|marking|marked|call|calls|calling|called)\s+(?:the\s+)?roll\b|\b(?:on|off)\s+the\s+roll\b|\broll\s+(?:sheet|register|book|page|status)s?\b|रोलमा|रोल\s*कल/gi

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

/** Loading loops (M-14, M-16): skeletons hold still. `animate-pulse` is
 * already a no-op app-wide; the class only misleads the next reader. */
export function findLoopingSkeletonClasses(classString) {
  return classTokens(classString).filter((t) => /^(?:[\w-]+:)*(?:animate-pulse|animate-shimmer|v2-skeleton-pulse)$/.test(t))
}

/** Splits `hover:md:bg-x` into its variant prefix (`hover:md:`) and utility, ignoring colons inside `[...]`. */
function splitVariant(token) {
  let depth = 0
  let cut = -1
  for (let i = 0; i < token.length; i++) {
    const ch = token[i]
    if (ch === '[') depth++
    else if (ch === ']') depth--
    else if (ch === ':' && depth === 0) cut = i
  }
  return cut < 0 ? ['', token] : [token.slice(0, cut + 1), token.slice(cut + 1)]
}

const TERTIARY_BG = /^bg-(?:background-tertiary$|\[.*rgb\(var\(--background-tertiary\)\).*\]$)/
const TERTIARY_TEXT = /^text-(?:text-tertiary(?:\/\d+)?|\[rgb\(var\(--text-tertiary\)(?:\s*\/\s*[\d.]+)?\)\])$/
const TEXT_COLOUR = /^text-(?:text-|white$|black$|\[(?:rgb|var|#))/
const FILL_STATES = new Set(['hover:', 'focus:', 'data-[focus]:', 'data-[selected]:'])

/**
 * text-tertiary on an opaque background-tertiary in the same class list: 4.29:1 in
 * light, below AA, so the design language forbids it (text there is -secondary).
 * Pairs within one variant (`hover:bg-… hover:text-…`), and a placeholder on the
 * element's own fill. Also resting text-tertiary on an element whose hover:/focus:/
 * data-[focus]:/data-[selected]: fill is background-tertiary, unless that state sets
 * its own text colour. Returns the variant prefixes that pair ('' = resting state).
 */
export function findTertiaryOnTertiary(classString) {
  const states = new Map()
  for (const raw of classString.split(/\s+/).filter(Boolean)) {
    const [prefix, utility] = splitVariant(raw.replace(/^!/, ''))
    const state = states.get(prefix) ?? { bg: false, text: false, colour: false }
    if (TERTIARY_BG.test(utility)) state.bg = true
    if (TERTIARY_TEXT.test(utility)) state.text = true
    if (TEXT_COLOUR.test(utility)) state.colour = true
    states.set(prefix, state)
  }
  const hits = [...states].filter(([, s]) => s.bg && s.text).map(([prefix]) => prefix)
  if (states.get('')?.text) {
    for (const [prefix, s] of states) if (FILL_STATES.has(prefix) && s.bg && !s.colour && !hits.includes(prefix)) hits.push(prefix)
  }
  if (states.get('')?.bg && states.get('placeholder:')?.text && !states.get('placeholder:')?.bg) hits.push('placeholder:')
  return hits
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

/** Status chips drawn with the old StatusBadge / StatusPill instead of StatusWord (SK-1). One hit per JSX tag. */
export function findLegacyStatusChips(src) {
  return [...src.matchAll(/<(StatusBadge|StatusPill)\b/g)].map((m) => m[1])
}

/**
 * The listbox `<Select>` (and `<SelectField>`, which wraps it). Ruling 00:26: pickers are the browser's own,
 * so design 2 pages use `<NativeSelect>`; the count only falls, and the listbox goes when it reaches 0.
 */
export function findLegacySelects(src) {
  return [...src.matchAll(/<(Select|SelectField)\b(?![.\w])/g)].map((m) => m[1])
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

const PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
const COLOUR_UTILITY = 'bg|text|border(?:-[xytrbl])?|ring|ring-offset|outline|fill|stroke|from|via|to|divide|decoration|accent|caret|placeholder|shadow'
const PALETTE_CLASS = new RegExp(`^-?(?:${COLOUR_UTILITY})-(?:(?:${PALETTE})-\\d{2,3}|white|black)(?:\\/\\d+)?$`)
const LITERAL_IN_BRACKETS = /\[[^\]]*(?:#[0-9a-f]{3,8}(?![0-9a-z])|(?:rgba?|hsla?|oklch|oklab|lab|lch)\(\s*[\d.])/i

/** Colour literals in a class list: Tailwind palette colours, white/black, and `[#hex]` / `[rgb(1 2 3)]` values. Token forms (`rgb(var(--…))`) pass. */
export function findColourLiteralClasses(classString) {
  return classString
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => splitVariant(t.replace(/^!/, ''))[1])
    .filter((u) => PALETTE_CLASS.test(u) || LITERAL_IN_BRACKETS.test(u))
}

/** A string that is nothing but a colour value: `#1a2b3c`, `rgb(12, 3, 4)`, `oklch(0.7 0.1 200)`. */
export function isColourValue(text) {
  return /^\s*(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|oklch|oklab)\(\s*[\d.][^)]*\))\s*$/i.test(text)
}

/** Greeting banners: "Good morning", "Welcome back", a bare "Welcome, {{name}}", and their Nepali forms. */
const WELCOME_LATIN = /\bgood\s+(?:morning|afternoon|evening|day)\b|\bwelcome\s+(?:back|to|aboard|home)\b|^\s*welcome\b(?=\s*(?:[,!.]|$))/gi
const WELCOME_DEVANAGARI = /शुभ\s*(?:प्रभात|बिहान|दिन|साँझ|सन्ध्या|अपराह्न)|^\s*स्वागत|(?:फेरि|मा)\s+स्वागत/g

export function findWelcomeBanners(raw) {
  const text = stripPlaceholders(raw)
  return [...text.matchAll(WELCOME_LATIN), ...text.matchAll(WELCOME_DEVANAGARI)].map((m) => m[0])
}

/** Resting (variant-free) utilities of a class list. */
export function restingClasses(classString) {
  return classString.split(/\s+/).filter(Boolean).map((t) => t.replace(/^!/, '')).filter((t) => !splitVariant(t)[0])
}

const BOX_TAGS = new Set(['div', 'section', 'article', 'aside', 'li', 'a', 'button', 'Link'])

/** A boxed card: the Card component, or a block that is rounded and either bordered + filled or shadowed. */
export function isCardElement(tag, classString) {
  if (tag === 'Card') return true
  if (!BOX_TAGS.has(tag)) return false
  const c = restingClasses(classString)
  const round = c.some((u) => /^rounded-(?:lg|xl|2xl|3xl|\[[^\]]+\])$/.test(u))
  if (!round) return false
  const border = c.some((u) => u === 'border' || /^border-(?!0$|none$|[xytrbls]-|[xytrbls]$|\d|dashed$|dotted$|solid$|transparent$)/.test(u))
  const fill = c.some((u) => /^bg-(?!transparent$|none$|clip-|origin-|no-repeat|cover$|center$|fixed$)/.test(u))
  const shadow = c.some((u) => /^shadow(?:-(?:sm|md|lg|xl|2xl))?$/.test(u))
  return (border && fill) || shadow
}

/** A lead figure in a tile: large type or the figure/display utilities. */
export function hasFigureClass(classString) {
  return restingClasses(classString).some((u) => /^text-(?:2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|phone-(?:title1|large-title))$|^ef-(?:figure|display)$|^title-1$|^display-/.test(u))
}

/** Stat-tile components from the old kits. */
export function isStatTileTag(tag) {
  return /^(?:StatCard|StatBand|StatStrip|KpiCard|KPICard|MetricCard|MetricTile|StatTile)$/.test(tag)
}

/** A small filled square or circle (the tile an icon sits in). */
export function isIconTile(tag, classString) {
  if (!['div', 'span'].includes(tag)) return false
  const c = restingClasses(classString)
  const sized = c.some((u) => /^size-/.test(u)) || (c.some((u) => /^w-\d/.test(u)) && c.some((u) => /^h-\d/.test(u)))
  const round = c.some((u) => /^rounded(?:-|$)/.test(u))
  const fill = c.some((u) => /^bg-(?!transparent$)/.test(u))
  return sized && round && fill
}

/** A heading next to the tile: h1–h6 or title-sized text (a row label is not a heading). */
export function isHeadingLike(tag, classString) {
  if (/^h[1-6]$/.test(tag) || /^(?:Title|Heading|PageTitle|SectionTitle|CardTitle)$/.test(tag)) return true
  return restingClasses(classString).some((u) => /^text-(?:lg|xl|2xl|3xl|phone-(?:title\d|large-title))$|^title-\d$/.test(u))
}

/**
 * privacy/person-data: test data, fixtures, seeds and docs hold only invented people. The rule
 * is patterns only (the repository is public), so it never lists a real name or code:
 *   - a run of 12–19 digits (a student or national id),
 *   - a phone number: a mobile-style 10-digit number starting 96–98 (with or without +977),
 *     or a (123) 456-7890 style number,
 *   - an email whose domain is not reserved for examples or tests (example, .test, .invalid,
 *     .localhost, .local), not EdForge's own, and not a provider's documented test mailbox.
 * A number counts as invented when it carries an obvious filler pattern: 0000, one digit four
 * times, two runs of a digit three times, an ascending run of four, or the 555 exchange.
 */
const LONG_ID = /(?<![\w.])(?<![0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3})(\d{12,19})(?![\w.-])/g
const MOBILE = /(?<![\w.#-])(?:\+?977[\s-]?)?(9[678]\d{8})(?!\d)/g
const NANP = /(?<![\w.%+-])\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g
const EMAIL = /[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}(?:--[a-z0-9]+)?)(?![\w.-]*[A-Za-z0-9])/g
const RESERVED_DOMAIN = /(?:^|\.)(?:example|test|invalid|localhost|local)(?:\.[a-z]{2,})*$|^example\.[a-z0-9-]{2,}$|(?:^|\.)edforge\.(?:app|dev|local)$|^simulator\.amazonses\.com$|(?:^|\.)users\.noreply\.github\.com$|^anthropic\.com$/

export function isFillerNumber(digits) {
  return /0000|(\d)\1{3}|0123|1234|2345|3456|4567|5678|6789|555/.test(digits) || ((digits.match(/(\d)\1\1/g) ?? []).length >= 2)
}

export function isReservedEmailDomain(domain) {
  return RESERVED_DOMAIN.test(domain.toLowerCase())
}

export function findPersonData(line) {
  const hits = []
  for (const m of line.matchAll(LONG_ID)) if (!isFillerNumber(m[1])) hits.push(`id-like number ${m[1]}`)
  for (const m of line.matchAll(MOBILE)) if (!isFillerNumber(m[1])) hits.push(`phone number ${m[1]}`)
  for (const m of line.matchAll(NANP)) if (!isFillerNumber(m[0].replace(/\D/g, ''))) hits.push(`phone number ${m[0]}`)
  for (const m of line.matchAll(EMAIL)) if (!isReservedEmailDomain(m[1])) hits.push(`email ${m[0]}`)
  return hits
}

/**
 * Tests, fixtures, seeds, mocks, test and golden pages, dev pages, e2e and docs: where invented
 * people live. Accepted limits: short codes (ARS-style, 9 digits or fewer) pass, and any number
 * holding a filler run (0000, 1234-style, 555, repeats) counts as filler.
 */
export function isPersonDataScope(path) {
  if (/(?:^|\/)node_modules\/|pnpm-lock\.yaml$|\.(?:png|jpe?g|webp|gif|ico|svg|woff2?|ttf|pdf|xlsx|lock)$/i.test(path)) return false
  return (
    /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path) ||
    /(?:^|\/)(?:__tests__|__mocks__|fixtures?|seeds?|test-utils|e2e|docs|test|_golden|dev)\//.test(path) ||
    /(?:^|\/)(?:seed|fixture|mock|sample)[^/]*\.[cm]?[jt]sx?$/.test(path) ||
    /\.md$/.test(path)
  )
}

/**
 * A day cut out of a stored moment (`paidAt.slice(0, 10)`, `createdAt.split('T')`): that is the
 * UTC day, so a morning in Nepal reads as the day before. `schoolDayOf` gives the school's day.
 */
const MOMENT_CUT = /\b\w*(?:At|Timestamp)\b(?:\s*(?:\?\?|\|\|)\s*[\w.?'"]+)*\s*\)?\??\.(?:(?:slice|substring)\(\s*0\s*,\s*10\s*\)|split\(\s*['"]T['"]\s*\))/

export function cutsDayFromMoment(line) {
  return MOMENT_CUT.test(line)
}
