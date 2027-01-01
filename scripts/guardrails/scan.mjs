/**
 * Per-file guardrail scan, shared by the ratchet (scripts/check-guardrails.mjs)
 * and the design gate (scripts/design-gate/gate.mjs), so both read code the same way.
 */
import ts from 'typescript'
import {
  cutsDayFromMoment,
  findAiMentions,
  findColourLiteralClasses,
  findFirstPerson,
  findGradientClasses,
  findLoopingSkeletonClasses,
  findHonorifics,
  findLegacyStatusChips,
  findLegacySelects,
  findRollWording,
  findSlopTags,
  findTertiaryOnTertiary,
  findWelcomeBanners,
  hasDisplayClass,
  hasFigureClass,
  isCardElement,
  isColourValue,
  isCountryBranch,
  isHeadingLike,
  isIconTile,
  isReactSpringSpecifier,
  isRowOrControl,
  isStatTileTag,
  isUppercaseMicroLabel,
} from './matchers.mjs'
import { allowedLines, extractClassGroups, extractClassVariants, extractCopy, extractSpecifiers, findDisplayInRows, findLayoutSlop, flattenLocale, parse } from './extract.mjs'

export const COPY_CHECKS = [
  ['copy/slop-tags', findSlopTags],
  ['copy/no-ai', findAiMentions],
  ['copy/welcome-banner', findWelcomeBanners],
  ['voice/honorifics', findHonorifics],
  ['voice/roll', findRollWording],
  ['voice/first-person', findFirstPerson],
]

/** Rules checked in every locale, not only English. */
const ALL_LANGUAGES = new Set(['voice/honorifics', 'voice/roll', 'copy/welcome-banner'])

export const SOURCE_RULES = [
  ...COPY_CHECKS.map(([id]) => id),
  'style/uppercase-microlabel',
  'style/decorative-gradient',
  'style/looping-skeleton',
  'style/colour-literal',
  'style/stat-tiles',
  'style/boxed-card',
  'style/second-filled-button',
  'style/icon-in-tile-head',
  'style/equal-tile-grid',
  'style/row-icon-tile',
  'type/display-in-rows',
  'style/tertiary-on-tertiary',
  'deps/no-react-spring',
  'boundaries/country-branch',
  'ui/legacy-status-chip',
  'ui/legacy-select',
  'edfi/local-dto',
  'dates/day-cut-from-moment',
]

/**
 * An API shape declared in the frontend (`interface FooResponse`, `type BarDto`). Ed-Fi is the
 * constitution: API shapes come from @aibrains/shared-types. An unpublished DTO is a reviewed
 * exception: `// guardrail-allow edfi/local-dto: #2200 Q<n>` until it moves to shared-types.
 */
const LOCAL_DTO = /^\s*(?:export\s+)?(?:declare\s+)?(?:interface|type)\s+(\w+(?:Response|Dto|DTO))\b/

/** The theme package defines the colour tokens, so literals are its job. */
const COLOUR_HOME = /(?:^|\/)packages\/theme\//

/** Findings `{ id, line, detail }` for one TS/TSX file, after `guardrail-allow` comments. */
export function scanSource(path, src) {
  const sf = parse(path, src)
  const out = []
  const cache = new Map()
  const allowed = (id, line) => {
    if (!cache.has(id)) cache.set(id, allowedLines(src, id))
    return cache.get(id).has(line)
  }
  const add = (id, line, detail) => {
    if (!allowed(id, line)) out.push({ id, line, detail })
  }

  for (const { line, text } of extractCopy(sf)) {
    for (const [id, check] of COPY_CHECKS) for (const hit of check(text)) add(id, line, `"${hit}" in "${text.slice(0, 80)}"`)
  }

  const colourHome = COLOUR_HOME.test(path.split('\\').join('/'))
  for (const { line, text } of extractClassGroups(sf)) {
    if (isUppercaseMicroLabel(text)) add('style/uppercase-microlabel', line, text.replace(/\s+/g, ' ').trim().slice(0, 100))
    for (const cls of findGradientClasses(text)) add('style/decorative-gradient', line, cls)
    for (const cls of findLoopingSkeletonClasses(text)) add('style/looping-skeleton', line, cls)
    if (!colourHome) for (const cls of findColourLiteralClasses(text)) add('style/colour-literal', line, `${cls} — use a theme token`)
  }

  if (!colourHome) {
    const visit = (node) => {
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && isColourValue(node.text)) {
        add('style/colour-literal', sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, `"${node.text}" — use a theme token`)
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }

  for (const { line, tag, within } of findDisplayInRows(sf, { isDisplay: hasDisplayClass, isRowOrControl })) {
    add('type/display-in-rows', line, `display face on <${tag}>${tag === within ? '' : ` inside <${within}>`}`)
  }

  for (const { line, variants } of extractClassVariants(sf)) {
    const states = [...new Set(variants.flatMap(findTertiaryOnTertiary))]
    if (states.length) add('style/tertiary-on-tertiary', line, states.map((s) => s || 'resting').join(', '))
  }

  for (const { id, line, detail } of findLayoutSlop(sf, { isCardElement, hasFigureClass, isStatTileTag, isIconTile, isHeadingLike })) add(id, line, detail)

  for (const { line, spec } of extractSpecifiers(sf)) {
    if (isReactSpringSpecifier(spec)) add('deps/no-react-spring', line, `imports ${spec}`)
  }

  src.split('\n').forEach((text, i) => {
    if (cutsDayFromMoment(text)) add('dates/day-cut-from-moment', i + 1, `${text.trim().slice(0, 100)} — use schoolDayOf from @edforge/date-utils`)
    if (isCountryBranch(text)) add('boundaries/country-branch', i + 1, text.trim())
    for (const tag of findLegacyStatusChips(text)) add('ui/legacy-status-chip', i + 1, `<${tag}> — use StatusWord`)
    for (const tag of findLegacySelects(text)) add('ui/legacy-select', i + 1, `<${tag}> — use NativeSelect (ruling 00:26)`)
    const dto = text.match(LOCAL_DTO)
    if (dto) add('edfi/local-dto', i + 1, `${dto[1]} — import the shape from @aibrains/shared-types`)
  })
  return out
}

/** Findings `{ id, key, detail }` for one locale file's parsed JSON. */
export function scanLocale(lang, tree) {
  const out = []
  for (const { key, text } of flattenLocale(tree)) {
    for (const [id, check] of COPY_CHECKS) {
      if (lang !== 'en' && !ALL_LANGUAGES.has(id)) continue
      for (const hit of check(text)) out.push({ id, key, detail: `"${hit}" in "${text.slice(0, 80)}"` })
    }
  }
  return out
}
