/** A record's figure at hero size in the display face, the currency set small before it (kit `K.hero`). */
import { cn } from '@edforge/ui'

export function splitMoney(money: string): { unit: string; figure: string } {
  const m = /^(\D*?)\s*([-−]?[\d\u0966-\u096F].*)$/u.exec(money)
  return m ? { unit: m[1].trim(), figure: m[2] } : { unit: '', figure: money }
}

export function RecordHero({ money, className }: { money: string; className?: string }) {
  const { unit, figure } = splitMoney(money)
  return (
    <p
      className={cn('figure-hero m-0 tabular-nums text-[rgb(var(--text-primary))]', className)}
    >
      {unit && <small className="mr-1 font-sans text-lg font-semibold tracking-normal text-[rgb(var(--text-secondary))]">{unit}</small>}
      {figure}
    </p>
  )
}
