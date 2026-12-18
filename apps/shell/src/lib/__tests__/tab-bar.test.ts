import { describe, expect, it } from 'vitest'
import { Home } from 'lucide-react'
import { getModuleConfig, type NavItemGroup } from '../../config/sidebar-modules'
import { deriveTabs, matchActiveTab, MAX_TABS, remoteForPath, type TabItem } from '../tab-bar'

const HOME: TabItem = { id: 'home', label: 'Home', href: '/home', icon: Home }

/** What useSecureNavGroups would leave, minus the ids a role cannot see. */
function visible(moduleId: 'home' | 'home-parent' | 'home-student', hidden: string[] = []): NavItemGroup[] {
  return getModuleConfig(moduleId)
    .groups.map((g) => ({ ...g, items: g.items.filter((i) => !hidden.includes(i.id)) }))
    .filter((g) => g.items.length > 0)
}

describe('deriveTabs', () => {
  it('admin: Home, Academics, People, Finance, then Calendar and Settings behind More', () => {
    const { tabs, more } = deriveTabs(HOME, visible('home'))
    expect(tabs.map((t) => t.id)).toEqual(['home', 'academics', 'people', 'finance'])
    expect(more.map((t) => t.id)).toEqual(['calendar', 'settings'])
  })

  it('teacher without billing: no Finance tab, five tabs, nothing behind More', () => {
    const { tabs, more } = deriveTabs(HOME, visible('home', ['finance']))
    expect(tabs.map((t) => t.id)).toEqual(['home', 'academics', 'people', 'calendar', 'settings'])
    expect(more).toEqual([])
  })

  it('parent: overflow moves to More, so Fee Payments and Settings stay reachable', () => {
    const { tabs, more } = deriveTabs(HOME, visible('home-parent'))
    expect(tabs).toHaveLength(MAX_TABS - 1)
    expect(tabs[0].id).toBe('home')
    expect([...tabs, ...more].map((t) => t.id)).toEqual(expect.arrayContaining(['fees', 'settings']))
    expect(tabs.length + 1).toBeLessThanOrEqual(MAX_TABS)
  })

  it('never shows more than five slots for any home module', () => {
    for (const id of ['home', 'home-parent', 'home-student'] as const) {
      const { tabs, more } = deriveTabs(HOME, visible(id))
      expect(tabs.length + (more.length > 0 ? 1 : 0)).toBeLessThanOrEqual(MAX_TABS)
    }
  })
})

describe('deriveTabs with a reserved Account slot', () => {
  it('keeps the last slot free: Home plus three, then More', () => {
    const { tabs, more } = deriveTabs(HOME, visible('home-parent'), 4)
    expect(tabs.length).toBeLessThanOrEqual(4)
    if (more.length) expect(tabs.length).toBe(3)
  })
})

describe('matchActiveTab', () => {
  const layout = deriveTabs(HOME, visible('home'))

  it.each([
    ['/', 'home'],
    ['/home', 'home'],
    ['/academics', 'academics'],
    ['/academics/classrooms/42', 'academics'],
    ['/finance/invoices', 'finance'],
    ['/settings/security', 'more'],
    ['/calendar', 'more'],
    ['/unknown', null],
  ])('%s → %s', (path, expected) => {
    expect(matchActiveTab(path, layout)).toBe(expected)
  })

  it('the Schools hub (/schools) has no tab of its own; with a Schools tab it is that tab', () => {
    expect(matchActiveTab('/schools', layout)).toBeNull()
    const admin: TabItem[] = [HOME, { id: 'schools', label: 'Schools', href: '/schools', icon: Home }]
    expect(matchActiveTab('/schools', { tabs: admin, more: [] })).toBe('schools')
  })

  it('a route behind More marks the More tab', () => {
    const parent = deriveTabs(HOME, visible('home-parent'))
    const hidden = parent.more[0]
    expect(matchActiveTab(hidden.href.split('?')[0], parent)).toBe('more')
  })
})

describe('remoteForPath', () => {
  it('maps module routes to their remote and everything else to none', () => {
    expect(remoteForPath('/academics')).toBe('academics')
    expect(remoteForPath('/people/staff')).toBe('people')
    expect(remoteForPath('/finance?tab=x')).toBe('finance')
    expect(remoteForPath('/settings')).toBeNull()
    expect(remoteForPath('/home')).toBeNull()
  })
})
