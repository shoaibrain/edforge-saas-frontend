import { useState } from 'react'
import { Download, Share, SquarePlus, X, type LucideIcon } from 'lucide-react'
import { focusRingInset } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { cn } from '../../lib/utils'

const VISIT_COUNT_KEY = 'edforge:pwa-install-visits'
const DISMISSED_KEY = 'edforge:pwa-install-dismissed'

let visitRecorded = false

function readVisits(): number {
  try {
    const raw = window.localStorage.getItem(VISIT_COUNT_KEY)
    const parsed = raw ? Number.parseInt(raw, 10) : 0
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  } catch {
    return 0
  }
}

function recordVisitOnce(): number {
  if (visitRecorded) return readVisits()
  visitRecorded = true
  const next = readVisits() + 1
  try {
    window.localStorage.setItem(VISIT_COUNT_KEY, String(next))
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
  return next
}

function isDismissedInStorage(): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export function resetInstallBannerForTests(): void {
  visitRecorded = false
}

export interface PhoneInstallBannerProps {
  dockVisible?: boolean
}

export function PhoneInstallBanner({ dockVisible = true }: PhoneInstallBannerProps) {
  const { t } = useTranslation(['nav', 'common'])
  const { way, install } = useInstallPrompt()
  const [visits] = useState<number>(() => (typeof window === 'undefined' ? 0 : recordVisitOnce()))
  const [dismissed, setDismissed] = useState<boolean>(() => (typeof window === 'undefined' ? false : isDismissedInStorage()))

  if (dismissed || visits < 2 || !way) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // Ignore storage errors.
    }
  }

  const iosSteps: { icon: LucideIcon; text: string }[] = [
    { icon: Share, text: t('nav:accountSheet.install.iosShare') },
    { icon: SquarePlus, text: t('nav:accountSheet.install.iosAdd') },
  ]

  return (
    <aside
      aria-label={way === 'ios' ? t('nav:accountSheet.install.iosTitle') : t('nav:accountSheet.install.row')}
      className={cn(
        'fixed inset-x-4 z-30 rounded-2xl border border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-secondary))] p-3 shadow-lg',
        dockVisible ? 'bottom-[calc(var(--safe-bottom)+5.5rem)]' : 'bottom-[calc(var(--safe-bottom)+1rem)]',
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]"
        >
          <Download strokeWidth={2} className="h-4.5 w-4.5" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="m-0 text-sm font-semibold text-[rgb(var(--text-primary))]">
            {way === 'ios' ? t('nav:accountSheet.install.iosTitle') : t('nav:accountSheet.install.row')}
          </p>

          {way === 'ios' ? (
            <ol className="mt-2 m-0 flex list-none flex-col gap-1.5 p-0">
              {iosSteps.map(({ icon: Icon, text }, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="grid h-6 w-6 flex-none place-items-center rounded-[7px] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]"
                  >
                    <Icon strokeWidth={2} className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-xs text-[rgb(var(--text-secondary))]">{text}</span>
                </li>
              ))}
            </ol>
          ) : (
            <div className="mt-2">
              <button
                type="button"
                onClick={() => void install()}
                className={cn(
                  'min-h-10 rounded-xl border-0 bg-[rgb(var(--tint))] px-3.5 py-2 text-xs font-semibold text-[rgb(var(--on-tint))]',
                  focusRingInset,
                )}
              >
                {t('nav:accountSheet.install.row')}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={dismiss}
          aria-label={t('common:close')}
          className={cn(
            'grid h-10 w-10 flex-none place-items-center rounded-xl border-0 bg-transparent text-[rgb(var(--text-tertiary))]',
            focusRingInset,
          )}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  )
}
