/**
 * The page's own head (design 2.0.14, finance `f-hd` and `f-lt`): the title,
 * on a phone and an iPad the school right under it (SC-7), the day in one line
 * and how old the figures are. The bar takes the title once it is scrolled under.
 */
import { useRef, type ReactNode } from 'react'
import { PageSchoolLine, cn, useIsPhone, useMediaQuery, useShellScrollPart } from '@edforge/ui'

export function PaymentsHead({ title, sub, fresh, actions }: { title: string; sub: string; fresh: ReactNode; actions?: ReactNode }) {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const ref = useRef<HTMLHeadingElement>(null)
  useShellScrollPart('title', ref, phone || touch)
  if (phone || touch) {
    return (
      <header className={cn('flex flex-col', phone ? 'pt-[calc(var(--safe-top)+4px)]' : 'pt-4', fresh ? (phone ? '-mb-1.5' : 'mb-0.75') : phone ? '-mb-0.5' : 'mb-0.5')}>
        <h1 ref={ref} className="ef-ltitle !mb-0.5 !tracking-[-0.02em]">{title}</h1>
        <PageSchoolLine className={phone ? '[&>button]:mb-3.5 [&>button]:mt-3.25' : '[&>button]:mb-0.5 [&>button]:mt-0'} />
        <p className="m-0 text-phone-subhead leading-5 tabular-nums text-text-secondary" data-clarity-mask="true">{sub}</p>
        {fresh && <div className="mt-1">{fresh}</div>}
      </header>
    )
  }
  return (
    <header className="mb-1 flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="title-1 m-0 text-text-primary">{title}</h1>
        <p className="m-0 mt-0.5 text-sm leading-5 tabular-nums text-text-secondary" data-clarity-mask="true">{sub}</p>
        {fresh && <div className="mt-0.5 [&>p]:!text-sm [&>p]:!leading-5">{fresh}</div>}
      </div>
      {actions}
    </header>
  )
}
