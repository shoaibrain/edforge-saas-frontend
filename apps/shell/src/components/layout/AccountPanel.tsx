/**
 * One account design (N-3, A-3, LG-1): the body the desktop and iPad menu
 * (AccountMenu) and the phone sheet (AccountSheet) share. You, then the few
 * settings that are about you, each one line with its value in words:
 *
 * - you (your photo or initials), to your profile;
 * - School, only with two or more schools (SC-5): it opens the switcher;
 * - Appearance and Contrast: a small solid pop-up menu with a check on the
 *   current choice and "Saved on this device.";
 * - Language: a page built for many languages (LG-1): each in its own
 *   script with its name in the reading language beneath, the device's and
 *   the school's first, the rest in alphabetical order, and a search;
 * - Settings and Sign out.
 *
 * The account circle that opens it never carries another action (R-28).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, ChevronsUpDown, Contrast, Languages, LogOut, Moon, School, Search, Settings, Sun } from 'lucide-react'
import { Avatar } from '@edforge/ui'
import { normalizePlatformLanguage, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { useAuthStore } from '../../stores/auth.store'
import { useThemeStore, type Contrast as ContrastChoice, type Theme } from '../../stores/theme.store'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { useSaveLanguage } from '../../hooks/useLanguagePreference'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { useSettings } from '../../lib/shell-context'
import { roleLineOf } from '../../lib/shell-people'
import { APP_LANGUAGES, baseLanguage, readingName, selfName, type AppLanguage } from '../../config/languages'
import { cn } from '../../lib/utils'
import { SchoolChoiceList } from './SchoolSwitcher'
import './account.css'

export type AccountView = 'account' | 'language' | 'schools'

export interface AccountPanelProps {
  /** `menu`: the desktop popover (pop-ups open to the side). `sheet`: phone and iPad, touch sizes. */
  surface: 'menu' | 'sheet'
  /** Touch sizes (phone and iPad). */
  touch: boolean
  view: AccountView
  onView: (view: AccountView) => void
  /** Goes to a page and closes the account; the container decides how (the sheet keeps the trip back, CA-6). */
  go: (to: string) => void
  close: () => void
}

interface PickOption<T extends string> {
  id: T
  label: string
  sub?: string
}

/** The nearest ancestor that clips its content: the sheet or the iPad panel, else the window. */
function clipBox(from: HTMLElement): { top: number; bottom: number } {
  for (let el = from.parentElement; el; el = el.parentElement) {
    if (getComputedStyle(el).overflowY !== 'visible') {
      const r = el.getBoundingClientRect()
      return { top: r.top, bottom: r.bottom }
    }
  }
  return { top: 0, bottom: window.innerHeight }
}

const EDGE = 8

/**
 * Where a touch pop-up fits inside the sheet that holds it (A-3: the menu never
 * leaves the sheet). Above its row when there is room, below when there is
 * room there, otherwise pinned to the sheet's top edge.
 */
function useInsidePlacement(open: boolean, up: boolean | undefined, wrap: { current: HTMLElement | null }, menu: { current: HTMLElement | null }) {
  const [style, setStyle] = useState<CSSProperties | undefined>()
  const [down, setDown] = useState(false)
  useLayoutEffect(() => {
    setStyle(undefined)
    setDown(false)
    const w = wrap.current
    const m = menu.current
    if (!open || !up || !w || !m) return
    const h = m.offsetHeight
    if (!h) return
    const row = w.getBoundingClientRect()
    const clip = clipBox(w)
    if (row.top - h - 2 >= clip.top + EDGE) return
    if (row.bottom + h + 2 <= clip.bottom - EDGE) {
      setDown(true)
      return
    }
    setStyle({ top: clip.top + EDGE - row.top, bottom: 'auto' })
  }, [open, up, wrap, menu])
  return { style, down }
}

/** One setting as one line, its value in words, and its pop-up menu (A-3). */
function PickRow<T extends string>({
  id,
  icon,
  label,
  value,
  options,
  open,
  onOpen,
  onPick,
  foot,
  up,
}: {
  id: string
  icon: ReactNode
  label: string
  value: T
  options: PickOption<T>[]
  open: boolean
  onOpen: (open: boolean) => void
  onPick: (value: T) => void
  foot: string
  up?: boolean
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const current = options.find((o) => o.id === value)
  const place = useInsidePlacement(open, up, wrap, menu)

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    const outside = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) onOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open, onOpen])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onOpen(false)
      button.current?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    } else if (e.key === 'Tab') {
      onOpen(false)
    }
  }

  return (
    <div ref={wrap} className={cn('am-pw', up && !place.down && 'up')}>
      <button
        ref={button}
        type="button"
        className="am-row am-pick"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `am-pop-${id}` : undefined}
        data-account-pick={id}
        onClick={() => onOpen(!open)}
      >
        {icon}
        <span className="am-l">{label}</span>
        <span className="am-v">{current?.label}</span>
        <ChevronsUpDown aria-hidden="true" className="am-go" />
      </button>
      {open && (
        <div ref={menu} id={`am-pop-${id}`} className="am-pop" role="menu" aria-label={label} style={place.style} onKeyDown={onKeyDown}>
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="menuitemradio"
              aria-checked={o.id === value}
              tabIndex={o.id === value ? 0 : -1}
              className="am-opt"
              onClick={() => {
                onPick(o.id)
                onOpen(false)
                button.current?.focus()
              }}
            >
              <span className="am-ck">{o.id === value && <Check aria-hidden="true" />}</span>
              <span className="am-ot">
                <b>{o.label}</b>
                {o.sub && <small>{o.sub}</small>}
              </span>
            </button>
          ))}
          <p className="am-pf">{foot}</p>
        </div>
      )}
    </div>
  )
}

function AccountRows({ surface, touch, onView, go, close }: Omit<AccountPanelProps, 'view'>) {
  const { t } = useTranslation('nav')
  const { i18n } = useTranslation()
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)
  const avatarSrc = useCurrentUserAvatar()
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)
  const contrast = useThemeStore((s) => s.contrast)
  const setContrast = useThemeStore((s) => s.setContrast)
  const { schools, activeSchool, activeSchoolId } = useSchoolChoices()
  const [pick, setPick] = useState<'appearance' | 'contrast' | null>(null)
  const openPick = (which: 'appearance' | 'contrast') => (open: boolean) => setPick(open ? which : null)

  if (!user) return null
  const name = user.displayName || user.name
  const multi = schools.length > 1
  const language = normalizePlatformLanguage(i18n.language)
  const dark = theme === 'dark'
  const saved = t('account.saved')
  const auto = { label: t('account.automatic'), sub: t('account.followsDevice') }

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
        {multi && activeSchool && (
          <button type="button" className="am-row" onClick={() => onView('schools')} data-account-row="school">
            <School aria-hidden="true" />
            <span className="am-l">{t('account.school')}</span>
            <span className="am-v">{activeSchool.name}</span>
            <ChevronRight aria-hidden="true" className="am-go" />
          </button>
        )}
        <PickRow<Theme>
          id="appearance"
          icon={dark ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
          label={t('appearance')}
          value={theme}
          options={[
            { id: 'system', ...auto },
            { id: 'light', label: t('account.light') },
            { id: 'dark', label: t('account.dark') },
          ]}
          open={pick === 'appearance'}
          onOpen={openPick('appearance')}
          onPick={setTheme}
          foot={saved}
        />
        <PickRow<ContrastChoice>
          id="contrast"
          icon={<Contrast aria-hidden="true" />}
          label={t('account.contrast')}
          value={contrast}
          options={[
            { id: 'system', ...auto },
            { id: 'standard', label: t('account.standard') },
            { id: 'more', label: t('account.more'), sub: t('account.moreSub') },
          ]}
          open={pick === 'contrast'}
          onOpen={openPick('contrast')}
          onPick={setContrast}
          foot={saved}
          up={touch}
        />
        <button type="button" className="am-row" onClick={() => onView('language')} data-account-row="language">
          <Languages aria-hidden="true" />
          <span className="am-l">{t('language')}</span>
          <span className="am-v lg-self" lang={language}>
            {selfName(language)}
          </span>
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
function LanguagePage({ back, inSheet }: { back: () => void; inSheet: boolean }) {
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
            {t('account.back')}
          </button>
          <b>{t('language')}</b>
          <span />
        </div>
      )}
      <label className="am-find">
        <Search aria-hidden="true" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('account.searchLanguages')} placeholder={t('account.searchLanguages')} />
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

export function AccountPanel(props: AccountPanelProps) {
  const { view, onView, close, surface } = props
  const back = () => onView('account')
  if (view === 'language') return <LanguagePage back={back} inSheet={surface === 'sheet'} />
  if (view === 'schools') return <SchoolsPage back={back} close={close} inSheet={surface === 'sheet'} />
  return <AccountRows {...props} />
}
