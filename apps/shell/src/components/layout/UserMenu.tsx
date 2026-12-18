import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react'
import { Link } from '@tanstack/react-router'
import { Contrast as ContrastGlyph, Languages, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Avatar, SegmentedControl } from '@edforge/ui'
import { normalizePlatformLanguage, useTranslation } from '@edforge/i18n'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { useThemeStore, type Contrast, type Theme } from '../../stores/theme.store'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { useSaveLanguage } from '../../hooks/useLanguagePreference'
import { useActiveSchool } from '../../lib/shell-context'
import { LanguagePicker } from '../settings/LanguagePicker'
import { cn } from '../../lib/utils'
import { roleLineOf } from '../../lib/shell-people'
import { PhoneAccountSheet } from './PhoneAccountSheet'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { ACCOUNT_MENU_GROUPS, ACCOUNT_MENU_SETUP, SIDEBAR_MODULES, type NavItem, type SidebarModule } from '../../config/sidebar-modules'

function MenuLink({ to, icon, children, detail, onClick }: { to: string; icon: ReactNode; children: ReactNode; detail?: string; onClick: () => void }) {
  return (
    <li>
      <Link
        to={to}
        onClick={onClick}
        className="flex min-h-11 w-full items-center gap-3 px-3.5 py-1 text-sm text-[rgb(var(--text-primary))] no-underline hover:bg-[rgb(var(--background-primary))] focus-visible:bg-[rgb(var(--background-primary))] focus-visible:outline-none"
      >
        <span className="text-[rgb(var(--text-tertiary))]" aria-hidden="true">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block truncate">{children}</span>
          {detail && <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{detail}</span>}
        </span>
      </Link>
    </li>
  )
}

/** A labelled group of the menu, its heading above a rule. */
function MenuGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="border-t border-[rgb(var(--border-secondary))] py-1">
      <h3 className="m-0 px-3.5 pb-0.5 pt-1.5 text-xs font-semibold text-[rgb(var(--text-secondary))]">{label}</h3>
      <ul className="m-0 list-none p-0">{children}</ul>
    </section>
  )
}

function ModuleIcon({ module }: { module: string }) {
  const Icon = SIDEBAR_MODULES[module as SidebarModule]?.icon
  return Icon ? <Icon className="h-4.5 w-4.5" /> : null
}

const Rule = () => <div className="my-1 border-t border-[rgb(var(--border-secondary))]" />

/**
 * What the avatar opens (P-4, S7-06): identity, appearance, contrast and language, then
 * You / This school / Organization and "Set up in their module", each filtered
 * by the sidebar's ABAC rules, then sign out.
 */
function AccountPanel({ close }: { close: () => void }) {
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchool } = useActiveSchool()
  const { t, i18n } = useTranslation('nav')
  const { theme, setTheme, contrast, setContrast } = useThemeStore()
  const avatarSrc = useCurrentUserAvatar()
  const saveLanguage = useSaveLanguage()
  const groups = useSecureNavGroups(ACCOUNT_MENU_GROUPS).filter((g) => g.items.length > 0)
  const setup = useSecureNavGroups(ACCOUNT_MENU_SETUP).filter((g) => g.items.length > 0)
  // The module's own words for what it sets up: its first two pages, and an ellipsis when there are more.
  const setupDetail = (items: NavItem[]) => {
    const words = items.slice(0, 2).map((i) => t(`sidebar.${i.id}`, { defaultValue: i.label }))
    return items.length > 2 ? t('accountSheet.setupMore', { list: words.join(', ') }) : words.join(', ')
  }

  if (!user) return null
  const name = user.displayName || user.name
  const roleLine = roleLineOf(user, activeSchoolId, activeSchool?.name, t)

  return (
    <>
      <div className="flex items-center gap-3 p-3.5">
        <Avatar decorative name={user.name} src={avatarSrc} size="lg" shape="circle" />
        <span className="min-w-0">
          <b className="block truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{name}</b>
          <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{user.email}</span>
          <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{roleLine}</span>
        </span>
      </div>
      <Rule />
      <div className="flex min-h-11 items-center justify-between gap-2.5 px-3.5 py-1.5 text-sm">
        <span className="inline-flex items-center gap-2.5 text-[rgb(var(--text-primary))]">
          <Sun className="h-4.5 w-4.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
          {t('appearance')}
        </span>
        <SegmentedControl
          aria-label={t('appearance')}
          value={theme}
          onChange={(next) => setTheme(next as Theme)}
          tabs={[
            { id: 'light', label: <Sun className="h-4 w-4" aria-hidden="true" />, ariaLabel: t('themeLight') },
            { id: 'dark', label: <Moon className="h-4 w-4" aria-hidden="true" />, ariaLabel: t('themeDark') },
            { id: 'system', label: <Monitor className="h-4 w-4" aria-hidden="true" />, ariaLabel: t('themeSystem') },
          ]}
        />
      </div>
      <div className="flex min-h-11 items-center justify-between gap-2.5 px-3.5 py-1.5 text-sm">
        <span className="inline-flex items-center gap-2.5 text-[rgb(var(--text-primary))]">
          <ContrastGlyph className="h-4.5 w-4.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
          {t('contrast')}
        </span>
        <SegmentedControl
          aria-label={t('contrast')}
          value={contrast}
          onChange={(next) => setContrast(next as Contrast)}
          tabs={[
            { id: 'standard', label: t('accountSheet.contrastValue.standard') },
            { id: 'more', label: t('accountSheet.contrastValue.more') },
            { id: 'system', label: <Monitor className="h-4 w-4" aria-hidden="true" />, ariaLabel: t('accountSheet.contrastValue.system') },
          ]}
        />
      </div>
      <p className="m-0 px-3.5 pb-1.5 text-xs leading-4 text-[rgb(var(--text-secondary))]">{t('accountSheet.savedOnDevice')}</p>
      <div className="flex min-h-11 items-center justify-between gap-2.5 px-3.5 py-1.5 text-sm">
        <span className="inline-flex items-center gap-2.5 text-[rgb(var(--text-primary))]">
          <Languages className="h-4.5 w-4.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
          {t('language')}
        </span>
        <LanguagePicker size="sm" inline label={t('language')} value={normalizePlatformLanguage(i18n.language)} onChange={saveLanguage} />
      </div>
      {groups.map((group) => (
        <MenuGroup key={group.id} label={t(`accountSheet.groups.${group.id}`)}>
          {group.items.map((item) => (
            <MenuLink key={item.id} to={item.href!} icon={<item.icon className="h-4.5 w-4.5" />} onClick={close}>
              {t(`sidebar.${item.id}`, { defaultValue: item.label })}
            </MenuLink>
          ))}
        </MenuGroup>
      ))}
      {setup.length > 0 && (
        <MenuGroup label={t('accountSheet.groups.set-up')}>
          {setup.map(({ id, items }) => (
            <MenuLink key={id} to={items[0].href!} icon={<ModuleIcon module={id} />} onClick={close} detail={setupDetail(items)}>
              {t(`module.${id}`)}
            </MenuLink>
          ))}
        </MenuGroup>
      )}
      <Rule />
      <button
        type="button"
        onClick={() => {
          close()
          void signOut()
        }}
        className={cn(
          'mb-1 flex min-h-11 w-full items-center gap-3 px-3.5 text-left text-sm text-[rgb(var(--text-primary))]',
          'hover:bg-[rgb(var(--background-primary))] focus-visible:bg-[rgb(var(--background-primary))] focus-visible:outline-none',
        )}
      >
        <LogOut className="h-4.5 w-4.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
        {t('signOut')}
      </button>
    </>
  )
}

/**
 * The avatar button. `popover` (tablet / desktop) anchors the account panel
 * under the avatar; `sheet` (phones) opens the phone account sheet.
 */
export function UserMenu({ variant = 'popover' }: { variant?: 'popover' | 'sheet' }) {
  const user = useAuthStore((s) => s.user)
  const { t } = useTranslation('nav')
  const avatarSrc = useCurrentUserAvatar()
  const [sheetOpen, setSheetOpen] = useState(false)

  if (!user) return null
  const label = t('userMenu.label', { name: user.displayName || user.name })
  const avatar = (
    <span className="h-8 w-8 overflow-hidden rounded-full">
      <Avatar decorative name={user.name} src={avatarSrc} size="sm" shape="circle" />
    </span>
  )

  if (variant === 'sheet') {
    return (
      <>
        <button
          type="button"
          aria-label={label}
          aria-haspopup="dialog"
          onClick={() => setSheetOpen(true)}
          className="grid h-11 w-11 flex-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]"
        >
          {avatar}
        </button>
        <PhoneAccountSheet open={sheetOpen} onClose={() => setSheetOpen(false)} label={label} />
      </>
    )
  }

  return (
    <Popover className="relative">
      <PopoverButton
        aria-label={label}
        aria-haspopup="dialog"
        className="ml-1 flex flex-shrink-0 items-center justify-center rounded-full md:max-lg:h-11 md:max-lg:w-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]"
      >
        {avatar}
      </PopoverButton>
      <PopoverPanel
        anchor="bottom end"
        role="dialog"
        aria-label={label}
        className="z-50 max-h-(--anchor-max-height) w-80 overflow-y-auto overscroll-contain rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] shadow-popover [--anchor-gap:8px] focus:outline-none"
      >
        {({ close }) => <AccountPanel close={close} />}
      </PopoverPanel>
    </Popover>
  )
}
