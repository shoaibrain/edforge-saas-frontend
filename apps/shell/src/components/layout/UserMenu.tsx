import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react'
import { Link } from '@tanstack/react-router'
import { CircleUser, KeyRound, Languages, LayoutGrid, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Avatar, SegmentedControl } from '@edforge/ui'
import { normalizePlatformLanguage, useTranslation } from '@edforge/i18n'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { useThemeStore, type Theme } from '../../stores/theme.store'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { useSaveLanguage } from '../../hooks/useLanguagePreference'
import { useActiveSchool } from '../../lib/shell-context'
import { LanguagePicker } from '../settings/LanguagePicker'
import { cn } from '../../lib/utils'
import { roleLineOf } from '../../lib/shell-people'
import { PhoneAccountSheet } from './PhoneAccountSheet'

function MenuLink({ to, icon, children, onClick }: { to: string; icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className="flex min-h-11 w-full items-center gap-3 px-3.5 text-sm text-[rgb(var(--text-primary))] no-underline hover:bg-[rgb(var(--background-primary))] focus-visible:bg-[rgb(var(--background-primary))] focus-visible:outline-none"
    >
      <span className="text-[rgb(var(--text-tertiary))]" aria-hidden="true">
        {icon}
      </span>
      {children}
    </Link>
  )
}

const Rule = () => <div className="my-1 border-t border-[rgb(var(--border-secondary))]" />

/** What the avatar opens: identity, appearance, language, your pages, sign out. */
function AccountPanel({ close }: { close: () => void }) {
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchool } = useActiveSchool()
  const { t, i18n } = useTranslation('nav')
  const { theme, setTheme } = useThemeStore()
  const avatarSrc = useCurrentUserAvatar()
  const saveLanguage = useSaveLanguage()

  if (!user) return null
  const name = user.displayName || user.name
  const roleLine = roleLineOf(user, activeSchoolId, activeSchool?.name, t)

  return (
    <>
      <div className="flex items-center gap-3 p-3.5">
        <Avatar name={user.name} src={avatarSrc} size="lg" shape="circle" />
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
          <Languages className="h-4.5 w-4.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
          {t('language')}
        </span>
        <LanguagePicker size="sm" inline label={t('language')} value={normalizePlatformLanguage(i18n.language)} onChange={saveLanguage} />
      </div>
      <Rule />
      <MenuLink to="/settings/account" icon={<CircleUser className="h-4.5 w-4.5" />} onClick={close}>
        {t('sidebar.my-account')}
      </MenuLink>
      <MenuLink to="/settings/security" icon={<KeyRound className="h-4.5 w-4.5" />} onClick={close}>
        {t('sidebar.security')}
      </MenuLink>
      <MenuLink to="/settings" icon={<LayoutGrid className="h-4.5 w-4.5" />} onClick={close}>
        {t('userMenu.allSettings')}
      </MenuLink>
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
      <Avatar name={user.name} src={avatarSrc} size="sm" shape="circle" />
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
        className="z-50 w-80 overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] shadow-popover [--anchor-gap:8px] focus:outline-none"
      >
        {({ close }) => <AccountPanel close={close} />}
      </PopoverPanel>
    </Popover>
  )
}
