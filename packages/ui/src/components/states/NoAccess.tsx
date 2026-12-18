/**
 * The one no-access pattern: a title that names what cannot be opened ("You
 * can't open fee setup"), who can grant it, and one way back. Never a 403
 * code, a shield or a red tile.
 */
import type { ReactNode } from 'react'
import { ChevronLeft, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { StateCircle } from './EmptyState'
import { stateButton } from './state-button'

export interface NoAccessProps {
  /** What cannot be opened, as a sentence. Defaults to "You can't open this page". */
  title?: ReactNode
  /** Who can grant it. Defaults to "Your school admin can give you access." */
  who?: ReactNode
  /** The one way back. Defaults to Back to Today, going to `/home`. */
  back?: { label?: ReactNode; href?: string; onClick?: () => void }
  className?: string
}

export function NoAccess({ title, who, back, className }: NoAccessProps) {
  const { t } = useTranslation('common')
  const label = back?.label ?? t('states.noAccess.back', { defaultValue: 'Back to Today' })
  const content = (
    <>
      <ChevronLeft aria-hidden="true" />
      {label}
    </>
  )
  return (
    <section className={cn('flex flex-col items-center gap-2.5 px-6 pb-12 pt-18 text-center', className)}>
      <StateCircle>
        <Lock />
      </StateCircle>
      <h1 className="title-2 m-0 text-[rgb(var(--text-primary))]">
        {title ?? t('states.noAccess.title', { defaultValue: "You can't open this page" })}
      </h1>
      <p className="m-0 max-w-90 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">
        {who ?? t('states.noAccess.who', { defaultValue: 'Your school admin can give you access.' })}
      </p>
      {back?.onClick ? (
        <button type="button" className={cn(stateButton.plain, 'mt-1.5')} onClick={back.onClick}>
          {content}
        </button>
      ) : (
        <a className={cn(stateButton.plain, 'mt-1.5 no-underline')} href={back?.href ?? '/home'}>
          {content}
        </a>
      )}
    </section>
  )
}
