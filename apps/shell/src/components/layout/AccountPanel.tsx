/**
 * One account design (N-3, A-3, LG-1): the body the desktop and iPad menu
 * (AccountMenu) and the phone sheet (AccountSheet) share. You, then the few
 * settings that are about you, each one line with its value in words:
 *
 * - you (your photo or initials), to your profile;
 * - School, only with two or more schools (SC-5): it opens the switcher;
 * - Display, with its value in words: it opens the Display view (A-15),
 *   Appearance, Contrast and Glass as named previews, one tap each;
 * - Language: a page built for many languages (LG-1): each in its own
 *   script with its name in the reading language beneath, the device's and
 *   the school's first, the rest in alphabetical order, and a search;
 * - Add to Home Screen, on a phone or iPad that can and does not have it yet;
 * - Settings and Sign out.
 *
 * The account circle that opens it never carries another action (R-28).
 */
import { useMemo, useState } from 'react'
import { Camera, Check, ChevronLeft, ChevronRight, Languages, LogOut, Moon, School, Search, Settings, SquarePlus, Sun } from 'lucide-react'
import { Avatar } from '@edforge/ui'
import { PlainInput } from '@edforge/ui/forms'
import { normalizePlatformLanguage, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { useAuthStore } from '../../stores/auth.store'
import { DisplayView } from '../settings/display/DisplayView'
import { displaySummary, useDisplayState } from '../settings/display/display-state'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { useStudentPhotoGate } from '../../hooks/useOwnPhotoUpload'
import { useSaveLanguage } from '../../hooks/useLanguagePreference'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { useSettings } from '../../lib/shell-context'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { roleLineOf } from '../../lib/shell-people'
import { APP_LANGUAGES, baseLanguage, readingName, selfName, type AppLanguage } from '../../config/languages'
import { cn } from '../../lib/utils'
import { InstallSteps } from './InstallSteps'
import { SchoolChoiceList } from './SchoolSwitcher'
import './account.css'

export type AccountView = 'account' | 'language' | 'schools' | 'display' | 'install'

export interface AccountPanelProps {
  /** `menu`: the desktop popover (pop-ups open to the side). `sheet`: phone and iPad, touch sizes. */
  surface: 'menu' | 'sheet'
  /** Touch sizes (phone and iPad). */
  touch: boolean
  view: AccountView
  onView: (view: AccountView) => void
  /** Goes to a page and closes the account; the container decides how (the sheet keeps the trip back, CA-6). */
  go: (to: string, search?: Record<string, string>) => void
  close: () => void
}

function AccountRows({ surface, touch, onView, go, close }: Omit<AccountPanelProps, 'view'>) {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)
  const avatarSrc = useCurrentUserAvatar()
  const display = useDisplayState()
  const { schools, activeSchool, activeSchoolId } = useSchoolChoices()
  const ownPicture = useStudentPhotoGate() === 'allowed'
  const { way, install } = useInstallPrompt()

  if (!user) return null
  const name = user.displayName || user.name
  const multi = schools.length > 1

  return (
    <div className={cn('am-body', surface === 'menu' && !touch && 'am-desktop')}>
      <a
        className="am-me"
        href="/settings/account"
        onClick={(e) => {
          e.preventDefault()
          go('/settings/account')
        }}
      >
        <Avatar decorative name={user.name} src={avatarSrc} className="am-av" />
        <span className="am-tx">
          <b>{name}</b>
          <small>{roleLineOf(user, activeSchoolId, undefined, t)}</small>
        </span>
        <ChevronRight aria-hidden="true" className="am-go" />
      </a>
      <div className="am-rows">
        {ownPicture && (
          <a
            className="am-row"
            href="/settings?view=student-photos"
            onClick={(e) => {
              e.preventDefault()
              go('/settings', { view: 'student-photos' })
            }}
          >
            <Camera aria-hidden="true" />
            <span className="am-l">{t('account.picture')}</span>
            <span className="am-v">{t('account.pictureAdd')}</span>
            <ChevronRight aria-hidden="true" className="am-go" />
          </a>
        )}
        {multi && activeSchool && (
          <button type="button" className="am-row" onClick={() => onView('schools')} data-account-row="school">
            <School aria-hidden="true" />
            <span className="am-l">{t('account.school')}</span>
            <span className="am-v">{activeSchool.name}</span>
            <ChevronRight aria-hidden="true" className="am-go" />
          </button>
        )}
        <button type="button" className="am-row" onClick={() => onView('display')} data-account-row="display">
          {display.dark ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
          <span className="am-l">{t('account.display.withLanguage')}</span>
          <span className="am-v">{displaySummary(display, t)}</span>
          <ChevronRight aria-hidden="true" className="am-go" />
        </button>
        <a
          className="am-row"
          href="/settings"
          onClick={(e) => {
            e.preventDefault()
            go('/settings')
          }}
        >
          <Settings aria-hidden="true" />
          <span className="am-l">{t('settings')}</span>
          <ChevronRight aria-hidden="true" className="am-go" />
        </a>
        {touch && way && (
          <button
            type="button"
            className="am-row"
            data-account-row="install"
            onClick={() => {
              if (way === 'ios') return onView('install')
              close()
              void install()
            }}
          >
            <SquarePlus aria-hidden="true" />
            <span className="am-l">{t('accountSheet.install.row')}</span>
            {way === 'ios' && <ChevronRight aria-hidden="true" className="am-go" />}
          </button>
        )}
        <button
          type="button"
          className="am-row out"
          onClick={() => {
            close()
            void signOut()
          }}
        >
          <LogOut aria-hidden="true" />
          <span className="am-l">{t('signOut')}</span>
        </button>
      </div>
    </div>
  )
}

function LanguageRow({ lang, current, reading }: { lang: AppLanguage; current: SupportedLanguage; reading: string }) {
  const { t } = useTranslation('nav')
  const saveLanguage = useSaveLanguage()
  const self = selfName(lang.id)
  const inReading = readingName(lang.id, reading)
  const sub = [inReading !== self ? inReading : '', lang.partial ? t('account.partial') : ''].filter(Boolean).join(' · ')
  const on = lang.id === current
  return (
    <button type="button" role="menuitemradio" aria-checked={on} className="am-lang" onClick={() => !on && saveLanguage(lang.id)}>
      <span className="am-ot">
        <b className="lg-self" lang={lang.id} dir={lang.rtl ? 'rtl' : undefined}>
          {self}
        </b>
        {sub && <small>{sub}</small>}
      </span>
      <span className="am-ck">{on && <Check aria-hidden="true" />}</span>
    </button>
  )
}

/** The language page (LG-1): built for many languages, whatever the app ships today. */
function LanguagePage({ back, backLabel, inSheet }: { back: () => void; backLabel: string; inSheet: boolean }) {
  const { t, i18n } = useTranslation('nav')
  const settings = useSettings()
  const [q, setQ] = useState('')
  const reading = i18n.language
  const current = normalizePlatformLanguage(i18n.language)

  const { here, rest } = useMemo(() => {
    const device = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]).map(baseLanguage)
    const wanted = new Set([current, ...device, baseLanguage(settings?.locale)])
    const near = APP_LANGUAGES.filter((l) => wanted.has(l.id))
    const others = APP_LANGUAGES.filter((l) => !wanted.has(l.id)).sort((a, b) => readingName(a.id, reading).localeCompare(readingName(b.id, reading), reading))
    return { here: near, rest: others }
  }, [current, settings?.locale, reading])

  const query = q.trim().toLowerCase()
  const hits = query
    ? APP_LANGUAGES.filter((l) => [selfName(l.id), readingName(l.id, reading), readingName(l.id, 'en'), l.id].join(' ').toLowerCase().includes(query))
    : []

  return (
    <div className="am-body">
      {!inSheet && (
        <div className="am-subh">
          <button type="button" className="am-back" onClick={back}>
            <ChevronLeft aria-hidden="true" />
            {backLabel}
          </button>
          <b>{t('language')}</b>
          <span />
        </div>
      )}
      <label className="am-find">
        <Search aria-hidden="true" />
        <PlainInput type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('account.searchLanguages')} placeholder={t('account.searchLanguages')} />
      </label>
      <div className="am-list" role="menu" aria-label={t('language')}>
        {query ? (
          hits.length > 0 ? (
            <>
              <p className="am-gh">{t('account.results')}</p>
              {hits.map((l) => (
                <LanguageRow key={l.id} lang={l} current={current} reading={reading} />
              ))}
            </>
          ) : (
            <p className="am-none">{t('account.noLanguage', { q: q.trim() })}</p>
          )
        ) : (
          <>
            <p className="am-gh">{t('account.hereLanguages')}</p>
            {here.map((l) => (
              <LanguageRow key={l.id} lang={l} current={current} reading={reading} />
            ))}
            {rest.length > 0 && (
              <>
                <p className="am-gh">{t('account.allLanguages')}</p>
                {rest.map((l) => (
                  <LanguageRow key={l.id} lang={l} current={current} reading={reading} />
                ))}
              </>
            )}
          </>
        )}
      </div>
      <p className="am-lf">{t('account.languageFoot')}</p>
    </div>
  )
}

function DisplayPage({ back, inSheet, onLanguage }: { back: () => void; inSheet: boolean; onLanguage: () => void }) {
  const { t, i18n } = useTranslation('nav')
  const language = normalizePlatformLanguage(i18n.language)
  return (
    <div className="am-body">
      {!inSheet && (
        <div className="am-subh">
          <button type="button" className="am-back" onClick={back}>
            <ChevronLeft aria-hidden="true" />
            {t('account.back')}
          </button>
          <b>{t('account.display.title')}</b>
          <span />
        </div>
      )}
      <DisplayView
        end={
          <div className="am-rows">
            <button type="button" className="am-row" onClick={onLanguage} data-account-row="language">
              <Languages aria-hidden="true" />
              <span className="am-l">{t('language')}</span>
              <span className="am-v lg-self" lang={language}>
                {selfName(language)}
              </span>
              <ChevronRight aria-hidden="true" className="am-go" />
            </button>
          </div>
        }
      />
    </div>
  )
}

function SchoolsPage({ back, close, inSheet }: { back: () => void; close: () => void; inSheet: boolean }) {
  const { t } = useTranslation('nav')
  return (
    <div className="am-body">
      {!inSheet && (
        <div className="am-subh">
          <button type="button" className="am-back" onClick={back}>
            <ChevronLeft aria-hidden="true" />
            {t('account.back')}
          </button>
          <b>{t('account.school')}</b>
          <span />
        </div>
      )}
      <SchoolChoiceList asMenu={false} onDone={close} />
    </div>
  )
}

function InstallPage({ back, inSheet }: { back: () => void; inSheet: boolean }) {
  const { t } = useTranslation('nav')
  return (
    <div className="am-body">
      {!inSheet && (
        <div className="am-subh">
          <button type="button" className="am-back" onClick={back}>
            <ChevronLeft aria-hidden="true" />
            {t('account.back')}
          </button>
          <b>{t('accountSheet.install.row')}</b>
          <span />
        </div>
      )}
      <div className="px-4 pb-4">
        <p className="m-0 mb-3 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('accountSheet.install.inSafari')}</p>
        <InstallSteps />
      </div>
    </div>
  )
}

export function AccountPanel(props: AccountPanelProps) {
  const { view, onView, close, surface } = props
  const { t } = useTranslation('nav')
  const back = () => onView('account')
  if (view === 'language') return <LanguagePage back={() => onView('display')} backLabel={t('account.display.title')} inSheet={surface === 'sheet'} />
  if (view === 'display') return <DisplayPage back={back} inSheet={surface === 'sheet'} onLanguage={() => onView('language')} />
  if (view === 'schools') return <SchoolsPage back={back} close={close} inSheet={surface === 'sheet'} />
  if (view === 'install') return <InstallPage back={back} inSheet={surface === 'sheet'} />
  return <AccountRows {...props} />
}
