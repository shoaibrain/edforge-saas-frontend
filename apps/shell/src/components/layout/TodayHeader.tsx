/**
 * Today's root header on phones (#717 §11.5, plan A2 T1 and I2).
 *
 * The caption is the weekday and date in the school calendar; the large
 * title is the school, never the word "Today". A long name steps down
 * 26/22/20px and wraps in balanced lines; it is never cut. With two or more
 * schools the title opens the school sheet; a one-school organization admin
 * opens Your school (`/schools`). The h1's accessible name is always
 * "Today, {full name}".
 *
 * While classes are still to mark, the principal and the admin get the live
 * attendance strip under the title: counts at a glance, the classes still to
 * mark after a tap (§11.18 G-1 to G-4). It ends by itself when every class
 * is marked. The school settings have no marking cutoff, so it shows no
 * "until".
 */
import { useId, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Ring, Sheet } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, localDigits, schoolToday } from '@edforge/date-utils'
import { useSettings } from '../../lib/shell-context'
import { useAuthStore } from '../../stores/auth.store'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import type { SchoolRecord } from '../../services/tenant.service'
import { formatRate, useHomeAcademicYear, useTodayAttendanceSummary } from '../../hooks/useHomeData'
import { phonePersona } from '../../lib/phone-persona'
import { ATTENDANCE_BOARD_HREF, titleStep } from '../../lib/today-moments'
import { useTodayHeroAway } from '../../lib/today-hero'
import { cn } from '../../lib/utils'
import { SchoolChoiceList } from './SchoolSwitcher'
import { UserMenu } from './UserMenu'
import { TabBar } from './TabBar'
import { COMPACT_TITLE_BOX } from './phone-title'

const STEP_CLASS = { 26: 'text-[1.625rem]', 22: 'text-[1.375rem]', 20: 'text-[1.25rem]' } as const

function SchoolTitle({ compact }: { compact: boolean }) {
  const { t } = useTranslation('dashboard')
  const { t: tNav } = useTranslation('nav')
  const navigate = useNavigate()
  const { schools, activeSchool, isTenantAdmin } = useSchoolChoices()
  const [open, setOpen] = useState(false)
  const name = activeSchool?.name
  // The short name shows when the school set one (§11.5); the h1 always names it in full.
  const shown = (activeSchool as SchoolRecord | null | undefined)?.shortName?.trim() || name
  const text = compact
    ? 'truncate text-[1.0625rem] font-semibold leading-tight'
    : cn('break-words text-balance font-bold leading-[1.15] tracking-[-0.02em]', shown && STEP_CLASS[titleStep(shown)])

  if (!name) {
    return <h1 className={cn('m-0 min-w-0 text-[rgb(var(--text-primary))]', text)}>{tNav('phoneTabs.today')}</h1>
  }

  // The accessible names carry the words on screen, the short name when there is one (#752 UI-05).
  const label = t('phone.today.titleLabel', { school: shown })
  const action = schools.length >= 2 ? 'switch' : isTenantAdmin ? 'school' : null
  if (!action) {
    return (
      <h1 aria-label={label} className={cn('m-0 min-w-0 text-[rgb(var(--text-primary))]', text)}>
        {shown}
      </h1>
    )
  }

  const Chevron = action === 'switch' ? ChevronDown : ChevronRight
  return (
    <>
      <h1 aria-label={label} className="m-0 min-w-0">
        <button
          type="button"
          aria-haspopup={action === 'switch' ? 'dialog' : undefined}
          aria-label={t(action === 'switch' ? 'phone.today.chooseSchool' : 'phone.today.openSchool', { school: shown })}
          onClick={() => (action === 'switch' ? setOpen(true) : void navigate({ to: '/schools' }))}
          className={cn(
            '-ms-1 flex min-h-11 max-w-full items-center gap-1 rounded-lg px-1 text-start text-[rgb(var(--text-primary))] hover:bg-[var(--shell-ni-hover)]',
            text,
          )}
        >
          <span className={cn('min-w-0', compact && 'truncate')}>{shown}</span>
          <Chevron className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
        </button>
      </h1>
      {action === 'switch' && (
        <Sheet open={open} onClose={() => setOpen(false)} title={t('phone.today.chooseTitle')} padded={false} closeOnBack>
          <SchoolChoiceList asMenu={false} onDone={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  )
}

const NAMES_SHOWN = 5

/**
 * I2: "Attendance 38/41" under the title; a tap shows the classes still to mark and the way to them.
 * It waits until Today's moment card has scrolled away, since the card says the same (L-08).
 */
export function LiveAttendanceStrip({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useTranslation('dashboard')
  const navigate = useNavigate()
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const { data: year } = useHomeAcademicYear(schoolId)
  const today = useTodayAttendanceSummary(schoolId, year?.yearId)
  const heroAway = useTodayHeroAway()

  if (!heroAway || today.status !== 'ready' || today.total === 0 || today.taken >= today.total) return null

  const num = (n: number) => localDigits(n, i18n.language)
  const counts = { taken: num(today.taken), total: num(today.total) }
  const share = (today.taken / today.total) * 100
  const left = today.notMarked.length

  return (
    <div className="flex flex-col gap-2 pb-2 pl-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t('phone.live.show', counts)}
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 w-full items-center gap-3 rounded-full bg-[rgb(var(--background-secondary))] px-3 text-[rgb(var(--text-primary))]"
      >
        <Ring percentage={share} size={22} strokeWidth={3} tone="academics" />
        <span className="flex-1 text-start text-base font-semibold">{t('phone.live.label')}</span>
        <span className="text-base font-bold tabular-nums">{t('phone.live.compact', counts)}</span>
      </button>
      {open && (
        <div id={panelId} className="flex flex-col gap-4 rounded-[20px] bg-[rgb(var(--background-secondary))] p-4">
          <div className="flex items-center gap-4">
            <Ring percentage={share} size={64} strokeWidth={7} tone="academics" label={t('phone.today.ringLabel', counts)} />
            <div className="min-w-0">
              <p className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('phone.live.open')}</p>
              <p className="m-0 text-2xl font-bold leading-tight text-[rgb(var(--text-primary))]">{t('phone.live.classes', counts)}</p>
              {today.rate != null && (
                <p className="m-0 text-base text-[rgb(var(--text-secondary))]">
                  {t('phone.live.soFar', { rate: formatRate(today.rate, i18n.language) })}
                </p>
              )}
            </div>
          </div>
          {left > 0 && (
            <section aria-labelledby={`${panelId}-left`} className="flex flex-col gap-1">
              <h2 id={`${panelId}-left`} className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">
                {t('phone.live.notMarked')}
              </h2>
              <ul className="m-0 list-none p-0">
                {today.notMarked.slice(0, NAMES_SHOWN).map((c) => (
                  <li key={c.sectionId} className="flex min-h-11 items-center text-base text-[rgb(var(--text-primary))]">
                    {c.name}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <a
            href={ATTENDANCE_BOARD_HREF}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return
              e.preventDefault()
              setOpen(false)
              void navigate({ href: ATTENDANCE_BOARD_HREF })
            }}
            className="flex h-12 items-center justify-center rounded-[14px] bg-[rgb(var(--tint))] px-4 text-base font-semibold text-[rgb(var(--on-tint))] no-underline"
          >
            {t('phone.live.openClasses', { count: left, n: num(left) })}
          </a>
        </div>
      )}
    </div>
  )
}

/** The header on `/home`: date caption, the school as the title, the live strip; in landscape also the tabs and the avatar. */
export function TodayHeader({ landscape, showTabs, headerLabel }: { landscape: boolean; showTabs: boolean; headerLabel: string }) {
  const { i18n } = useTranslation()
  const settings = useSettings()
  const user = useAuthStore((s) => s.user)
  const { activeSchoolId } = useSchoolChoices()
  const persona = phonePersona(user, activeSchoolId)
  const live = !landscape && (persona === 'principal' || persona === 'admin')
  const date = formatSchoolDate(schoolToday(settings.timezone), 'weekday', {
    calendar: settings.calendarSystem,
    language: i18n.language,
  })

  if (landscape) {
    return (
      <header
        aria-label={headerLabel}
        className="flex h-[calc(44px+var(--safe-top))] flex-none items-center gap-1 bg-[var(--shell-page-bg)] pt-[var(--safe-top)] pl-[max(1rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))]"
      >
        <div className={COMPACT_TITLE_BOX}>
          <SchoolTitle compact />
        </div>
        {showTabs ? <TabBar layout="inline" /> : <span className="flex-1" />}
        <UserMenu variant="sheet" />
      </header>
    )
  }

  return (
    <header aria-label={headerLabel} className="flex flex-none flex-col bg-[var(--shell-page-bg)] pt-[calc(var(--safe-top)+0.625rem)]">
      <div className="flex items-end gap-1 pb-1.5 pl-[max(1.25rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))]">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[0.8125rem] font-medium text-[rgb(var(--text-secondary))]">{date}</span>
          <SchoolTitle compact={false} />
        </div>
      </div>
      {live && activeSchoolId && <LiveAttendanceStrip schoolId={activeSchoolId} />}
    </header>
  )
}
