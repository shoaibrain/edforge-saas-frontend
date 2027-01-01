import { describe, expect, it } from 'vitest'
// @ts-expect-error -- plain ESM script, no type declarations
import { compare, formatReport, lowerBaseline } from './ratchet.mjs'
import {
  countCssDisplayInRows,
  countCssMicroLabels,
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
  findPersonData,
  findWelcomeBanners,
  hasDisplayClass,
  isColourValue,
  isCountryBranch,
  cutsDayFromMoment,
  isPersonDataScope,
  isReactSpringSpecifier,
  isRowOrControl,
  isUppercaseMicroLabel,
  lockfileVersions,
  // @ts-expect-error -- plain ESM script, no type declarations
} from './matchers.mjs'
// @ts-expect-error -- plain ESM script, no type declarations
import { scanSource } from './scan.mjs'
// @ts-expect-error -- plain ESM script, no type declarations
import { allowedLines, extractClassGroups, extractClassVariants, extractCopy, extractSpecifiers, findDisplayInRows, parse } from './extract.mjs'

describe('ratchet', () => {
  it('passes when every count is at or below its baseline', () => {
    const r = compare({ a: 3, b: 2 }, { a: 3, b: 1 })
    expect(r.ok).toBe(true)
    expect(r.regressions).toEqual([])
    expect(r.improvements.map((x: { id: string }) => x.id)).toEqual(['b'])
  })

  it('fails when any count rises', () => {
    const r = compare({ a: 3, b: 2 }, { a: 4, b: 0 })
    expect(r.ok).toBe(false)
    expect(r.regressions).toEqual([{ id: 'a', base: 3, now: 4, status: 'up' }])
  })

  it('treats a rule missing from the baseline as 0, so new rules are hard rules', () => {
    expect(compare({}, { fresh: 0 }).ok).toBe(true)
    expect(compare({}, { fresh: 1 }).ok).toBe(false)
  })

  it('lowers the baseline and never raises it', () => {
    expect(lowerBaseline({ a: 3, b: 2, gone: 5 }, { a: 1, b: 9 })).toEqual({ a: 1, b: 2 })
  })

  it('records a rule new to the baseline at its current count', () => {
    expect(lowerBaseline({ a: 1 }, { a: 1, added: 4 })).toEqual({ a: 1, added: 4 })
  })

  it('reports regressions with findings and tells how to lock in a fall', () => {
    const out = formatReport(compare({ a: 0, b: 5 }, { a: 2, b: 3 }), { findings: { a: ['x.tsx:1  one', 'y.tsx:2  two'] }, limit: 1 })
    expect(out).toContain('✖ a: 2 (baseline 0)')
    expect(out).toContain('x.tsx:1  one')
    expect(out).toContain('… and 1 more')
    expect(out).toContain('b 5→3')
    expect(out).toContain('pnpm check:guardrails --update')
  })
})

describe('dates/day-cut-from-moment', () => {
  it('finds a day cut out of a stored moment, not out of a plain date', () => {
    for (const line of ['p.paidAt.slice(0, 10)', "(p.paidAt ?? p.createdAt ?? '').slice(0, 10)", "row.createdAt?.split('T')[0]", 'v.updatedAt.substring(0,10)']) expect(cutsDayFromMoment(line)).toBe(true)
    for (const line of ['dueDate.slice(0, 10)', 'new Date().toISOString().slice(0, 10)', 'schoolDayOf(p.paidAt, zone)']) expect(cutsDayFromMoment(line)).toBe(false)
  })
})

describe('copy matchers', () => {
  it('flags unfinished-product tags', () => {
    expect(findSlopTags('Coming soon')).toEqual(['Coming soon'])
    expect(findSlopTags('Exports — coming soon')).toEqual(['coming soon'])
    expect(findSlopTags('(Beta)')).toEqual(['(Beta)'])
    expect(findSlopTags('Planned')).toEqual(['Planned'])
    expect(findSlopTags('Soon')).toEqual(['Soon'])
    expect(findSlopTags('Fees due soon')).toEqual([])
    expect(findSlopTags('Planned lessons this week')).toEqual([])
  })

  it('flags the word AI only as a word', () => {
    expect(findAiMentions('Ask AI for a summary')).toEqual(['AI'])
    expect(findAiMentions('AI-powered')).toEqual([])
    expect(findAiMentions('Email the guardian')).toEqual([])
    expect(findAiMentions('{{AI}}')).toEqual([])
  })

  it('flags honorifics in English and Nepali (voice.py port)', () => {
    expect(findHonorifics('Namaste, Ramesh ji')).toEqual(['Namaste', 'ji'])
    expect(findHonorifics('Respected sir')).toEqual(['Respected', 'sir'])
    expect(findHonorifics('नमस्कार हजुर')).toEqual(['नमस्कार', 'हजुर'])
    expect(findHonorifics('आदरणीय अभिभावक')).toEqual(['आदरणीय'])
    expect(findHonorifics('Desired outcome')).toEqual([])
    expect(findHonorifics('सरकारी विद्यालय')).toEqual([])
  })

  it('flags Roll for attendance but keeps roll numbers and roll back', () => {
    expect(findRollWording('Roll')).toEqual(['Roll'])
    expect(findRollWording('Take roll')).toEqual(['roll'])
    expect(findRollWording('Roll call for Grade 5')).toEqual(['Roll call'])
    expect(findRollWording('{{count}} on the roll at some point')).toEqual(['roll'])
    expect(findRollWording('रोलमा रहेका {{total}} मध्ये')).toEqual(['रोलमा'])
    expect(findRollWording('Roll {{roll}}')).toEqual(['Roll'])
    expect(findRollWording('Search by name, roll or student ID')).toEqual(['roll'])
    expect(findRollWording('Roll numbers')).toEqual(['Roll numbers'])
    expect(findRollWording('रोल नं.')).toEqual(['रोल'])
    expect(findRollWording('विद्यालय पात्रोले यो दिन बिदा देखाउँछ।')).toEqual([])
    expect(findRollWording('Payroll')).toEqual([])
    expect(findRollWording('Rollcall')).toEqual(['Rollcall'])
    expect(findRollWording('Roll back the change')).toEqual([])
    expect(findRollWording("A failure doesn't roll back the others")).toEqual([])
  })

  it('flags first-person plural', () => {
    expect(findFirstPerson("We've saved our changes")).toEqual(["We've", 'our'])
    expect(findFirstPerson('Answer the weekly survey')).toEqual([])
    expect(findFirstPerson('{{our}}')).toEqual([])
  })
})

describe('style matchers', () => {
  it('finds uppercase micro-labels', () => {
    expect(isUppercaseMicroLabel('text-xs font-semibold uppercase tracking-wide')).toBe(true)
    expect(isUppercaseMicroLabel('uppercase text-2xs')).toBe(true)
    expect(isUppercaseMicroLabel('sm:uppercase text-[10px]')).toBe(true)
    expect(isUppercaseMicroLabel('uppercase text-lg')).toBe(false)
    expect(isUppercaseMicroLabel('text-xs tracking-wide')).toBe(false)
  })

  it('finds decorative gradients', () => {
    expect(findGradientClasses('rounded bg-gradient-to-br from-a to-b')).toEqual(['bg-gradient-to-br'])
    expect(findGradientClasses('hover:bg-linear-to-t')).toEqual(['bg-linear-to-t'])
    expect(findGradientClasses('bg-surface')).toEqual([])
  })

  it('finds looping skeletons', () => {
    expect(findLoopingSkeletonClasses('h-4 animate-pulse rounded')).toHaveLength(1)
    expect(findLoopingSkeletonClasses('v2-skeleton-pulse h-3')).toEqual(['v2-skeleton-pulse'])
    expect(findLoopingSkeletonClasses('animate-shimmer')).toEqual(['animate-shimmer'])
    expect(findLoopingSkeletonClasses('animate-spin bg-tertiary')).toEqual([])
  })

  it('finds text-tertiary on an opaque background-tertiary in the same state', () => {
    expect(findTertiaryOnTertiary('rounded bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]')).toEqual([''])
    expect(findTertiaryOnTertiary('bg-background-tertiary text-text-tertiary')).toEqual([''])
    expect(findTertiaryOnTertiary('hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-tertiary))]')).toEqual(['hover:'])
    expect(findTertiaryOnTertiary('bg-[repeating-linear-gradient(135deg,rgb(var(--background-tertiary))_0_5px,rgb(var(--background-primary))_5px_10px)] text-[rgb(var(--text-tertiary))]')).toEqual([''])
    expect(findTertiaryOnTertiary('bg-[rgb(var(--background-tertiary))] placeholder:text-[rgb(var(--text-tertiary))]')).toEqual(['placeholder:'])
  })

  it('finds resting text-tertiary on an element whose interactive fill is background-tertiary', () => {
    expect(findTertiaryOnTertiary('text-[rgb(var(--text-tertiary))] data-[focus]:bg-[rgb(var(--background-tertiary))]')).toEqual(['data-[focus]:'])
    expect(findTertiaryOnTertiary('text-text-tertiary hover:bg-background-tertiary')).toEqual(['hover:'])
    expect(findTertiaryOnTertiary('text-[rgb(var(--text-tertiary))] focus:bg-[rgb(var(--background-tertiary))] data-[selected]:bg-[rgb(var(--background-tertiary))]')).toEqual(['focus:', 'data-[selected]:'])
  })

  it('leaves the allowed neighbours of that pairing alone', () => {
    expect(findTertiaryOnTertiary('bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')).toEqual([])
    expect(findTertiaryOnTertiary('bg-[rgb(var(--background-tertiary)/0.5)] text-[rgb(var(--text-tertiary))]')).toEqual([])
    expect(findTertiaryOnTertiary('text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]')).toEqual([])
    expect(findTertiaryOnTertiary('bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))]')).toEqual([])
  })

  it('counts CSS micro-label blocks', () => {
    expect(countCssMicroLabels('.a{text-transform:uppercase;letter-spacing:.1em}.b{text-transform:uppercase}')).toBe(1)
  })
})

describe('ui matchers', () => {
  it('counts StatusBadge and StatusPill tags, not StatusWord or imports', () => {
    expect(findLegacyStatusChips('<StatusBadge tone="success">Paid</StatusBadge> <StatusPill variant="paid" />')).toEqual(['StatusBadge', 'StatusPill'])
    expect(findLegacyStatusChips('<StatusWord tone="success" label="Paid" /> import { StatusBadge } from "@edforge/ui"')).toEqual([])
    expect(findLegacyStatusChips('<StatusBadgeRow />')).toEqual([])
  })

  it('counts the listbox Select and SelectField, not NativeSelect or Select.Option-style members', () => {
    expect(findLegacySelects('<Select label="Grade" /> <SelectField name="g" />')).toEqual(['Select', 'SelectField'])
    expect(findLegacySelects('<NativeSelect label="Grade" /> <SelectControl /> <Select.Item /> import { Select } from "@edforge/ui"')).toEqual([])
  })
})

describe('boundary and dependency matchers', () => {
  it('flags NPL branches but not comments, data keys or allowed lines', () => {
    expect(isCountryBranch("if (country === 'NPL') {")).toBe(true)
    expect(isCountryBranch("  case 'NPL':")).toBe(true)
    expect(isCountryBranch("'NPL' !== country")).toBe(true)
    expect(isCountryBranch("// country === 'NPL' falls back")).toBe(false)
    expect(isCountryBranch("const d = { NPL: 'Nepal' }")).toBe(false)
    expect(isCountryBranch("if (c === 'NPL') { // allow-country-branch: address form")).toBe(false)
  })

  it('reads every lucide-react version from a pnpm lockfile', () => {
    const lock = 'packages:\n\n  lucide-react@0.468.0:\n    resolution: {}\n\n  lucide-react@0.561.0(react@19.2.5):\n    x\n  lucide-react@0.468.0(react@19.2.5):\n'
    expect(lockfileVersions(lock, 'lucide-react')).toEqual(['0.468.0', '0.561.0'])
  })

  it('recognises react-spring specifiers', () => {
    expect(isReactSpringSpecifier('@react-spring/web')).toBe(true)
    expect(isReactSpringSpecifier('react-spring')).toBe(true)
    expect(isReactSpringSpecifier('framer-motion')).toBe(false)
  })
})

describe('source extraction', () => {
  const src = [
    "import { x } from '../../academics/src/router'",
    'export function P({ t }) {',
    '  return (',
    '    <Card title="Coming soon" className={cn("uppercase", "tracking-wide")}>',
    "      We saved it {ok ? 'Done' : 'Beta'}",
    "      {t('k.key', 'Our default')}",
    '    </Card>',
    '  )',
    '}',
    "const nav = [{ label: 'Planned', status: 'planned' }]",
    "const lazy = () => import('../../finance/src/x')",
  ].join('\n')
  const sf = parse('/tmp/P.tsx', src)

  it('extracts copy, not keys, class names or imports', () => {
    const copy = extractCopy(sf).map((c: { text: string }) => c.text)
    expect(copy).toEqual(expect.arrayContaining(['Coming soon', 'We saved it', 'Done', 'Beta', 'Our default', 'Planned']))
    expect(copy).not.toContain('k.key')
    expect(copy).not.toContain('planned')
    expect(copy).not.toContain('uppercase')
  })

  it('groups the strings of one cn() call into one class list', () => {
    const groups = extractClassGroups(sf).map((g: { text: string }) => g.text)
    expect(groups.some((g: string) => isUppercaseMicroLabel(g))).toBe(true)
  })

  it('reads the arms of a ternary as separate class lists, each with the always-present classes', () => {
    const tsx = [
      'const A = () => <span className={cn("rounded px-2", on ? "bg-[rgb(var(--background-tertiary))]" : "text-[rgb(var(--text-tertiary))]")} />',
      'const B = () => <span className={`p-1 text-[rgb(var(--text-tertiary))] ${open ? "bg-[rgb(var(--background-tertiary))]" : ""}`} />',
    ].join('\n')
    const variants = extractClassVariants(parse('/tmp/V.tsx', tsx))
    const hits = variants.filter((v: { variants: string[] }) => v.variants.some((c) => findTertiaryOnTertiary(c).length)).map((v: { line: number }) => v.line)
    expect(hits).toEqual([2])
  })

  it('extracts static and dynamic import specifiers', () => {
    expect(extractSpecifiers(sf).map((s: { spec: string }) => s.spec)).toEqual(['../../academics/src/router', '../../finance/src/x'])
  })

  it('honours guardrail-allow on the line and the line below', () => {
    const allowed = allowedLines('a\n// guardrail-allow voice/first-person: quoted legal text\nb\nc', 'voice/first-person')
    expect([...allowed].sort()).toEqual([2, 3])
    expect(allowedLines('// guardrail-allow voice: all voice rules\n', 'voice/roll').has(1)).toBe(true)
  })
})

describe('Anek only in titles (type/display-in-rows)', () => {
  const find = (src: string) =>
    findDisplayInRows(parse('x.tsx', src), { isDisplay: hasDisplayClass, isRowOrControl }).map((f: { tag: string; within: string }) => `${f.tag}@${f.within}`)

  it('knows the display classes, with or without a breakpoint', () => {
    expect(hasDisplayClass('m-0 large-title md:title-1')).toBe(true)
    expect(hasDisplayClass('figure tabular-nums')).toBe(true)
    expect(hasDisplayClass('text-base font-semibold')).toBe(false)
    expect(hasDisplayClass('figure-caption')).toBe(false)
  })

  it('leaves titles and figures alone', () => {
    expect(find(`<section><h1 className="large-title">Today</h1><b className={cn('figure', x)}>94%</b></section>`)).toEqual([])
  })

  it('finds the display face on a button, in a row, in a cell or in a kit row', () => {
    expect(find(`<button className="title-2">Save</button>`)).toEqual(['button@button'])
    expect(find(`<tr><td><span className={cn('figure', y)}>12</span></td></tr>`)).toEqual(['span@tr'])
    expect(find(`<div role="row"><span style={{ fontFamily: 'var(--font-display)' }}>A</span></div>`)).toEqual(['span@div'])
    expect(find(`<ListRow title={<span className="ef-display">Aarav</span>} />`)).toEqual(['span@ListRow'])
    expect(find(`<ListRow><span className="ef-display">Aarav</span></ListRow>`)).toEqual(['span@ListRow'])
  })

  it('counts CSS rules that put the display face on rows and controls', () => {
    expect(countCssDisplayInRows('.t h1 { font-family: var(--font-display); }')).toBe(0)
    expect(countCssDisplayInRows('.tbl td b { font-family: var(--font-display); }')).toBe(1)
    expect(countCssDisplayInRows('button.big, .x { font: 650 15px/18px var(--font-display); }')).toBe(1)
    expect(countCssDisplayInRows("li .n { font-family: 'Anek Latin', sans-serif; }")).toBe(1)
    expect(countCssDisplayInRows('label { font-family: var(--font-sans); }')).toBe(0)
  })
})

describe('design gate anti-slop rules (scan.mjs)', () => {
  const ids = (src: string, path = 'apps/x/src/a.tsx') => scanSource(path, src).map((f: { id: string; line: number }) => `${f.id}@${f.line}`)

  it('finds colour literals in classes and strings, but not token forms', () => {
    expect(findColourLiteralClasses('text-gray-500 hover:bg-white border-[#ff0000] bg-[rgb(12_3_4)] text-[rgb(var(--text-primary))] bg-background-secondary')).toEqual([
      'text-gray-500',
      'bg-white',
      'border-[#ff0000]',
      'bg-[rgb(12_3_4)]',
    ])
    expect(isColourValue('#1a2b3c')).toBe(true)
    expect(isColourValue('rgb(20, 184, 166)')).toBe(true)
    expect(isColourValue('rgb(var(--x))')).toBe(false)
    expect(isColourValue('#heading')).toBe(false)
    expect(ids('const c = "#fff"', 'packages/theme/src/a.ts')).toEqual([])
  })

  it('finds greeting banners in both languages, not the word welcome in a sentence', () => {
    expect(findWelcomeBanners('Good morning, {{name}}')).toEqual(['Good morning'])
    expect(findWelcomeBanners('Welcome back')).toEqual(['Welcome back'])
    expect(findWelcomeBanners('Welcome, {{name}}!')).toEqual(['Welcome'])
    expect(findWelcomeBanners('Send a welcome email to new families')).toEqual([])
    expect(findWelcomeBanners('शुभ प्रभात')).toEqual(['शुभ प्रभात'])
    expect(findWelcomeBanners('EdForge मा स्वागत छ')).toEqual(['मा स्वागत'])
    expect(findWelcomeBanners('सुझाव स्वागत छ')).toEqual([])
  })

  it('finds stat tiles: the old components and figure cards side by side', () => {
    expect(ids('<StatBand metrics={m} />')).toEqual(['style/stat-tiles@1'])
    const mapped = `<div>{xs.map((x) => (
      <div key={x} className="rounded-xl border bg-background-secondary p-4"><span className="text-3xl">{x}</span></div>
    ))}</div>`
    expect(ids(mapped)).toEqual(['style/stat-tiles@2'])
    expect(ids('<div className="rounded-xl border bg-background-secondary"><span className="text-3xl">4</span></div>')).toEqual([])
  })

  it('finds a card inside a card, not a divider inside one', () => {
    expect(ids('<Card>\n<div className="rounded-lg border bg-background-primary p-3" />\n</Card>')).toEqual(['style/boxed-card@2'])
    expect(ids('<Card>\n<div className="rounded-lg border-t p-3" />\n</Card>')).toEqual([])
  })

  it('finds a second filled button that renders with the first', () => {
    expect(ids('<div>\n<Button>Save</Button>\n<Button variant="danger">Delete</Button>\n</div>')).toEqual(['style/second-filled-button@3'])
    expect(ids('<div>\n<Button>Save</Button>\n<Button variant="ghost">Cancel</Button>\n</div>')).toEqual([])
    expect(ids('<div>{a ? <Button>Save</Button> : <Button>Next</Button>}</div>')).toEqual([])
    expect(ids("<div>{step === 'a' && <Button>Start</Button>}{step === 'b' && <Button>Done</Button>}</div>")).toEqual([])
    expect(ids('<div><Button>Save</Button><Sheet footer={<Button>Done</Button>} /></div>')).toEqual([])
  })

  it('finds an icon alone in a filled tile beside a heading, not a row icon', () => {
    const head = `import { Users } from 'lucide-react'
<div>
  <div className="grid size-10 rounded-xl bg-background-tertiary"><Users /></div>
  <h2>Staff</h2>
</div>`
    expect(ids(head)).toEqual(['style/icon-in-tile-head@3'])
    expect(ids(head.replace('<h2>Staff</h2>', '<span className="text-sm">Staff</span>'))).toEqual([])
  })

  it('finds equal icon tiles in a grid, not a list of cards or a grid of figures', () => {
    const grid = `import { Users, Wallet, Bus } from 'lucide-react'
<div className="grid grid-cols-3 gap-4">
  <a className="rounded-xl border bg-background-secondary p-4"><Users />Staff</a>
  <a className="rounded-xl border bg-background-secondary p-4"><Wallet />Fees</a>
  <a className="rounded-xl border bg-background-secondary p-4"><Bus />Buses</a>
</div>`
    expect(ids(grid)).toEqual(['style/equal-tile-grid@3'])
    expect(ids(grid.replace('grid grid-cols-3 gap-4', 'flex flex-col gap-2'))).toEqual([])
    const mapped = `import { Users } from 'lucide-react'
<div className="grid sm:grid-cols-2 lg:grid-cols-4">{xs.map((x) => (
  <div key={x} className="rounded-xl border bg-background-secondary p-4"><Users />{x}</div>
))}</div>`
    expect(ids(mapped)).toEqual(['style/equal-tile-grid@3'])
  })

  it('finds the same glyph in a tile on every row, not a glyph that tells rows apart', () => {
    const rows = `import { BookOpen } from 'lucide-react'
<ul>{courses.map((c) => (
  <li key={c.id}><span className="grid size-8 rounded-lg bg-background-tertiary"><BookOpen /></span>{c.name}</li>
))}</ul>`
    expect(ids(rows)).toEqual(['style/row-icon-tile@3'])
    expect(ids(rows.replace('<BookOpen />', '<Glyph kind={c.kind} />'))).toEqual([])
    expect(ids(rows.replace('<span className', '{c.person ? <Avatar /> : <span className').replace('</span>{c.name}', '</span>}{c.name}'))).toEqual([])
    expect(ids(rows.replace('{courses.map((c) => (', '{(').replace('))}</ul>', ')}</ul>').replace('key={c.id}', ''))).toEqual([])
  })

  it('honours guardrail-allow for the new rules', () => {
    expect(ids('// guardrail-allow style/stat-tiles: legacy, removed in FS-21\n<StatBand metrics={m} />')).toEqual([])
  })
})

describe('Ed-Fi typed data (edfi/local-dto)', () => {
  const dto = (src: string) => scanSource('apps/x/src/a.ts', src).filter((f) => f.id === 'edfi/local-dto').map((f) => f.line)

  it('flags an API shape declared in the frontend', () => {
    expect(dto('export interface StudentResponseDto { id: string }')).toEqual([1])
    expect(dto('type FeeListResponse = { items: [] }')).toEqual([1])
  })

  it('leaves view models and imports alone', () => {
    expect(dto("import type { StudentResponseDto } from '@aibrains/shared-types'\ninterface StudentRow { id: string }")).toEqual([])
  })

  it('accepts a reviewed exception naming the backend ask', () => {
    expect(dto('// guardrail-allow edfi/local-dto: #2200 Q14\nexport interface CloseSectionResponse { ok: boolean }')).toEqual([])
  })
})

describe('privacy/person-data', () => {
  // Built from parts so this file holds no value the rule would flag.
  const mobile = '98' + '17263540'
  const id = '7310' + '48562719' + '3846'
  const mail = 'pat.lee@' + 'mailhost.org'
  const nanp = '(303) 816' + '-4729'

  it('flags an id-like number, a phone number and an email on an ordinary domain', () => {
    expect(findPersonData(`{ emisStudentId: '${id}' }`)).toEqual([`id-like number ${id}`])
    expect(findPersonData(`phone: '${mobile}'`)).toEqual([`phone number ${mobile}`])
    expect(findPersonData(`phone: '+977-${mobile}'`)).toEqual([`phone number ${mobile}`])
    expect(findPersonData(`call ${nanp}`)).toEqual([`phone number ${nanp}`])
    expect(findPersonData(`email: '${mail}'`)).toEqual([`email ${mail}`])
    expect(findPersonData(`number: 'S-${id}'`)).toEqual([`id-like number ${id}`])
    expect(findPersonData(`number: 'ARS-2026-${id}'`)).toEqual([`id-like number ${id}`])
    expect(findPersonData(`number: '2026-${id}'`)).toEqual([`id-like number ${id}`])
  })

  it('leaves the last part of a UUID alone', () => {
    expect(findPersonData(`'7d4a1f9e-2b3c-4d5e-8f60-${'3246' + '92236306'}'`)).toEqual([])
  })

  it('passes invented filler numbers and reserved or own domains', () => {
    for (const ok of ['1000000010000043', '9800000000', '9841000001', '9801112223', '(303) 555-0147', '1234567890123'])
      expect(findPersonData(`'${ok}'`)).toEqual([])
    for (const ok of ['asha@school.example', 'a@b.test', 'x@alderridge.example', 'admin@e2e.edforge.local', 'o@example.ie', 'success@simulator.amazonses.com'])
      expect(findPersonData(`'${ok}'`)).toEqual([])
    expect(findPersonData(`lucide-react@0.468.0(react@19.2.5)`)).toEqual([])
  })

  it('reads tests, fixtures, seeds, mocks, test, golden and dev pages, e2e and docs, and not shipped source', () => {
    for (const p of ['apps/x/src/a.test.tsx', 'apps/x/src/__tests__/a.ts', 'test-utils/fixtures/s.ts', 'e2e/tests/a.spec.ts', 'docs/a.md', 'scripts/seed-school.mjs', 'README.md', 'apps/shell/src/test/personas.ts', 'apps/shell/src/pages/_golden/staff.tsx', 'apps/shell/src/pages/dev/import/fixture.ts', 'apps/x/src/lib/mock-data.ts', 'apps/x/src/sampleRoster.tsx'])
      expect(isPersonDataScope(p)).toBe(true)
    for (const p of ['apps/x/src/page.tsx', 'packages/ui/src/index.ts', 'pnpm-lock.yaml', 'docs/shot.png'])
      expect(isPersonDataScope(p)).toBe(false)
  })
})
