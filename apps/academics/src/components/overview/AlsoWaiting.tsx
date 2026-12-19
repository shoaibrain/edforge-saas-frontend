/**
 * "Also waiting" on the overview (AC-15): the rest of the reader's work that
 * is not on the road to the exam, one row each with the action that clears it.
 */
import type { LucideIcon } from 'lucide-react'
import { Button } from '@edforge/ui'
import { useAcademicsI18n } from '../../lib/i18n'

export interface WaitingItem {
  id: string
  title: string
  sub?: string
  action?: { label: string; icon: LucideIcon; onPress: () => void }
}

export function AlsoWaiting({ items, title }: { items: readonly WaitingItem[]; title?: string }) {
  const { t } = useAcademicsI18n()
  if (items.length === 0) return null
  return (
    <section data-also-waiting="">
      <h2 className="m-0 mb-2 px-1 font-[family-name:var(--font-display)] text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))] [font-variation-settings:'wdth'_88]">
        {title ?? t('moduleOverview.today.also.title')}
      </h2>
      <ul className="m-0 list-none overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))] p-0 shadow-raised">
        {items.map((item) => {
          const Go = item.action?.icon
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t-[0.5px] border-[rgb(var(--separator))] px-4 py-3 first:border-t-0">
              <span className="min-w-0 flex-1 basis-48">
                <span className="block text-[0.9375rem] font-semibold leading-5 text-[rgb(var(--text-primary))]">{item.title}</span>
                {item.sub && <span className="block text-[0.8125rem] leading-4.5 text-[rgb(var(--text-secondary))]">{item.sub}</span>}
              </span>
              {item.action && Go && (
                <Button variant="secondary" className="h-9 flex-none gap-2 rounded-full pe-3.5 ps-3 text-sm font-medium shadow-none" onClick={item.action.onPress}>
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
