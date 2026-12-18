/**
 * The phone account sheet (#760, phone spec §6.6, board A4): configuration,
 * one tap from anywhere, and nothing that is daily navigation.
 *
 * - "Your account" with the role, and Done.
 * - The school, with Switch only when there is more than one school.
 * - Setup grouped by module, each group in its crayon: School, Finance and
 *   People setup for school leads; Finance setup and "You" for an
 *   accountant; "You" for everyone else. The rows are the modules' own items
 *   (config/sidebar-modules), filtered by the sidebar's ABAC rules.
 * - Appearance, contrast (both saved on this device, FS-4) and language, then
 *   sign out alone in its group.
 * - "Install EdForge" when the browser can install it (S1-20): Chrome's own
 *   prompt, or on iOS Safari a short how-to (Share, then Add to Home Screen).
 *   Never shown once EdForge runs from the home screen.
 *
 * A setup row records the trip back to the page under the sheet before it
 * navigates (`@edforge/config/account-sheet`), so the page's "‹ Account"
 * returns there with the sheet showing (spike CA-6). Anything may ask for
 * the sheet through that channel; the mounted sheet takes the request.
 *
 * Opened by the dock's account circle (and the avatar of the landscape bar)
 * with `open`; tablet and desktop keep the avatar popover.
 */
import { forwardRef, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, Contrast as ContrastGlyph, Download, Moon, School, Settings, Share, SquarePlus, type LucideIcon, type LucideProps } from 'lucide-react'
import { GroupedList, ListRow, Sheet, focusRingInset, useHigLabels, useSheetNavigation } from '@edforge/ui'
import { normalizePlatformLanguage, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { academicYearLabel, localDigits } from '@edforge/date-utils'
import {
  clearAccountSheetRequest,
  isAccountSheetRequested,
  startAccountTrip,
  subscribeAccountSheet,
} from '@edforge/config/account-sheet'
import { useAuthStore } from '../../stores/auth.store'
import { useThemeStore, type Contrast, type Theme } from '../../stores/theme.store'
import { useSaveLanguage } from '../../hooks/useLanguagePreference'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { useSettings } from '../../lib/shell-context'
import { monogramOf, roleLineOf } from '../../lib/shell-people'
import { phonePersona } from '../../lib/phone-persona'
import { notificationsCardEnabled } from '../../lib/settings/preferences'
import { currentAcademicYearKey, type getCurrentAcademicYear } from '../../services/home.service'
import { accountSheetGroups, accountSheetTone, type NavItem } from '../../config/sidebar-modules'
import { cn } from '../../lib/utils'
import { SchoolChoiceList } from './SchoolSwitcher'

const LANGUAGES: { id: SupportedLanguage; short: string; nameKey: string }[] = [
  { id: 'en', short: 'EN', nameKey: 'languageEnglish' },
  { id: 'ne', short: 'ने', nameKey: 'languageNepali' },
]

/** Tap order of Appearance: Light, Dark, Automatic (this device), then Light again. */
const NEXT_THEME: Record<Theme, Theme> = { light: 'dark', dark: 'system', system: 'light' }
/** Tap order of Contrast: Standard, More, Automatic (this device), then Standard again. */
const NEXT_CONTRAST: Record<Contrast, Contrast> = { standard: 'more', more: 'system', system: 'standard' }

/** The Language row's chip: the Devanagari "अ" in place of an icon. */
const LanguageGlyph = forwardRef<SVGSVGElement, LucideProps>(function LanguageGlyph({ className }, ref) {
  return (
    <svg ref={ref} viewBox="0 0 16 16" aria-hidden="true" className={className}>
      <text x="8" y="8" dominantBaseline="central" textAnchor="middle" fontSize="13" fontWeight="700" fill="currentColor">
        अ
      </text>
    </svg>
  )
}) as LucideIcon

/**
 * EN | ने, the board's compact segmented control. The pill stays compact (26 high); the
 * button around it is the tap target. On a phone held upright it measures at least
 * 44 x 44 (§9), its extra height taken back by a negative margin so the row keeps its
 * size; elsewhere the button hugs the pill and a pseudo-element extends the tap area.
 */
function LanguageControl() {
  const { t, i18n } = useTranslation('nav')
  const saveLanguage = useSaveLanguage()
  const current = normalizePlatformLanguage(i18n.language)
  return (
    <div role="group" aria-label={t('language')} className="flex rounded-[9px] bg-[rgb(var(--background-tertiary))] p-0.5">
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
              "group relative flex items-center justify-center border-0 bg-transparent p-0 focus-visible:outline-none after:absolute after:inset-x-0 after:-inset-y-2.5 after:content-['']",
              'phone-portrait:-my-2.25 phone-portrait:min-h-11 phone-portrait:min-w-11 phone-portrait:after:content-none',
            )}
          >
            <span
              className={cn(
                'rounded-[7px] px-2.5 py-1.25 text-center text-phone-footnote font-semibold leading-4 phone-portrait:w-full',
                on ? 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] shadow-sm' : 'bg-transparent text-[rgb(var(--text-secondary))]',
                'group-focus-visible:ring-2 group-focus-visible:ring-inset group-focus-visible:ring-[rgb(var(--border-focus))]',
              )}
            >
              {lang.short}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** A trailing value at the board's 15 / tertiary, inside the row's own value slot. */
function RowValue({ children }: { children: string }) {
  return <span className="text-[rgb(var(--text-tertiary))] phone-portrait:text-phone-subhead">{children}</span>
}

type CurrentYear = Awaited<ReturnType<typeof getCurrentAcademicYear>>

function AccountView({ close, showSchools, showInstall }: { close: () => void; showSchools: () => void; showInstall: () => void }) {
  const { t, i18n } = useTranslation('nav')
  const labels = useHigLabels()
  const navigate = useNavigate()
  const opener = useLocation()
  const sheetNav = useSheetNavigation()
  const signOut = useAuthStore((s) => s.signOut)
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)
  const contrast = useThemeStore((s) => s.contrast)
  const setContrast = useThemeStore((s) => s.setContrast)
  const settings = useSettings()
  const installer = useInstallPrompt()
  const { user, schools, activeSchool, activeSchoolId, isTenantAdmin } = useSchoolChoices()
  const persona = phonePersona(user, activeSchoolId)
  const groups = useSecureNavGroups(useMemo(() => accountSheetGroups(persona), [persona]))
  // The shell context already loads the current year; read its cache entry, never fetch.
  const year = useQuery<CurrentYear>({ queryKey: currentAcademicYearKey(activeSchoolId ?? ''), enabled: false }).data

  if (!user) return null
  const language = i18n.language
  const lead = persona === 'admin' || persona === 'principal' || persona === 'vp' || persona === 'staff'
  // The destination takes over the sheet's history entry, so Back returns to the page under it (SH-01),
  // and the trip lets the page's "‹ Account" come back here (CA-6).
  const go = (to: string) => () => {
    startAccountTrip({ from: opener.href, to, replace: sheetNav.replace })
    sheetNav.closeForNavigation()
    void navigate({ to, replace: sheetNav.replace })
  }
  const canSwitch = schools.length > 1
  const counted = { count: schools.length, n: localDigits(schools.length, language) }
  const schoolLine = isTenantAdmin
    ? t('accountSheet.orgSchools', counted)
    : canSwitch
      ? t('accountSheet.workAt', counted)
      : t('accountSheet.yourSchool')
  const yearLabel = year ? localDigits(academicYearLabel(year, settings.calendarSystem) || year.name, language) : undefined
  const rowLabel = (item: NavItem) =>
    item.id === 'preferences' && !notificationsCardEnabled() ? t('preferences') : t(`accountSheet.rows.${item.id}`)

  return (
    <div className="flex flex-col gap-5 pb-10">
      <header className="flex items-center gap-3 px-4 pt-3">
        <span
          aria-hidden="true"
          className="grid h-13 w-13 flex-none place-items-center rounded-full bg-[rgb(var(--tint-soft))] text-lg font-bold text-[rgb(var(--tint-ink))]"
        >
          {monogramOf(user.name)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-xl font-bold leading-6 text-[rgb(var(--text-primary))]">{t('accountSheet.title')}</h2>
          <p className="m-0 truncate text-sm text-[rgb(var(--text-secondary))]">{roleLineOf(user, activeSchoolId, undefined, t)}</p>
        </div>
        <button
          type="button"
          onClick={close}
          className={cn('h-11 flex-none rounded-lg border-0 bg-transparent px-1.5 text-phone-body font-semibold text-[rgb(var(--tint))]', focusRingInset)}
        >
          {labels.done}
        </button>
      </header>

      {activeSchool && (
        <GroupedList aria-label={t('accountSheet.school')} className="-mt-1.5 mx-4">
          <ListRow
            leading={
              <span
                aria-hidden="true"
                className={cn(
                  /* allow-hardcoded-color: white icon on the saturated crayon chip in both themes, as ListRow's chips */
                  'grid h-8 w-8 place-items-center rounded-[9px] bg-[rgb(var(--crayon-teal))] text-white',
                )}
              >
                <School strokeWidth={2} className="h-4.5 w-4.5" />
              </span>
            }
            title={<span className="font-semibold">{activeSchool.name}</span>}
            subtitle={<span className="text-[rgb(var(--text-tertiary))]">{schoolLine}</span>}
            control={
              canSwitch ? (
                <button
                  type="button"
                  onClick={showSchools}
                  aria-label={t('accountSheet.switchSchool')}
                  className={cn('h-11 rounded-lg border-0 bg-transparent px-1 text-phone-subhead font-medium text-[rgb(var(--tint))]', focusRingInset)}
                >
                  {t('accountSheet.switch')}
                </button>
              ) : undefined
            }
          />
        </GroupedList>
      )}

      {groups.map((group) => (
        <GroupedList key={group.id} header={t(`accountSheet.groups.${group.id}`)} headingLevel={3} className="mx-4">
          {group.items.map((item) => (
            <ListRow
              key={item.id}
              icon={item.icon}
              iconTone={accountSheetTone(group.id)}
              title={rowLabel(item)}
              value={item.id === 'academics-setup' && yearLabel ? <RowValue>{yearLabel}</RowValue> : undefined}
              href={item.href}
              onPress={go(item.href!)}
            />
          ))}
        </GroupedList>
      ))}

      <GroupedList aria-label={t('accountSheet.display')} footer={t('accountSheet.savedOnDevice')} className="mx-4">
        <ListRow
          icon={Moon}
          iconTone="blue"
          title={t('appearance')}
          value={
            <span aria-live="polite">
              <RowValue>{t(`accountSheet.appearanceValue.${theme}`)}</RowValue>
            </span>
          }
          accessory="none"
          onPress={() => setTheme(NEXT_THEME[theme])}
        />
        <ListRow
          icon={ContrastGlyph}
          iconTone="violet"
          title={t('contrast')}
          value={
            <span aria-live="polite">
              <RowValue>{t(`accountSheet.contrastValue.${contrast}`)}</RowValue>
            </span>
          }
          accessory="none"
          onPress={() => setContrast(NEXT_CONTRAST[contrast])}
        />
        <ListRow icon={LanguageGlyph} iconTone="orange" title={t('language')} control={<LanguageControl />} />
      </GroupedList>

      {installer.way && (
        <GroupedList aria-label={t('accountSheet.install.row')} className="mx-4">
          <ListRow
            icon={Download}
            iconTone="teal"
            title={t('accountSheet.install.row')}
            accessory={installer.way === 'ios' ? undefined : 'none'}
            onPress={() => (installer.way === 'ios' ? showInstall() : void installer.install())}
          />
        </GroupedList>
      )}

      {lead && (
        <GroupedList aria-label={t('userMenu.allSettings')} className="mx-4">
          <ListRow icon={Settings} iconTone="teal" title={t('userMenu.allSettings')} href="/settings" onPress={go('/settings')} />
        </GroupedList>
      )}

      <button
        type="button"
        onClick={() => {
          close()
          void signOut()
        }}
        className={cn(
          'mx-4 min-h-13 rounded-2xl border-0 bg-[rgb(var(--background-secondary))] text-phone-subhead font-semibold text-[rgb(var(--state-danger-fg))] active:bg-[rgb(var(--background-tertiary))]',
          focusRingInset,
        )}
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

/** iOS Safari has no install prompt: two steps, Share then Add to Home Screen (S1-20). */
function InstallView({ back }: { back: () => void }) {
  const { t } = useTranslation('nav')
  const steps: { icon: LucideIcon; text: string }[] = [
    { icon: Share, text: t('accountSheet.install.iosShare') },
    { icon: SquarePlus, text: t('accountSheet.install.iosAdd') },
  ]
  return (
    <div className="pb-10">
      <div className="flex items-center gap-1 px-2 pb-1">
        <button
          type="button"
          onClick={back}
          className={cn('flex h-11 min-w-11 items-center gap-0.5 rounded-lg border-0 bg-transparent pl-1 pr-2 text-base font-medium text-[rgb(var(--tint))]', focusRingInset)}
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          {t('accountSheet.back')}
        </button>
      </div>
      <h2 className="m-0 px-4 pb-4 pt-2 text-xl font-bold leading-6 text-[rgb(var(--text-primary))]">{t('accountSheet.install.iosTitle')}</h2>
      <ol aria-label={t('accountSheet.install.iosTitle')} className="mx-4 m-0 flex list-none flex-col gap-3 p-0">
        {steps.map(({ icon: Icon, text }, i) => (
          <li key={i} className="flex items-center gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-3">
            <span
              aria-hidden="true"
              className="grid h-8 w-8 flex-none place-items-center rounded-[9px] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]"
            >
              <Icon strokeWidth={2} className="h-4.5 w-4.5" />
            </span>
            <span className="text-phone-body text-[rgb(var(--text-primary))]">{text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * True while this sheet shows a request made through the account sheet
 * channel (a setup page's "‹ Account", a module's set-up row). The first
 * mounted sheet takes each request, so exactly one sheet opens.
 */
function useRequestedOpen(): [boolean, () => void] {
  const requested = useSyncExternalStore(subscribeAccountSheet, isAccountSheetRequested, () => false)
  const [taken, setTaken] = useState(false)
  useEffect(() => {
    // Another sheet may have taken it already in this same commit.
    if (!requested || !isAccountSheetRequested()) return
    clearAccountSheetRequest()
    setTaken(true)
  }, [requested])
  return [taken, () => setTaken(false)]
}

export function PhoneAccountSheet({ open, onClose, label }: { open: boolean; onClose: () => void; label: string }) {
  const [requested, release] = useRequestedOpen()
  const shown = open || requested
  const [view, setView] = useState<'account' | 'schools' | 'install'>('account')
  const [wasShown, setWasShown] = useState(shown)
  if (shown !== wasShown) {
    setWasShown(shown)
    if (shown) setView('account')
  }
  const close = () => {
    release()
    onClose()
  }

  return (
    <Sheet open={shown} onClose={close} ariaLabel={label} padded={false} closeOnBack height="full" appearance="grouped">
      {view === 'schools' ? (
        <SchoolsView back={() => setView('account')} close={close} />
      ) : view === 'install' ? (
        <InstallView back={() => setView('account')} />
      ) : (
        <AccountView close={close} showSchools={() => setView('schools')} showInstall={() => setView('install')} />
      )}
    </Sheet>
  )
}
