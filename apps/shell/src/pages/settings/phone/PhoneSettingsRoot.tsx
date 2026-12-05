/**
 * Settings on a phone (G1, #717 plan §4 A1): a pushed screen ("‹ Today", the
 * tab bar stays) with the groups You, This school and Organization from the
 * settings module config, so no link appears twice. Activity log joins the
 * Organization group (This school for a principal). Each row has a neutral
 * icon tile, its title, a live value and a chevron; the profile row has the
 * person's avatar, and the first school row is the school itself with its
 * status. Footers say what each group controls and who it affects.
 */
import { useNavigate } from '@tanstack/react-router'
import { Avatar, GroupedList, ListRow, MobilePageFrame, useAccountBack, useIsPhonePortrait } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useAuthStore } from '@/stores/auth.store'
import { useShell } from '@/lib/shell-context'
import { getModuleConfig, type NavItem, type NavItemGroup } from '@/config/sidebar-modules'
import { useSecureNavGroups } from '@/hooks/useSecureNavItems'
import { useCurrentUserAvatar } from '@/hooks/useCurrentUserAvatar'
import { useSettingsPreviews, type SettingsPreview } from '@/hooks/useSettingsPreviews'
import { useBack, SchoolMonogram } from './shared'

/** On a phone the lone Activity log row sits in the group above it. */
function phoneGroups(groups: NavItemGroup[]): NavItemGroup[] {
  const activity = groups.find((g) => g.id === 'activity')
  if (!activity) return groups
  const rest = groups.filter((g) => g !== activity)
  const host = rest.find((g) => g.id === 'organization') ?? rest.find((g) => g.id === 'this-school')
  if (!host) return groups
  return rest.map((g) => (g === host ? { ...g, items: [...g.items, ...activity.items] } : g))
}

/**
 * Held upright, the account sheet's School setup owns the school year (#760),
 * so Settings does not list it a second time. Landscape keeps it, as before.
 */
const SHEET_OWNED = new Set(['school-year'])

function withoutSheetRows(groups: NavItemGroup[]): NavItemGroup[] {
  return groups.map((g) => ({ ...g, items: g.items.filter((i) => !SHEET_OWNED.has(i.id)) })).filter((g) => g.items.length > 0)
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

function Value({ preview }: { preview: SettingsPreview }) {
  return preview.tone === 'warning' ? <span className="font-medium text-[rgb(var(--state-warning-fg))]">{preview.text}</span> : <>{preview.text}</>
}

function Row({ item, preview }: { item: NavItem; preview?: SettingsPreview }) {
  const { t } = useTranslation('nav')
  const { t: ts } = useTranslation('settings')
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const avatarSrc = useCurrentUserAvatar()
  const { activeSchool } = useShell()
  const href = item.href ?? '/settings'
  const go = () => void navigate({ to: href as never })

  if (item.id === 'my-account') {
    if (!user) return null
    return (
      <ListRow
        leading={<Avatar name={user.name} src={avatarSrc} size="lg" shape="circle" />}
        title={<b className="font-semibold">{user.displayName || user.name}</b>}
        subtitle={preview?.text}
        href={href}
        onPress={go}
      />
    )
  }
  if (item.id === 'school-overview' && activeSchool) {
    return (
      <ListRow
        leading={<SchoolMonogram name={activeSchool.name} />}
        title={activeSchool.name}
        value={ts(`schoolPages.overview.status.${activeSchool.status}`, { defaultValue: '' }) || undefined}
        href={href}
        onPress={go}
      />
    )
  }
  return <ListRow icon={item.icon} title={t(`sidebar.${item.id}`, { defaultValue: item.label })} value={preview ? <Value preview={preview} /> : undefined} href={href} onPress={go} />
}

export function PhoneSettingsRoot() {
  const { t } = useTranslation('settings')
  const { t: tNav } = useTranslation('nav')
  const portrait = useIsPhonePortrait()
  const secured = phoneGroups(useSecureNavGroups(getModuleConfig('settings').groups))
  const groups = portrait ? withoutSheetRows(secured) : secured
  const previews = useSettingsPreviews(new Set(groups.flatMap((g) => g.items.map((i) => i.id))))
  const footerOf = useGroupFooter()
  const back = useAccountBack(useBack(tNav('phoneTabs.today'), '/home'))

  return (
    <MobilePageFrame chrome="pushed" hideTabBar={false} back={back} title={t('root.title')}>
      {groups.map((group) => (
        <GroupedList
          key={group.id}
          header={group.label ? tNav(`group.${group.id}`, { defaultValue: group.label }) : undefined}
          aria-label={group.label ? undefined : t('root.title')}
          footer={footerOf(group) ?? undefined}
        >
          {group.items.map((item) => (
            <Row key={item.id} item={item} preview={previews[item.id]} />
          ))}
        </GroupedList>
      ))}
    </MobilePageFrame>
  )
}
