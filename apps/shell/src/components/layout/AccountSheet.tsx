/**
 * The account on touch devices (N-3): a sheet from the account circle on a
 * phone (or the avatar in a module's top bar), a panel above the dock's
 * account circle on an iPad. The body is the one account design
 * (AccountPanel); this adds the head, "Your account" or "‹ Language", and
 * the close button.
 *
 * A row that leaves (your profile, Settings) records the trip back to the
 * page under the sheet first (`@edforge/config/account-sheet`), so that
 * page's "‹ Account" returns here with the sheet showing (CA-6). Anything may
 * ask for the sheet through that channel; the mounted sheet takes the
 * request.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { ChevronLeft, X } from 'lucide-react'
import { Avatar, Sheet, useFocusTrap, useSheetNavigation } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { clearAccountSheetRequest, isAccountSheetRequested, startAccountTrip, subscribeAccountSheet } from '@edforge/config/account-sheet'
import { useAuthStore } from '../../stores/auth.store'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { AccountPanel, type AccountView } from './AccountPanel'
import { cn } from '../../lib/utils'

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

function Head({ view, back, close }: { view: AccountView; back: () => void; close: () => void }) {
  const { t } = useTranslation('nav')
  const titles: Record<AccountView, string> = {
    account: t('account.title'),
    language: t('language'),
    schools: t('account.school'),
    display: t('account.display.title'),
    install: t('accountSheet.install.row'),
  }
  const title = titles[view]
  return (
    <div className={view === 'display' || view === 'language' ? 'am-sh am-disp' : 'am-sh'}>
      {view !== 'account' && (
        <button type="button" className="am-back sh" aria-label={view === 'language' ? t('account.backToDisplay') : t('account.backAria')} onClick={back}>
          <ChevronLeft aria-hidden="true" />
        </button>
      )}
      <h2>{title}</h2>
      <button type="button" className="am-x" aria-label={t('account.close')} onClick={close}>
        <X aria-hidden="true" />
      </button>
    </div>
  )
}

function Body({ view, setView, close }: { view: AccountView; setView: (v: AccountView) => void; close: () => void }) {
  const navigate = useNavigate()
  const opener = useLocation()
  const sheetNav = useSheetNavigation()
  // The destination takes over the sheet's history entry, so Back returns to the page under it (SH-01),
  // and the trip lets the page's "‹ Account" come back here (CA-6).
  const go = (to: string, search?: Record<string, string>) => {
    startAccountTrip({ from: opener.href, to, replace: sheetNav.replace })
    sheetNav.closeForNavigation()
    close()
    void navigate({ to, search: search as never, replace: sheetNav.replace })
  }
  return (
    <div className="am-sheet-b">
      <AccountPanel surface="sheet" touch view={view} onView={setView} go={go} close={close} />
    </div>
  )
}

/** The iPad's panel above the dock's account circle (am-sheet on regular width). */
function IpadPanel({ open, label, onClose, children }: { open: boolean; label: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  useFocusTrap(panel, open)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  // Portalled to the body: the dock's centring transform would otherwise confine the fixed scrim to the dock's box.
  return createPortal(
    <>
      <div aria-hidden="true" data-account-scrim="" className="fixed inset-0 z-[60] bg-[rgb(var(--background-overlay))] opacity-32 dark:opacity-56" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        data-account-panel=""
        className="ef-touch fixed bottom-26 right-6 z-[61] flex max-h-160 w-95 flex-col overflow-y-auto rounded-[22px] bg-[rgb(var(--background-secondary))] shadow-[var(--shadow-modal)]"
      >
        {children}
      </div>
    </>,
    document.body,
  )
}

export interface AccountSheetProps {
  open: boolean
  onClose: () => void
  /** The dialog's name: "Your account, <name>". */
  label: string
  /** `ipad`: the panel above the dock's account circle; `phone` (default): the sheet from the bottom. */
  placement?: 'phone' | 'ipad'
}

export function AccountSheet({ open, onClose, label, placement = 'phone' }: AccountSheetProps) {
  const [requested, release] = useRequestedOpen()
  const shown = open || requested
  const [view, setView] = useState<AccountView>('account')
  const [wasShown, setWasShown] = useState(shown)
  if (shown !== wasShown) {
    setWasShown(shown)
    if (shown) setView('account')
  }
  const close = () => {
    release()
    onClose()
  }
  const content = (
    <>
      <Head view={view} back={() => setView(view === 'language' ? 'display' : 'account')} close={close} />
      <Body view={view} setView={setView} close={close} />
    </>
  )

  if (placement === 'ipad') {
    return (
      <IpadPanel open={shown} label={label} onClose={close}>
        {content}
      </IpadPanel>
    )
  }
  return (
    <Sheet open={shown} onClose={close} ariaLabel={label} panelElement="div" padded={false} closeOnBack showCloseButton={false} height={view === 'language' ? 'full' : 'auto'}>
      <div data-account-sheet="" className={cn('ef-touch')}>{content}</div>
    </Sheet>
  )
}

/** Your photo or initials as a 36px button that opens the account sheet: the end of a module's phone top bar (DK-10). */
export function AccountAvatarButton({ className }: { className?: string }) {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const avatarSrc = useCurrentUserAvatar()
  const [open, setOpen] = useState(false)
  if (!user) return null
  const label = t('userMenu.label', { name: user.displayName || user.name })
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        data-account-trigger=""
        className={cn(
          'grid h-11 w-11 flex-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]',
          className,
        )}
      >
        <Avatar decorative name={user.name} src={avatarSrc} className="h-9 w-9" />
      </button>
      <AccountSheet open={open} onClose={() => setOpen(false)} label={label} />
    </>
  )
}
