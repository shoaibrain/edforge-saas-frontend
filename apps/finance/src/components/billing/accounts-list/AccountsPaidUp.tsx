/**
 * The accounts page when nobody owes anything: it says so with the real
 * figures, and offers every account and the families in credit.
 */
import { Check } from 'lucide-react'
import { Button, cn } from '@edforge/ui'

type T = (key: string, o?: Record<string, unknown>) => string

export function AccountsPaidUp({ t, num, everyone, inCredit, wide, onSeeAll }: {
  t: T
  num: (n: number) => string
  everyone: number | null
  inCredit: number | null
  wide: boolean
  onSeeAll: () => void
}) {
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsTable.paid.${key}`, o)
  return (
    <section className={cn('mb-6 mt-4 flex flex-col gap-3', !wide && 'items-center text-center')}>
      {/* guardrail-allow style/icon-in-tile-head: the approved accounts.html draws .ac-clear .ok as this success disc */}
      <span className="grid h-14 w-14 place-items-center rounded-full bg-state-success-bg text-state-success-fg">
        <Check className="h-6 w-6" aria-hidden="true" />
      </span>
      <h2 className="m-0 text-2xl font-semibold leading-8 text-text-primary">{k('title')}</h2>
      <p className="m-0 max-w-prose text-sm text-text-secondary">{k('body')}</p>
      <div className={cn('flex flex-wrap gap-2', !wide && 'justify-center')}>
        {everyone !== null && everyone > 0 && (
          <Button variant="ghost" onClick={onSeeAll}>
            {k('seeAll', { count: everyone, n: num(everyone) })}
          </Button>
        )}
        {inCredit !== null && inCredit > 0 && (
          <Button variant="ghost" onClick={onSeeAll}>
            {k('credit', { count: inCredit, n: num(inCredit) })}
          </Button>
        )}
      </div>
    </section>
  )
}
