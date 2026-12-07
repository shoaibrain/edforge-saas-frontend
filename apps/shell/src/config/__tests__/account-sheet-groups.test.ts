/**
 * The account sheet's groups (#760, phone spec §6.6): the setup and settings
 * items of the modules, regrouped per persona. No row is a new link.
 */
import { describe, expect, it } from 'vitest'
import { ACCOUNT_MENU_GROUPS, ACCOUNT_MENU_SETUP, accountSheetGroups, accountSheetTone, SIDEBAR_MODULES, type NavItem } from '../sidebar-modules'

const moduleItems: NavItem[] = Object.values(SIDEBAR_MODULES).flatMap((m) => m.groups.flatMap((g) => g.items))
const shape = (persona: Parameters<typeof accountSheetGroups>[0]) =>
  accountSheetGroups(persona).map((g) => [g.id, g.items.map((i) => i.href)])

describe('accountSheetGroups', () => {
  it('gives school leads School, Finance and People setup, in the board order', () => {
    const lead = [
      ['school-setup', ['/academics/setup/year', '/academics/setup/periods', '/academics/setup/grades', '/academics/setup/rooms']],
      ['finance-setup', ['/finance/configuration/fee-structures', '/finance/configuration/discount-rules']],
      ['organization', ['/settings/organization/access', '/settings/organization/roles']],
    ]
    expect(shape('admin')).toEqual(lead)
    expect(shape('principal')).toEqual(lead)
  })

  it('gives an accountant Finance setup and You, a teacher You alone', () => {
    const you = ['you', ['/settings/account', '/settings/security', '/settings/preferences']]
    expect(shape('accountant')).toEqual([['finance-setup', ['/finance/configuration/fee-structures', '/finance/configuration/discount-rules']], you])
    expect(shape('teacher')).toEqual([you])
    expect(shape(null)).toEqual([you])
  })

  it('reuses each module item and its rules, changing only the icon', () => {
    for (const group of accountSheetGroups('admin').concat(accountSheetGroups('teacher'))) {
      for (const row of group.items) {
        const source = moduleItems.find((i) => i.id === row.id)!
        const { icon: _sheetIcon, ...rules } = row
        const { icon: _moduleIcon, ...sourceRules } = source
        expect(rules).toEqual(sourceRules)
      }
    }
  })

  it('paints each group in its crayon', () => {
    expect(['school-setup', 'finance-setup', 'organization', 'you'].map(accountSheetTone)).toEqual(['violet', 'gold', 'orange', 'teal'])
  })
})

describe('the avatar menu (S7-06)', () => {
  it('is Settings regrouped: You / This school / Organization, the activity log closing Organization', () => {
    expect(ACCOUNT_MENU_GROUPS.map((g) => [g.id, g.items.map((i) => i.href)])).toEqual([
      ['you', ['/settings/account', '/settings/preferences', '/settings/security']],
      ['this-school', ['/settings/school', '/settings/school/attendance', '/settings/branding']],
      [
        'organization',
        ['/settings/workspace', '/settings/organization', '/settings/organization/access', '/settings/organization/roles', '/settings/audit'],
      ],
    ])
  })

  it('sets up in the modules: the Academics and Finance Setup groups, no new link', () => {
    expect(ACCOUNT_MENU_SETUP.map((g) => g.id)).toEqual(['academics', 'finance'])
    for (const item of [...ACCOUNT_MENU_GROUPS, ...ACCOUNT_MENU_SETUP].flatMap((g) => g.items)) expect(moduleItems).toContain(item)
  })
})
