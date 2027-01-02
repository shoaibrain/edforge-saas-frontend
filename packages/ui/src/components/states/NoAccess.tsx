/**
 * The one no-access pattern, as the kit draws it (`noAccess`): the state card
 * with a lock in the 72px circle, a title that names what can't be opened
 * ("You can't open fee setup"), who can grant it, and one way back. Never a 403
 * code, a shield or a red tile.
 */
import type { MouseEvent, ReactNode } from 'react'
import { ChevronLeft, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { appLinkClick, navigateApp } from '@edforge/config/school-context-channel'
import type { AppPath } from '@edforge/config/back'
import { cn } from '../../utils'
import { PageHero } from '../page-kit/PageHero'
import { StateCircle } from './EmptyState'
import { stateButton } from './state-button'

export interface NoAccessProps {
  /** What can't be opened, as a sentence. Defaults to "You can't open this page". */
  title?: ReactNode
  /** Who can grant it. Defaults to "Ask your principal or an organization admin." */
  who?: ReactNode
  /**
   * The one way back. Defaults to Back to Today, going to `/home`. A plain
   * click navigates in the app (the shell's router, or `onClick` when given);
   * a click that asks for a new tab keeps the browser's own behaviour.
   * `button` draws it as a button, for the screens the design draws that way.
   */
  back?: { label?: ReactNode; href?: AppPath; onClick?: () => void; button?: boolean }
  /** Heading level of the title. The kit draws it as an h2 under the frame's page title; 1 only where nothing else names the page. @default 2 */
  level?: 1 | 2
  /**
   * The refused screen's own title ("Admit a student"): draws the whole page,
   * that title as its heading and the block under it at level 2.
   */
  page?: ReactNode
  className?: string
}

export function NoAccess({ page, ...props }: NoAccessProps) {
  if (page == null) return <NoAccessBlock {...props} />
  return (
    <div className="flex flex-col p-6 max-sm:px-4">
      <PageHero variant="page" title={page} />
      <NoAccessBlock {...props} level={2} />
    </div>
  )
}

function NoAccessBlock({ title, who, back, level = 2, className }: Omit<NoAccessProps, 'page'>) {
  const Title = level === 2 ? 'h2' : 'h1'
  const { t } = useTranslation('common')
  const label = back?.label ?? t('states.noAccess.back', { defaultValue: 'Back to Today' })
  const href = back?.href ?? '/home'
  const onBack = back?.onClick
  const follow = onBack
    ? (event: MouseEvent<HTMLAnchorElement>) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        onBack()
      }
    : appLinkClick(href)
  return (
    <section className={cn('ef-state', className)}>
      <StateCircle>
        <Lock />
      </StateCircle>
      <Title>{title ?? t('states.noAccess.title', { defaultValue: "You can't open this page" })}</Title>
      <p>{who ?? t('states.noAccess.ask', { defaultValue: 'Ask your principal or an organization admin.' })}</p>
      {back?.button ? (
        <button type="button" className={stateButton.plain} onClick={onBack ?? (() => navigateApp(href))}>
          <ChevronLeft aria-hidden="true" />
          {label}
        </button>
      ) : (
        <a className={stateButton.plain} href={href} onClick={follow}>
          <ChevronLeft aria-hidden="true" />
          {label}
        </a>
      )}
    </section>
  )
}
