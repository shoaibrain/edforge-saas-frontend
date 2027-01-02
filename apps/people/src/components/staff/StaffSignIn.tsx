/**
 * A person's Sign-in view (design people/staff/give-login): who this is, the
 * record's tabs, one line on whether they can sign in, and where logins are
 * managed. The Give a login sheet opens over it.
 */
import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { KeyRound } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, cn } from '@edforge/ui'

export interface StaffSignInTab {
  id: string
  label: string
  /** Absent on the tab being read. */
  onOpen?: () => void
}

export interface StaffSignInProps {
  staffId: string
  name: string
  photoUrl?: string
  /** "Teacher · Upper School · joined Jan 26" */
  line: string
  tabs: StaffSignInTab[]
  title: string
  sub: ReactNode
  /** "Give a login", when one can be given. `busy`: an invite is on its way. `off`: none can go now (offline). */
  action?: { label: string; onPress: () => void; busy?: boolean; off?: boolean }
}

const ACCESS = '/settings/organization/access'
const FOCUS = 'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-tint!'

export function StaffSignIn({ staffId, name, photoUrl, line, tabs, title, sub, action }: StaffSignInProps) {
  const { t } = useTranslation('people')
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    const at = buttons.current.indexOf(document.activeElement as HTMLButtonElement)
    if (!step || at < 0) return
    event.preventDefault()
    buttons.current[(at + step + tabs.length) % tabs.length]?.focus()
  }
  return (
    <>
      <div className="mb-5 mt-2 flex items-center gap-4" data-clarity-mask="true">
        <Avatar name={name} photoUrl={photoUrl} personId={staffId} personKind="staff" size="lg" className="h-14! w-14! text-lg!" decorative />
        <div className="min-w-0">
          <h1 className="m-0 font-[family-name:var(--font-display)] text-[28px] font-bold leading-[1.2] tracking-[-0.005em] text-text-primary [font-variation-settings:'wdth'_88] phone:text-2xl phone:leading-[1.2]">{name}</h1>
          <p className="mb-0 mt-0.5 text-sm leading-5.5 text-text-primary">{line}</p>
        </div>
      </div>
      <div role="tablist" aria-label={t('staffProfile.signIn.tabsLabel')} onKeyDown={move} className="mb-5 flex gap-1 overflow-x-auto border-0 border-b border-solid border-separator [scrollbar-width:none] phone:gap-0">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(node) => { buttons.current[index] = node }}
            type="button"
            role="tab"
            aria-selected={!tab.onOpen}
            tabIndex={tab.onOpen ? -1 : 0}
            onClick={tab.onOpen}
            className={cn(
              'relative min-h-11 cursor-pointer whitespace-nowrap border-0 bg-transparent px-3 py-2.5 font-sans text-[15px] phone:px-2.25',
              tab.onOpen ? 'font-medium text-text-secondary' : 'font-semibold text-text-primary after:absolute after:-bottom-px after:left-3 after:right-3 after:h-0.5 after:rounded-sm after:bg-[rgb(var(--text-primary))] after:content-[""] phone:after:left-2.25 phone:after:right-2.25',
              FOCUS,
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="ef-group overflow-hidden rounded-xl bg-background-secondary">
        <div className="flex min-h-14 items-center gap-3 px-4 py-2">
          <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-background-tertiary text-text-secondary">
            <KeyRound className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-medium leading-5.5 text-text-primary">{title}</span>
            <span className="block text-phone-footnote leading-4.5 text-text-secondary">{sub}</span>
          </span>
          {action && (
            <button
              type="button"
              aria-disabled={action.busy || action.off || undefined}
              onClick={action.busy || action.off ? undefined : action.onPress}
              className={cn('inline-flex min-h-10 flex-none cursor-pointer items-center justify-center whitespace-nowrap rounded-xl border-0 bg-transparent px-4 font-sans text-sm font-semibold leading-5.5 text-tint hover:bg-tint-soft hover:text-tint-ink touch:min-h-11 touch:text-base touch:leading-[1.4]', action.off && 'cursor-default opacity-45', FOCUS)}
            >
              {action.label}
            </button>
          )}
        </div>
      </div>
      <p className="mx-4 mb-0 mt-1.5 text-xs leading-4 text-text-tertiary">
        {t('staffProfile.signIn.managed')}{' '}
        <Link to={ACCESS as never} className={cn('text-sm font-medium leading-4 text-tint no-underline', FOCUS)}>{t('staffProfile.signIn.managedLink')}</Link>.
      </p>
    </>
  )
}
