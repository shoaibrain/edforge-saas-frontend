/**
 * The one frame of an Academics page at every size (AC-02). A page names its
 * title, one quiet line under it and its one action; the frame puts them
 * where the Shell kit draws them, so no page draws chrome of its own:
 *
 * - Upright phone: the kit's phone frame. A root page's large title, line and
 *   action go to the shell's bar (the action is the pill at its end); a
 *   pushed page gets "‹ {back}" and its action in the dock.
 * - iPad in the hand: the title row in the page; a root page's action in the
 *   shell's iPad head from the first frame.
 * - Desktop: the title row in the page with the action at its end. The bar
 *   takes the title once it scrolls under it, and the breadcrumb is the way
 *   back.
 *
 *   <AcademicsPage title={t('title')} sub={today} action={{ label: t('admit'), icon: UserPlus, onPress: admit }}>
 *     …
 *   </AcademicsPage>
 */
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { publishPhoneChrome, type PhoneChromeAction, type PhoneChromeHandle } from '@edforge/config/phone-chrome'
import { Button, ErrorState, MobilePageFrame, cn, useHigLabels, useIsPhone, useMediaQuery, type MobilePageBack } from '@edforge/ui'

interface PageAction extends PhoneChromeAction {
  /** Why it can't be done yet, written under it on wide screens while `enabled` is false. */
  reason?: string
}

interface AcademicsPageProps {
  /** The page's name, its one h1. */
  title: string
  /**
   * The page draws its own heading (a record's name beside its face): the h1
   * is for screen readers only and no title row is drawn. The bar still
   * carries the title once scrolled.
   */
  titleHidden?: boolean
  /** One quiet line under the title: the date and term, a count. */
  sub?: string
  /** `root` (default): a place of its own. `pushed`: opened from another page, with `back`. */
  kind?: 'root' | 'pushed'
  /** Pushed pages on a phone: the previous screen's name ("Students"). */
  back?: MobilePageBack
  /** The page's one filled action. */
  action?: PageAction
  /** At most one more, plain. */
  secondary?: PageAction
  /** A ⋯ MoreMenu: the head's end on wide screens, the bar's end on a phone. */
  menu?: ReactNode
  /** Under the title, above the content: a state chip, a step line. */
  head?: ReactNode
  /** A phone's sticky accessory under the title (a SearchBar). */
  accessory?: ReactNode
  state?: 'ready' | 'loading' | 'error'
  onRetry?: () => void
  errorTitle?: string
  /** A page that spans the width (tabs, a table with a side pane) instead of the reading width. */
  wide?: boolean
  className?: string
  children: ReactNode
}

/** While the iPad head shows a root page's action, publish it to the shell. */
function useIpadAction(action: PageAction | undefined, title: string) {
  const handle = useRef<PhoneChromeHandle | null>(null)
  useLayoutEffect(() => {
    if (!action) {
      handle.current?.release()
      handle.current = null
      return
    }
    const value = { title, hideTabBar: false, primaryAction: action }
    if (handle.current) handle.current.update(value)
    else handle.current = publishPhoneChrome(value)
  })
  useLayoutEffect(
    () => () => {
      handle.current?.release()
      handle.current = null
    },
    [],
  )
}

function ActionButton({ action, filled }: { action: PageAction; filled: boolean }) {
  const reasonId = useId()
  const Icon = action.icon
  const blocked = action.enabled === false
  return (
    <span className="flex flex-col items-end gap-1">
      <Button variant={filled ? 'primary' : 'secondary'} className="min-h-9 rounded-full px-3.5" disabled={blocked} aria-describedby={blocked && action.reason ? reasonId : undefined} onClick={action.onPress}>
        {Icon && <Icon aria-hidden="true" className="h-4 w-4" />}
        {action.label}
      </Button>
      {blocked && action.reason && (
        <span id={reasonId} className="max-w-xs text-end text-xs text-[rgb(var(--text-secondary))]">
          {action.reason}
        </span>
      )}
    </span>
  )
}

function WidePage({ title, titleHidden, sub, kind = 'root', action, secondary, menu, head, state = 'ready', onRetry, errorTitle, wide, className, children }: AcademicsPageProps) {
  const labels = useHigLabels()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const ipadAction = touch && kind === 'root' ? action : undefined
  useIpadAction(ipadAction, title)
  const inHead = ipadAction ? undefined : action
  return (
    <div
      data-academics-page=""
      className={cn('mx-auto flex w-full min-w-0 flex-col pb-12', wide ? 'max-w-none' : 'max-w-[var(--content-max)]', touch ? 'px-6' : 'px-8', className)}
    >
      {titleHidden ? (
        <h1 className="sr-only">{title}</h1>
      ) : (
        <div data-page-head="" className="flex flex-wrap items-end gap-3 pb-5 pt-2">
          <div className="min-w-60 flex-1">
            <h1 className={cn('ef-ltitle m-0', touch && 'text-2xl leading-7.5')}>{title}</h1>
            {sub && <p className="m-0 mt-1 text-sm leading-5 text-[rgb(var(--text-secondary))]">{sub}</p>}
          </div>
          {(secondary || inHead || menu) && (
            <div className="flex items-start gap-2">
              {secondary && <ActionButton action={secondary} filled={false} />}
              {inHead && <ActionButton action={inHead} filled />}
              {menu}
            </div>
          )}
        </div>
      )}
      {head}
      {state === 'error' ? (
        <ErrorState size="card" title={errorTitle} action={onRetry ? <Button variant="secondary" onClick={onRetry}>{labels.tryAgain}</Button> : undefined} />
      ) : state === 'loading' ? (
        <div aria-busy="true" className="flex flex-col gap-3">
          <span className="sr-only" role="status">
            {labels.loading}
          </span>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} aria-hidden="true" className="h-15 animate-pulse rounded-xl bg-[rgb(var(--background-secondary))]" />
          ))}
        </div>
      ) : (
        children
      )}
    </div>
  )
}

export function AcademicsPage(props: AcademicsPageProps) {
  const phone = useIsPhone()
  if (!phone) return <WidePage {...props} />
  const { title, titleHidden, sub, kind = 'root', back, action, secondary, menu, head, accessory, state, onRetry, errorTitle, className, children } = props
  return (
    <MobilePageFrame
      chrome={kind}
      title={title}
      titleDisplay={titleHidden ? 'hidden' : 'large'}
      subtitle={sub}
      back={back}
      primaryAction={action}
      secondaryAction={kind === 'pushed' ? secondary : undefined}
      trailing={menu}
      accessory={accessory}
      state={state}
      onRetry={onRetry}
      errorTitle={errorTitle}
      className={className}
    >
      {head}
      {children}
    </MobilePageFrame>
  )
}
