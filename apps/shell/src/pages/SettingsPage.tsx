/**
 * Settings layout (/settings) — Apple HIG Settings (#711).
 *
 * One list, the settings module config, drives both layouts, so no link
 * appears twice:
 * - Phones: a grouped inset list is the root — section headers, rows with a
 *   live value preview and a chevron, and a footer saying what each group
 *   controls and who it affects. A row pushes its page full screen; the app
 *   bar shows "‹ Settings" to come back.
 * - Tablet / desktop: the sidebar is the master list and the content pane the
 *   detail, so /settings opens on Your profile (as System Settings opens on
 *   the account pane).
 */
import { Link, Navigate, Outlet, useLocation } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { Avatar } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useAuthStore } from '../stores/auth.store'
import { useShell } from '../lib/shell-context'
import { cn } from '../lib/utils'
import { getModuleConfig, type NavItem, type NavItemGroup } from '../config/sidebar-modules'
import { useSecureNavGroups } from '../hooks/useSecureNavItems'
import { useShellLayout } from '../hooks/useShellLayout'
import { useCurrentUserAvatar } from '../hooks/useCurrentUserAvatar'
import { useSettingsPreviews, type SettingsPreview } from '../hooks/useSettingsPreviews'

export default function SettingsPage() {
  const location = useLocation()
  const layout = useShellLayout()
  if (location.pathname.replace(/\/$/, '') !== '/settings') return <Outlet />
  if (layout === 'phone-portrait' || layout === 'phone-landscape') return <SettingsRoot />
  return <Navigate to="/settings/account" replace />
}

function PreviewText({ preview }: { preview?: SettingsPreview }) {
  if (!preview) return null
  return (
    <span
      className={cn(
        'min-w-0 max-w-1/2 truncate text-sm',
        preview.tone === 'warning' ? 'font-medium text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]',
      )}
    >
      {preview.text}
    </span>
  )
}

function SettingsRow({ item, preview }: { item: NavItem; preview?: SettingsPreview }) {
  const { t } = useTranslation('nav')
  const Icon = item.icon
  return (
    <Link
      to={item.href ?? '/settings'}
      className="flex min-h-12 items-center gap-3 px-4 py-2 text-[rgb(var(--text-primary))] no-underline active:bg-[rgb(var(--background-tertiary))]"
    >
      <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
        <Icon className="h-4.5 w-4.5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-base">{t(`sidebar.${item.id}`, { defaultValue: item.label })}</span>
      <PreviewText preview={preview} />
      <ChevronRight className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
    </Link>
  )
}

/** "You" opens with the person: avatar, name and role — the Profile row. */
function ProfileRow({ item, preview }: { item: NavItem; preview?: SettingsPreview }) {
  const user = useAuthStore((s) => s.user)
  const avatarSrc = useCurrentUserAvatar()
  if (!user) return null
  return (
    <Link
      to={item.href ?? '/settings/account'}
      className="flex min-h-16 items-center gap-3 px-4 py-3 text-[rgb(var(--text-primary))] no-underline active:bg-[rgb(var(--background-tertiary))]"
    >
      <Avatar name={user.name} src={avatarSrc} size="lg" shape="circle" />
      <span className="min-w-0 flex-1">
        <b className="block truncate text-base font-semibold">{user.displayName || user.name}</b>
        {preview && <span className="block truncate text-sm text-[rgb(var(--text-secondary))]">{preview.text}</span>}
      </span>
      <ChevronRight className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
    </Link>
  )
}

function useGroupFooter(): (group: NavItemGroup) => string | null {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const { activeSchool } = useShell()
  const school = activeSchool?.name ?? ''
  return (group) => {
    switch (group.id) {
      case 'you':
        return t('root.footer.you')
      case 'this-school':
        return t('root.footer.thisSchool', { school })
      case 'organization':
        return t('root.footer.organization')
      case 'activity':
        return user?.globalRole === 'TenantAdmin' ? t('root.footer.activityAdmin') : t('root.footer.activityPrincipal', { school })
      default:
        return null
    }
  }
}

function SettingsRoot() {
  const { t } = useTranslation('settings')
  const { t: tNav } = useTranslation('nav')
  const groups = useSecureNavGroups(getModuleConfig('settings').groups)
  const previews = useSettingsPreviews(new Set(groups.flatMap((g) => g.items.map((i) => i.id))))
  const footerOf = useGroupFooter()

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))] px-4 pb-8">
      <h1 className="pb-1 pt-3 text-3xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{t('root.title')}</h1>
      {groups.map((group) => {
        const footer = footerOf(group)
        const headingId = `settings-group-${group.id}`
        return (
          <section key={group.id} aria-labelledby={group.label ? headingId : undefined} className="pt-5">
            {group.label && (
              <h2 id={headingId} className="px-4 pb-1.5 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                {tNav(`group.${group.id}`, { defaultValue: group.label })}
              </h2>
            )}
            <ul className="m-0 list-none divide-y divide-[rgb(var(--border-primary)/0.15)] overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))] p-0">
              {group.items.map((item) => (
                <li key={item.id}>
                  {item.id === 'my-account' ? <ProfileRow item={item} preview={previews[item.id]} /> : <SettingsRow item={item} preview={previews[item.id]} />}
                </li>
              ))}
            </ul>
            {footer && <p className="m-0 px-4 pt-1.5 text-xs leading-snug text-[rgb(var(--text-tertiary))]">{footer}</p>}
          </section>
        )
      })}
      <p className="m-0 px-4 pt-6 text-xs text-[rgb(var(--text-tertiary))]">
        {t('root.privacy')}{' '}
        <a href="/privacy" className="text-[rgb(var(--tint-ink))]">
          {t('root.privacyLink')}
        </a>
      </p>
    </div>
  )
}
