/**
 * The phone tabs of the landscape bar and of the students' and parents'
 * portal dock (#711 PR-3). Staff see their persona's 3–4 places (#717 §10.3);
 * students and parents keep their portal module's tabs, with "More" when they
 * do not fit. Every tab passes the sidebar's own ABAC filter.
 */
import { Home } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAuthStore } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'
import { useSecureNavGroups } from './useSecureNavItems'
import { getHomeModuleForSchoolRole, getModuleConfig } from '../config/sidebar-modules'
import { deriveTabs, remoteForPath, type TabItem, type TabLayout } from '../lib/tab-bar'
import { personaTabGroup, phonePersona } from '../lib/phone-persona'
import { preloadAppModule } from '../lib/app-modules'

/** Pressing a module tab fetches that module's remote (idle preloading is off on phones, #711 §9). */
export function preloadFor(href: string): void {
  const remote = remoteForPath(href)
  if (remote) preloadAppModule(remote)
}

export function useTabLayout(slots: number): { tabs: TabItem[]; more: TabItem[]; layout: TabLayout } {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const role = user && activeSchoolId ? user.assignments[activeSchoolId] ?? null : null
  const persona = phonePersona(user, activeSchoolId)
  const groups = useSecureNavGroups(persona ? [personaTabGroup(persona)] : getModuleConfig(getHomeModuleForSchoolRole(role)).groups)
  if (persona) {
    const tabs: TabItem[] = groups
      .flatMap((g) => g.items)
      .filter((item) => item.href)
      .map((item) => ({ id: item.id, href: item.href!, icon: item.icon, label: t(`phoneTabs.${item.label}`) }))
    return { tabs, more: [], layout: { tabs, more: [] } }
  }
  const label = (item: TabItem): TabItem => ({ ...item, label: t(`sidebar.${item.id}`, { defaultValue: item.label }) })
  const layout = deriveTabs({ id: 'home', label: t('home'), href: '/home', icon: Home }, groups, slots)
  return { tabs: layout.tabs.map(label), more: layout.more.map(label), layout }
}
