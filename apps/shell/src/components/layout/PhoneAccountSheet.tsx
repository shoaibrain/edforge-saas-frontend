/**
 * The phone account sheet behind the avatar (#717 spec §10.3): profile, the
 * school switcher, EN/ने and dark mode, the Settings rows and sign out. It
 * sizes to its content. Tablet and desktop keep the avatar popover.
 */
import { useContext, useId, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { CalendarDays, ChevronLeft, Moon, Smartphone, Sun } from 'lucide-react'
import { Avatar, GroupedList, ListRow, Sheet, useSheetNavigation } from '@edforge/ui'
import { normalizePlatformLanguage, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { ABACContext, can, useCalendarFlag } from '@edforge/abac'
import { useAuthStore } from '../../stores/auth.store'
import { useThemeStore } from '../../stores/theme.store'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { useSaveLanguage } from '../../hooks/useLanguagePreference'
import { roleLineOf } from '../../lib/shell-people'
import { cn } from '../../lib/utils'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { isPortalOnly } from '../../lib/calendar/access'
import { Monogram, SchoolChoiceList } from './SchoolSwitcher'

const LANGUAGES: { id: SupportedLanguage; short: string; nameKey: string }[] = [
  { id: 'en', short: 'EN', nameKey: 'languageEnglish' },
  { id: 'ne', short: 'ने', nameKey: 'languageNepali' },
]

function LanguagePill() {
  const { t, i18n } = useTranslation('nav')
  const saveLanguage = useSaveLanguage()
  const current = normalizePlatformLanguage(i18n.language)
  return (
    <div role="group" aria-label={t('language')} className="flex h-11 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
      {LANGUAGES.map((lang) => {
        const on = current === lang.id
        return (
          <button
            key={lang.id}
            type="button"
            lang={lang.id}
            aria-pressed={on}
            aria-label={t(lang.nameKey)}
            onClick={() => !on && saveLanguage(lang.id)}
            className={cn(
              'min-w-11 rounded-lg px-3 text-base font-semibold transition-colors motion-reduce:transition-none',
              on
                ? 'bg-[rgb(var(--background-elevated))] text-[rgb(var(--text-primary))] shadow-sm'
                : 'text-[rgb(var(--text-secondary))]',
            )}
          >
            {lang.short}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Light or dark (XC-04). The icon shows the current state: the sun or moon,
 * with a small device mark while it follows this device. One tap flips to the
 * opposite of what shows now; press and hold returns to this device.
 */
function DarkModeToggle() {
  const { t } = useTranslation('nav')
  const theme = useThemeStore((s) => s.theme)
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme)
  const setTheme = useThemeStore((s) => s.setTheme)
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null)
  const held = useRef(false)
  const stateId = useId()
  const dark = resolvedTheme === 'dark'
  const icon = 'absolute h-5.5 w-5.5 transition-all duration-300 ease-out motion-reduce:transition-none'
  const cancel = () => {
    if (hold.current) clearTimeout(hold.current)
    hold.current = null
  }
  return (
    <button
      type="button"
      aria-pressed={dark}
      aria-label={t('accountSheet.darkMode')}
      aria-describedby={stateId}
      onPointerDown={() => {
        held.current = false
        cancel()
        hold.current = setTimeout(() => {
          held.current = true
          setTheme('system')
        }, 550)
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (held.current) {
          held.current = false
          return
        }
        setTheme(dark ? 'light' : 'dark')
      }}
      className="relative grid h-11 w-11 select-none place-items-center rounded-xl bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]"
    >
      <Sun aria-hidden="true" className={cn(icon, dark ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100 opacity-100')} />
      <Moon aria-hidden="true" className={cn(icon, dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0')} />
      {theme === 'system' && (
        <Smartphone aria-hidden="true" data-follows-device="" className="absolute bottom-1 end-1 h-3 w-3 text-[rgb(var(--text-secondary))]" />
      )}
      <span id={stateId} className="sr-only">
        {t(`accountSheet.phone.themeState.${theme}`)}. {t('accountSheet.phone.holdHint')}
      </span>
    </button>
  )
}

function AccountView({ close, showSchools }: { close: () => void; showSchools: () => void }) {
  const { t, i18n } = useTranslation('nav')
  const navigate = useNavigate()
  const sheetNav = useSheetNavigation()
  const logout = useAuthStore((s) => s.logout)
  const avatarSrc = useCurrentUserAvatar()
  const { user, schools, activeSchool, activeSchoolId, isTenantAdmin, roleLabel } = useSchoolChoices()
  const calendarHomes = useCalendarFlag('calendarHomes')
  const abac = useContext(ABACContext)

  if (!user) return null
  const showCalendar =
    calendarHomes &&
    !!abac &&
    !!activeSchoolId &&
    can(user, { action: 'view', resource: 'calendar', schoolId: activeSchoolId }, abac) &&
    !isPortalOnly(user, activeSchoolId)
  // The destination takes over the sheet's history entry, so Back returns to the page under it (SH-01).
  const go = (to: string) => () => {
    sheetNav.closeForNavigation()
    void navigate({ to, replace: sheetNav.replace })
  }
  const canSwitch = isTenantAdmin || schools.length > 1
  const counted = { count: schools.length, n: localDigits(schools.length, i18n.language) }
  const schoolLine = isTenantAdmin
    ? t('accountSheet.orgSchools', counted)
    : schools.length > 1
      ? t('accountSheet.workAt', counted)
      : activeSchool && roleLabel(activeSchool.id)

  return (
    <div className="flex flex-col gap-6 px-4 pb-4 pt-1">
      <GroupedList aria-label={t('profile')}>
        <ListRow
          leading={<Avatar name={user.name} src={avatarSrc} size="lg" shape="circle" />}
          title={<b className="font-semibold">{user.displayName || user.name}</b>}
          subtitle={roleLineOf(user, activeSchoolId, activeSchool?.name, t)}
          href="/settings/account"
          onPress={go('/settings/account')}
        />
        {activeSchool && (
          <ListRow
            leading={<Monogram name={activeSchool.name} />}
            title={activeSchool.name}
            subtitle={schoolLine}
            value={canSwitch ? <span className="font-semibold text-[rgb(var(--tint-ink))]">{t('accountSheet.switch')}</span> : undefined}
            onPress={canSwitch ? showSchools : undefined}
          />
        )}
      </GroupedList>

      <section aria-labelledby="account-sheet-display" className="flex flex-col">
        <h2 id="account-sheet-display" className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]">
          {t('accountSheet.display')}
        </h2>
        <div className="flex items-center gap-3 px-1">
          <LanguagePill />
          <DarkModeToggle />
        </div>
      </section>

      {showCalendar && (
        <GroupedList aria-label={t('sidebar.calendar')}>
          <ListRow icon={CalendarDays} title={t('sidebar.calendar')} href="/calendar" onPress={go('/calendar')} />
        </GroupedList>
      )}

      <GroupedList header={t('settings')} footer={t('accountSheet.footer')}>
        <ListRow title={t('accountSheet.security')} href="/settings/security" onPress={go('/settings/security')} />
        <ListRow title={t('preferences')} href="/settings/preferences" onPress={go('/settings/preferences')} />
        <ListRow title={t('userMenu.allSettings')} href="/settings" onPress={go('/settings')} />
      </GroupedList>

      <button
        type="button"
        onClick={() => {
          close()
          void logout()
        }}
        className="min-h-12 w-full rounded-xl bg-[rgb(var(--background-secondary))] text-base font-medium text-[rgb(var(--state-danger-fg))] active:bg-[rgb(var(--background-tertiary))]"
      >
        {t('signOut')}
      </button>
    </div>
  )
}

function SchoolsView({ back, close }: { back: () => void; close: () => void }) {
  const { t } = useTranslation('nav')
  return (
    <div className="pb-2">
      <div className="flex items-center gap-1 px-2 pb-1">
        <button
          type="button"
          onClick={back}
          className="flex h-11 min-w-11 items-center gap-0.5 rounded-lg pl-1 pr-2 text-base font-medium text-[rgb(var(--tint))]"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          {t('accountSheet.back')}
        </button>
        <h2 className="m-0 flex-1 truncate pr-12 text-center text-base font-semibold text-[rgb(var(--text-primary))]">
          {t('schoolSwitcher.choose')}
        </h2>
      </div>
      <SchoolChoiceList asMenu={false} onDone={close} />
    </div>
  )
}

export function PhoneAccountSheet({ open, onClose, label }: { open: boolean; onClose: () => void; label: string }) {
  const [view, setView] = useState<'account' | 'schools'>('account')
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setView('account')
  }

  return (
    <Sheet open={open} onClose={onClose} ariaLabel={label} padded={false} closeOnBack>
      {view === 'schools' ? (
        <SchoolsView back={() => setView('account')} close={onClose} />
      ) : (
        <AccountView close={onClose} showSchools={() => setView('schools')} />
      )}
    </Sheet>
  )
}
