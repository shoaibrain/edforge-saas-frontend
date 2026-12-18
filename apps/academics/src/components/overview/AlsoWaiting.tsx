/**
 * "Also waiting" on the overview (AC-15): the rest of the reader's work that
 * is not on the road to the exam, one row each with the action that clears it.
 */
import type { LucideIcon } from 'lucide-react'
import { Button, cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../lib/i18n'

export interface WaitingItem {
  id: string
  icon: LucideIcon
  title: string
  sub?: string
  action?: { label: string; icon: LucideIcon; onPress: () => void }
}

export function AlsoWaiting({ items, phone }: { items: readonly WaitingItem[]; phone: boolean }) {
  const { t } = useAcademicsI18n()
  if (items.length === 0) return null
  return (
    <section data-also-waiting="">
      <h2 className="m-0 mb-2 px-1 font-[family-name:var(--font-display)] text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))] [font-variation-settings:'wdth'_88]">
        {t('moduleOverview.today.also.title')}
      </h2>
      <ul className="m-0 list-none overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))] p-0 shadow-raised">
        {items.map((item) => {
          const Icon = item.icon
          const Go = item.action?.icon
          return (
            <li key={item.id} className={cn('flex items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] px-4 py-2.5 first:border-t-0', phone && 'flex-wrap')}>
              <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
                <Icon className="h-4.5 w-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9375rem] font-semibold leading-5 text-[rgb(var(--text-primary))]">{item.title}</span>
                {item.sub && <span className="block text-[0.8125rem] leading-4.5 text-[rgb(var(--text-secondary))]">{item.sub}</span>}
              </span>
              {item.action && Go && (
                <Button variant="secondary" className={cn('h-9 flex-none gap-2 rounded-full pe-3.5 ps-3 text-sm font-medium shadow-none', phone && 'ms-11')} onClick={item.action.onPress}>
                  <Go aria-hidden="true" className="h-5 w-5" />
                  {item.action.label}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
