/**
 * The dock fits a 375 px phone with its longest active name, in English and
 * Nepali (#756 §4.1). jsdom has no layout, so the dock's geometry is pinned to
 * the classes it reads from, and each name's width was measured once in
 * Chromium at 15 px / 600 (Inter Variable; Noto Sans Devanagari). Changing a
 * class below, or adding or translating a dock name, fails here until the
 * new width is measured and added.
 */
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import enNav from '../../../../../../packages/i18n/src/locales/en/nav.json'
import neNav from '../../../../../../packages/i18n/src/locales/ne/nav.json'
import { dockNavGroups } from '../../../lib/phone-dock'
import type { PhonePersona } from '../../../lib/phone-persona'

const HERE = dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(resolve(HERE, '../PhoneDock.tsx'), 'utf8')

const PHONE = 375

/** Each number is read from the class beside it. */
const GEOMETRY = {
  insets: { px: 10 + 10, cls: 'pl-[max(10px,var(--safe-left))] pr-[max(10px,var(--safe-right))]' },
  rowGap: { px: 10, cls: 'items-center gap-2.5 pb-' },
  circle: { px: 54, cls: 'h-13.5 w-13.5' },
  capsuleEdge: { px: 0.5 + 0.5, cls: 'ef-glass-edge pointer-events-auto flex min-w-0' },
  capsulePadding: { px: 4 + 4, cls: 'rounded-[30px] p-1' },
  tabGap: { px: 2, cls: 'items-center gap-0.5 rounded-[30px]' },
  inactiveTab: { px: 11 + 24 + 11, cls: 'min-w-11.5 max-w-16 flex-none px-2.75' },
  // The active pill's sides match an inactive tab's (11 px), and its icon sits 4 px from the name, so "Classrooms" fits (S7-10).
  activeChrome: { px: 11 + 24 + 4 + 11, cls: 'gap-1 bg-[rgb(var(--tint-soft))] px-2.75' },
  icon: { px: 24, cls: 'className="h-6 w-6" strokeWidth={active' },
  labelSize: { px: 15, cls: "'overflow-hidden whitespace-nowrap text-phone-subhead'" },
} as const

/** Measured in Chromium 1243, 15 px, weight 600. */
const MEASURED: Record<string, number> = {
  Today: 43.4,
  Academics: 80.8,
  People: 49.7,
  Finance: 57.3,
  Classes: 57.2,
  Classrooms: 85.7,
  Students: 65.1,
  Payments: 71.7,
  Accounts: 69.1,
  Overview: 69.1,
  Exams: 48,
  Invoices: 60.5,
  Staff: 34.8,
  Leave: 42.8,
  Attendance: 83.7,
  आज: 28,
  शैक्षिक: 38.7,
  व्यक्तिहरू: 56.6,
  वित्त: 23.8,
  कक्षाहरू: 48.4,
  // Scaled to this table's Devanagari basis from a side-by-side reading against कक्षाहरू (42 → 48.4).
  कक्षाकोठा: 57.4,
  विद्यार्थी: 41.9,
  भुक्तानी: 46.1,
  खाताहरू: 50.8,
  सिंहावलोकन: 72.2,
  परीक्षाहरू: 55.9,
  इनभ्वाइसहरू: 75.3,
  कर्मचारी: 46.5,
  बिदा: 25.7,
  हाजिरी: 38.9,
}

/** The widest dock with `places` places and the active one named `label` (Level 1 with the account circle, or Level 2 with the lead circle). */
function dockWidth(places: number, label: number): number {
  const g = GEOMETRY
  const capsule = g.capsuleEdge.px + g.capsulePadding.px + (places - 1) * g.tabGap.px + (places - 1) * g.inactiveTab.px + g.activeChrome.px + label
  return g.insets.px + g.circle.px + g.rowGap.px + capsule
}

describe('the dock at 375 px', () => {
  it('reads its geometry from the classes PhoneDock renders', () => {
    for (const { cls } of Object.values(GEOMETRY)) expect(SOURCE).toContain(cls)
    expect(GEOMETRY.labelSize.px).toBe(15)
  })

  const personas: PhonePersona[] = ['admin', 'principal', 'teacher', 'accountant']
  const cases = (['en', 'ne'] as const).flatMap((lang) => {
    const tabs = (lang === 'en' ? enNav : neNav).phoneTabs as Record<string, string>
    return personas.flatMap((persona) => {
      const items = dockNavGroups(persona)[0].items
      const lead = persona === 'admin' || persona === 'principal'
      // A school lead's docks show four places on either level; a teacher's and an accountant's three.
      return items.map((item) => [lang, persona, tabs[item.label], lead ? 4 : 3] as const)
    })
  })

  it.each(cases)('%s, %s: "%s" active among %i places fits', (_lang, _persona, label, places) => {
    expect(label, 'every dock name is translated').toBeTruthy()
    const width = MEASURED[label]
    expect(width, `measure "${label}" at 15 px / 600 and add it to MEASURED`).toBeDefined()
    expect(dockWidth(places, width)).toBeLessThanOrEqual(PHONE)
  })
})
