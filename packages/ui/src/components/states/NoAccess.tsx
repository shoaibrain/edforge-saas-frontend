/**
 * The one no-access pattern: a title that names what cannot be opened ("You
 * can't open fee setup"), who can grant it, and one way back. Never a 403
 * code, a shield or a red tile.
 */
import type { MouseEvent, ReactNode } from 'react'
import { ChevronLeft, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { cn } from '../../utils'
import { PageHero } from '../page-kit/PageHero'
import { StateCircle } from './EmptyState'
import { stateButton } from './state-button'

export interface NoAccessProps {
  /** What cannot be opened, as a sentence. Defaults to "You can't open this page". */
  title?: ReactNode
  /** Who can grant it. Defaults to "Your school admin can give you access." */
  who?: ReactNode
  /**
   * The one way back. Defaults to Back to Today, going to `/home`. A plain
   * click navigates in the app (the shell's router, or `onClick` when given);
   * a click that asks for a new tab keeps the browser's own behaviour.
   */
  back?: { label?: ReactNode; href?: string; onClick?: () => void }
  /** Heading level of the title: 1 when it is the page's only heading, 2 under a page title. */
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

function NoAccessBlock({ title, who, back, level = 1, className }: Omit<NoAccessProps, 'page'>) {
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
    <section className={cn('flex flex-col items-center gap-2.5 px-6 pb-12 pt-18 text-center', className)}>
      <StateCircle>
        <Lock />
      </StateCircle>
      <Title className="title-2 m-0 text-[rgb(var(--text-primary))]">
        {title ?? t('states.noAccess.title', { defaultValue: "You can't open this page" })}
      </Title>
      <p className="m-0 max-w-90 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">
        {who ?? t('states.noAccess.who', { defaultValue: 'Your school admin can give you access.' })}
      </p>
      <a className={cn(stateButton.plain, 'mt-1.5 no-underline')} href={href} onClick={follow}>
        <ChevronLeft aria-hidden="true" />
        {label}
      </a>
    </section>
  )
}
