/**
 * Today's bar on a phone on its side (#717 §11.5, plan A2 T1): the school as
 * the title, the tabs inline, the account. With two or more schools the title
 * opens the school sheet; a one-school organization admin opens Your school
 * (`/schools`). The h1's accessible name is always "Today, {full name}".
 *
 * Upright, Today has the root header like every other root screen: the word
 * "Today" alone, no date line and no school switcher (#756 SH-2); switching
 * schools lives in the account sheet.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Sheet } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import type { SchoolRecord } from '../../services/tenant.service'
import { SchoolChoiceList } from './SchoolSwitcher'
import { UserMenu } from './UserMenu'
import { TabBar } from './TabBar'
import { COMPACT_TITLE_BOX } from './phone-title'

function SchoolTitle() {
  const { t } = useTranslation('dashboard')
  const { t: tNav } = useTranslation('nav')
  const navigate = useNavigate()
  const { schools, activeSchool, isTenantAdmin } = useSchoolChoices()
  const [open, setOpen] = useState(false)
  const name = activeSchool?.name
  // The short name shows when the school set one (§11.5); the h1 always names it in full.
  const shown = (activeSchool as SchoolRecord | null | undefined)?.shortName?.trim() || name
  const text = 'truncate font-sans text-[1.0625rem] font-semibold leading-tight'

  if (!name) {
    return <h1 className={`m-0 min-w-0 text-[rgb(var(--text-primary))] ${text}`}>{tNav('phoneTabs.today')}</h1>
  }

  // The accessible names carry the words on screen, the short name when there is one (#752 UI-05).
  const label = t('phone.today.titleLabel', { school: shown })
  const action = schools.length >= 2 ? 'switch' : isTenantAdmin ? 'school' : null
  if (!action) {
    return (
      <h1 aria-label={label} className={`m-0 min-w-0 text-[rgb(var(--text-primary))] ${text}`}>
        {shown}
      </h1>
    )
  }

  const Chevron = action === 'switch' ? ChevronDown : ChevronRight
  return (
    <>
      <h1 aria-label={label} className="m-0 min-w-0 font-sans">
        <button
          type="button"
          aria-haspopup={action === 'switch' ? 'dialog' : undefined}
          aria-label={t(action === 'switch' ? 'phone.today.chooseSchool' : 'phone.today.openSchool', { school: shown })}
          onClick={() => (action === 'switch' ? setOpen(true) : void navigate({ to: '/schools' }))}
          className={`-ms-1 flex min-h-11 max-w-full items-center gap-1 rounded-lg px-1 text-start text-[rgb(var(--text-primary))] hover:bg-[var(--shell-ni-hover)] ${text}`}
        >
          <span className="min-w-0 truncate">{shown}</span>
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

/** The header on `/home` on a phone on its side: the school as the title, the tabs, the account. */
export function TodayHeader({ showTabs, headerLabel }: { showTabs: boolean; headerLabel: string }) {
  return (
    <header
      aria-label={headerLabel}
      className="flex h-[calc(44px+var(--safe-top))] flex-none items-center gap-1 bg-[var(--shell-page-bg)] pt-[var(--safe-top)] pl-[max(1rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))]"
    >
      <div className={COMPACT_TITLE_BOX}>
        <SchoolTitle />
      </div>
      {showTabs ? <TabBar layout="inline" /> : <span className="flex-1" />}
      <UserMenu variant="sheet" />
    </header>
  )
}
