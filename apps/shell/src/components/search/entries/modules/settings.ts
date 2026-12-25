import { CalendarDays, Clock, Coins, Globe, History, Languages, Network, Palette, School, ShieldCheck, UserCheck, type LucideIcon } from 'lucide-react'
import type { EntryDef, SearchModule } from '../types'

/** Only the organization admin finds settings; everyone's own sign-in is under their account. */
const setting = (id: string, title: string, icon: LucideIcon, href: string, more: Partial<EntryDef> = {}): EntryDef => ({
  id: `setting-${id}`,
  kind: 'setting',
  title,
  icon,
  href,
  roles: ['admin'],
  ...more,
})

const WORKSPACE = { under: 'sidebar.workspace-settings' }
const PREFERENCES = { under: 'sidebar.preferences', personal: true } as const

export const settings: SearchModule = {
  id: 'settings',
  entries: [
    setting('two-step', 'settings:security.twoStep.title', ShieldCheck, '/settings/security', {
      under: 'settings:security.title',
      words: 'search.words.twoStep',
      say: 'search.say.twoStep',
      next: 'search.next.openSetting',
    }),
    setting('school-profile', 'sidebar.school-overview', School, '/settings/school', { requiresActiveSchool: true }),
    setting('who-can', 'sidebar.who-can', UserCheck, '/settings/school/who-can', { requiresActiveSchool: true, requiresFeature: 'acadSchoolAccessChoices' }),
    setting('organization', 'sidebar.organization', Network, '/settings/organization'),
    setting('access', 'sidebar.users-access', UserCheck, '/settings/organization/access', { words: 'search.words.access' }),
    setting('activity', 'sidebar.audit-trail', History, '/settings/audit'),
    setting('workspace', 'sidebar.workspace-settings', Globe, '/settings/workspace'),
    setting('currency', 'settings:workspace.page.fields.defaultCurrency', Coins, '/settings/workspace', WORKSPACE),
    setting('time-zone', 'settings:workspace.page.fields.defaultTimezone', Clock, '/settings/workspace', WORKSPACE),
    setting('main-calendar', 'settings:workspace.page.fields.defaultCalendarSystem', CalendarDays, '/settings/workspace', WORKSPACE),
    setting('school-week', 'settings:workspace.page.fields.defaultWeekStartsOn', CalendarDays, '/settings/workspace', WORKSPACE),
    setting('appearance', 'settings:preferences.appearance', Palette, '/settings/preferences', { ...PREFERENCES, words: 'search.words.appearance' }),
    setting('language', 'settings:preferences.language', Languages, '/settings/preferences', PREFERENCES),
  ],
}
