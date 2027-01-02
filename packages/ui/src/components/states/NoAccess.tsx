/**
 * The one no-access pattern, as the kit draws it (`noAccess`): the state card
 * with a lock in the 72px circle, a title that names what can't be opened
 * ("You can't open fee setup"), who can grant it, and one way back. Never a 403
 * code, a shield or a red tile.
 */
import type { MouseEvent, ReactNode } from 'react'
import { ChevronLeft, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useFramePage } from '@edforge/config/dock-place'
import { appLinkClick, navigateApp } from '@edforge/config/school-context-channel'
import type { AppPath } from '@edforge/config/back'
import { cn } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { MobilePageFrame } from '../hig/MobilePageFrame'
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
  /**
   * The line the drawing writes under that title ("Winter term"). Passing it, or
   * null when there is none to say, draws the page as a list page heads itself.
   */
  line?: ReactNode
  className?: string
}

export function NoAccess({ page, line, ...props }: NoAccessProps) {
  if (page == null) return <NoAccessBlock {...props} />
  if (line !== undefined) return <ListRefusal page={page} line={line} {...props} />
  return (
    <div className="flex flex-col p-6 max-sm:px-4">
      <PageHero variant="page" title={page} />
      <NoAccessBlock {...props} level={2} />
    </div>
  )
}

function ListRefusal({ page, line, ...props }: Omit<NoAccessProps, 'page' | 'line'> & { page: ReactNode; line: ReactNode }) {
  const phone = useIsPhone()
  if (phone) {
    return (
      <MobilePageFrame title={String(page)} chrome="root" state="ready" className="bg-transparent">
        {line && <p className="-mt-3 mb-0 text-phone-subhead leading-5.5 text-text-secondary">{line}</p>}
        <NoAccessBlock {...props} level={2} />
      </MobilePageFrame>
    )
  }
  return (
    <div className="flex flex-col gap-4 pb-24">
      <FrameMargins />
      <PageHero variant="page" title={page} description={line} descriptionBelow />
      <NoAccessBlock {...props} level={2} />
    </div>
  )
}

/** As the list pages do from 768 px: the frame's margins, none of their own. */
function FrameMargins() {
  useFramePage({ wide: true })
  return null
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
