import type { ReactNode } from 'react'
import { cn } from '@edforge/ui'

export const card = 'rounded-2xl bg-background-secondary shadow-raised dark:border-[0.5px] dark:border-separator dark:shadow-none'
export const heading = 'm-0 text-phone-body font-semibold leading-6 tracking-normal'
export const quiet = 'text-sm leading-5 text-text-secondary'
/** A page's main button where the design draws it tall, and across a phone. */
export const mainButton = 'h-auto min-h-12 px-5.5 text-base leading-[1.4] phone:w-full [&_svg]:h-5 [&_svg]:w-5'

/** The school's words as a family receives them (the design's speech bubble). */
export function Bubble({ title, body, foot, className }: { title: string; body: string; foot?: ReactNode; className?: string }) {
  return (
    <p data-clarity-mask="true" className={cn('my-2 ms-4.5 text-text-primary whitespace-pre-line rounded-[14px] rounded-br-[4px] bg-background-tertiary px-3.5 py-2.5 text-phone-subhead leading-5.5', className)}>
      <b className="block font-semibold">{title}</b>
      {body}
      {foot && <small className="mt-1 block text-end text-xs leading-4 text-text-secondary">{foot}</small>}
    </p>
  )
}

/** A school that has the feature off, said plainly. */
export function Calm({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="max-w-140 py-5">
      <p className="m-0 mb-1.5 text-base leading-6 text-text-primary">{title}</p>
      <p className={cn('m-0', quiet)}>{detail}</p>
    </div>
  )
}
