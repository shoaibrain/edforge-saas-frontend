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
  insets: { px: 8 + 8, cls: 'pl-[max(8px,var(--safe-left))] pr-[max(8px,var(--safe-right))]' },
  rowGap: { px: 10, cls: 'items-center gap-2.5 pb-' },
  circle: { px: 64, cls: 'h-16 w-16' },
  capsuleEdge: { px: 0.5 + 0.5, cls: 'ef-glass-clear pointer-events-auto flex min-w-0 flex-1' },
  capsulePadding: { px: 4 + 4, cls: 'rounded-[30px] p-1' },
  tabGap: { px: 2, cls: 'items-center gap-0.5 rounded-[30px]' },
  equalTabs: { px: 0, cls: 'flex min-w-0 flex-1 basis-0 flex-col' },
  labelSize: { px: 12, cls: 'text-xs leading-4 font-semibold' },
} as const

/** Measured in Chromium 1243, 15 px, weight 600; scaled to the dock's 12 px. Calendar and कैलेन्डर are estimates from the same table's average glyph width. */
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
  Calendar: 62,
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
  पात्रो: 40,
}

/** One tab's width when `places` tabs share the capsule equally. */
function slotWidth(places: number): number {
  const g = GEOMETRY
  const capsule = PHONE - g.insets.px - g.circle.px - g.rowGap.px - g.capsuleEdge.px - g.capsulePadding.px - (places - 1) * g.tabGap.px
  return capsule / places
}

describe('the dock at 375 px', () => {
  it('reads its geometry from the classes PhoneDock renders', () => {
    for (const { cls } of Object.values(GEOMETRY)) expect(SOURCE).toContain(cls)
    expect(GEOMETRY.labelSize.px).toBe(12)
  })

  const personas: PhonePersona[] = ['admin', 'principal', 'vp', 'staff', 'teacher', 'accountant']
  const cases = (['en', 'ne'] as const).flatMap((lang) => {
    const tabs = (lang === 'en' ? enNav : neNav).phoneTabs as Record<string, string>
    return personas.flatMap((persona) => {
      const items = dockNavGroups(persona)[0].items
      const places = Math.min(items.length, 4)
      return items.map((item) => [lang, persona, tabs[item.label], places] as const)
    })
  })

  it.each(cases)('%s, %s: "%s" fits one of %i equal tabs without truncating', (_lang, _persona, label, places) => {
    expect(label, 'every dock name is translated').toBeTruthy()
    const width = MEASURED[label]
    expect(width, `measure "${label}" at 15 px / 600 and add it to MEASURED`).toBeDefined()
    expect((width * GEOMETRY.labelSize.px) / 15).toBeLessThanOrEqual(slotWidth(places))
  })
})
