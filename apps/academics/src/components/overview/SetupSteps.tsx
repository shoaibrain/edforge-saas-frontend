/**
 * The overview of a school with no classes yet (AC-15, the review's empty
 * state): how many of the three first steps are done, and the next one with
 * its action. The whole list lives in School setup.
 */
import { Award, Presentation, Users, type LucideIcon } from 'lucide-react'
import { Button, cn } from '@edforge/ui'
import { localDigits } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../lib/i18n'

export interface SetupStep {
  id: 'classes' | 'students' | 'exam'
  done: boolean
  /** The step's action, when the reader may take it. */
  onGo?: () => void
}

const ICON: Record<SetupStep['id'], LucideIcon> = { classes: Presentation, students: Users, exam: Award }

export function SetupSteps({ steps, phone, onSeeAll }: { steps: readonly SetupStep[]; phone: boolean; onSeeAll?: () => void }) {
  const { t, i18n, formatNumber } = useAcademicsI18n()
  const num = (n: number) => localDigits(formatNumber(n), i18n.language)
  const k = (key: string) => `moduleOverview.today.setup.${key}`
  const next = steps.find((s) => !s.done)
  if (!next) return null
  const Icon = ICON[next.id]
  return (
    <section data-setup-steps="" className="flex max-w-180 flex-col gap-4">
      <p className="m-0 text-sm leading-5 text-[rgb(var(--text-secondary))]">
        {t(k('progress'), { done: num(steps.filter((s) => s.done).length), total: num(steps.length) })}
        {onSeeAll && (
          <>
            {' · '}
            <a
              href="/academics/setup"
              className="text-[rgb(var(--tint-ink))] underline"
              onClick={(e) => {
                e.preventDefault()
                onSeeAll()
              }}
            >
              {t(k('seeAll'))}
            </a>
          </>
        )}
      </p>
      <div className={cn('flex gap-4 rounded-2xl bg-[rgb(var(--background-secondary))] p-5 shadow-raised', phone ? 'flex-col' : 'items-center')}>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span aria-hidden="true" className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
            <Icon className="h-6.5 w-6.5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="m-0 text-base font-semibold leading-5.5 text-[rgb(var(--text-primary))]">{t(k(next.id))}</h2>
            {!phone && <p className="m-0 text-[0.8125rem] leading-4.5 text-[rgb(var(--text-secondary))]">{t(k(`${next.id}Body`))}</p>}
          </div>
        </div>
        {phone && <p className="m-0 text-[0.8125rem] leading-4.5 text-[rgb(var(--text-secondary))]">{t(k(`${next.id}Body`))}</p>}
        {next.onGo && (
          <Button className={cn('rounded-full', phone ? 'min-h-11 w-full' : 'h-10')} onClick={next.onGo}>
            {t(k(`${next.id}Go`))}
          </Button>
        )}
      </div>
    </section>
  )
}
