/**
 * RowLink — a table row that is a real link (#790 S6-05, L-5). The row's
 * first cell holds an `<a href>` whose overlay covers the whole row, so a
 * click anywhere on it follows the link, while the browser keeps what links
 * give: open in a new tab, copy the link, Enter from the keyboard, the
 * address in the status bar. A plain click stays in the app (`onOpen`, the
 * list's own navigate); a click with a modifier or the middle button is
 * left to the browser.
 *
 * The row needs `ROW_LINK_ROW` (it positions the overlay). A cell with its
 * own control (a checkbox, a menu) takes `ROW_LINK_CONTROL`, which lifts it
 * above the overlay so the control keeps its own click.
 *
 * `searchHref` builds the link for a row that opens Quick look in the page
 * (`?sel=`): the same page with the key set, or removed to close it again.
 */
import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react'
import { cn } from '../../utils'
import { isModifiedClick } from './row-href'

/** On the `<tr>`: positions the link's overlay. */
export const ROW_LINK_ROW = 'relative'
/** On a `<td>` with its own control: above the overlay. */
export const ROW_LINK_CONTROL = 'relative z-[1]'

export interface RowLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> {
  href: string
  /** A plain click: the list's own navigation, without a page load. */
  onOpen?: () => void
  children: ReactNode
}

export function RowLink({ href, onOpen, children, className, ...rest }: RowLinkProps) {
  const onClick = onOpen
    ? (event: MouseEvent<HTMLAnchorElement>) => {
        if (event.defaultPrevented || isModifiedClick(event)) return
        event.preventDefault()
        onOpen()
      }
    : undefined
  return (
    <a
      href={href}
      onClick={onClick}
      data-row-link=""
      className={cn(
        'text-inherit no-underline outline-none',
        "after:absolute after:inset-0 after:content-['']",
        'focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[rgb(var(--border-focus))]',
        className,
      )}
      {...rest}
    >
      {children}
    </a>
  )
}
