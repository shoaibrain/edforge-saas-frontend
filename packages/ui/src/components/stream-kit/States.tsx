import type { ReactNode } from 'react'
import { AlertCircle, Lock, RefreshCw, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { Skeleton } from '../Skeleton'
import { buttons, card, muted } from './styles'

const bone = 'motion-reduce:animate-none'

function CardBones({ tail }: { tail: 'h-5' | 'h-15' | 'h-20' }) {
  const isPhone = useBreakpoint() === 'phone'
  return (
    <div className={cn('py-1.5', !isPhone && 'grid grid-cols-[64px_minmax(0,1fr)] gap-x-4')}>
      {!isPhone && <span />}
      <div className={cn(card, 'px-4.5 py-4')}>
        <div className="flex items-center gap-3">
          <Skeleton className={cn('size-9 rounded-full', bone)} />
          <span className="flex flex-1 flex-col gap-2">
            <Skeleton className={cn('h-3.5 w-2/5 rounded-full', bone)} />
            <Skeleton className={cn('h-3 w-1/4 rounded-full', bone)} />
          </span>
        </div>
        <Skeleton className={cn('mt-3.5 h-3.5 w-[92%] rounded-full', bone)} />
        <Skeleton className={cn('mt-2 h-3.5 w-[70%] rounded-full', bone)} />
        <div className={tail} />
      </div>
    </div>
  )
}

/** Loading in the final shape: the schedule line and bar, the view switch, three posts, and the side column. */
export function StreamLoading({ aside = true }: { aside?: boolean }) {
  const { t } = useTranslation('common')
  const isPhone = useBreakpoint() === 'phone'
  return (
    <div role="status" aria-label={t('streamKit.states.loading')} aria-busy="true">
      <div className="mb-6">
        <Skeleton className={cn('h-4.5 w-3/5 rounded-full', bone)} />
        <Skeleton className={cn('mt-4 h-2 w-full rounded-[4px]', bone)} />
      </div>
      <Skeleton className={cn('mb-5 h-8 w-50 rounded-[10px]', bone)} />
      <div className={cn(!isPhone && aside && 'grid grid-cols-[minmax(0,1fr)_288px] items-start gap-7 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10')}>
        <div className="min-w-0">
          <CardBones tail="h-15" />
          <CardBones tail="h-5" />
          <CardBones tail="h-20" />
        </div>
        {!isPhone && aside && (
          <div>
            <Skeleton className={cn('h-4.5 w-1/2 rounded-full', bone)} />
            <Skeleton className={cn('mt-3 h-45 w-full rounded-[12px]', bone)} />
          </div>
        )}
      </div>
    </div>
  )
}

export interface StreamErrorProps {
  /** "Grade 7 B couldn't open". */
  title: string
  description?: ReactNode
  onRetry: () => void
}

/** The stream didn't load: what happened, that nothing was lost, and Try again. */
export function StreamError({ title, description, onRetry }: StreamErrorProps) {
  const { t } = useTranslation('common')
  return (
    <div role="alert" className={cn(card, 'flex max-w-160 gap-3.5 p-5')}>
      <span className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]">
        <AlertCircle className="size-4.5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h2 className="m-0 text-base leading-6 font-semibold">{title}</h2>
        <p className={cn('mt-1 mb-0 text-phone-footnote leading-4.5', muted)}>{description ?? t('streamKit.states.errorBody')}</p>
        <button type="button" onClick={onRetry} className={cn(buttons.gray, 'mt-3')}>
          <RefreshCw className="size-4" aria-hidden="true" />
          {t('streamKit.states.retry')}
        </button>
      </div>
    </div>
  )
}

export interface StreamNoAccessProps {
  /** What the page is for: "Class pages are for the class's teachers, students and families". */
  what: string
  /** Who can change it: "Your school admin can give you access if your work needs it." */
  who: string
  /** A way back ("Back to Today"). */
  action?: ReactNode
}

/** No access (ABAC: no Classes). One message, nothing of the class shown. */
export function StreamNoAccess({ what, who, action }: StreamNoAccessProps) {
  return (
    <div className="mx-auto flex max-w-110 flex-col items-center px-4 pt-20 pb-10 text-center">
      <span className={cn('grid size-18 place-items-center rounded-full bg-[rgb(var(--background-tertiary))]', muted)}>
        <Lock className="size-8" aria-hidden="true" />
      </span>
      <h2 className="ef-display mt-4 mb-0 text-lg leading-6 font-semibold">{what}</h2>
      <p className={cn('mt-3 mb-0 text-phone-subhead leading-5.5', muted)}>{who}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

/** Offline: what's showing is what was saved, and new posts wait on the device. */
export function StreamOfflineNotice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="mb-5 flex min-h-11 items-center gap-3 rounded-[12px] bg-[rgb(var(--background-tertiary))] px-4 py-2.5 text-phone-subhead leading-5.5">
      <WifiOff className={cn('size-4.5 shrink-0', muted)} aria-hidden="true" />
      <span>{children}</span>
    </div>
  )
}
