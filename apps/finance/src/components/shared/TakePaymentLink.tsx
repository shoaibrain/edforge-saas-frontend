/** The phone bar's one trailing action on Finance and Payments: "+" opens the counter. */
import type { MouseEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'

export function TakePaymentLink({ label }: { label: string }) {
  const navigate = useNavigate()
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    void navigate({ to: '/payments/record' })
  }
  return (
    <a
      href="/finance/payments/record"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid h-11 w-11 place-items-center rounded-xl text-[rgb(var(--tint))] no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
    >
      <Plus className="h-6 w-6" aria-hidden="true" />
    </a>
  )
}
