/**
 * After a school opens: the first course, staff member, classroom, student
 * and fee, each checked against what exists, with one Next to the first that
 * is missing. Gone once all five exist.
 */
import { Link } from '@tanstack/react-router'
import { useQueries } from '@tanstack/react-query'
import { CheckCircle2, Circle } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { SettingsCard } from '@/components/settings/SettingsShared'
import { cn } from '@/lib/utils'
import { NEXT_STEPS, NEXT_STEP_PATH, hasFirstRecord } from '@/services/school-progress.service'

export function NextSteps({ schoolId, language }: { schoolId: string; language: string }) {
  const { t } = useTranslation('settings')
  const checks = useQueries({
    queries: NEXT_STEPS.map((step) => ({
      queryKey: ['schoolProgress', schoolId, step],
      queryFn: () => hasFirstRecord(step, schoolId),
      staleTime: 30 * 1000,
    })),
  })
  if (checks.some((c) => c.isPending)) return null
  const steps = NEXT_STEPS.map((key, i) => ({ key, done: checks[i].data === true }))
  const next = steps.find((s) => !s.done)
  if (!next) return null
  const done = steps.filter((s) => s.done).length
  const n = (v: number) => localDigits(String(v), language)
  return (
    <SettingsCard title={t('schoolPages.overview.nextSteps.title')} description={t('schoolPages.overview.nextSteps.sub', { done: n(done), total: n(steps.length) })}>
      <ol className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm">
        {steps.map((s, i) => (
          <li key={s.key} className={cn('flex items-center gap-2.5', s.done && 'text-[rgb(var(--text-secondary))]')}>
            {s.done ? (
              <CheckCircle2 className="h-5 w-5 flex-none text-[rgb(var(--state-success-fg))]" aria-hidden="true" />
            ) : (
              <Circle className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
            )}
            <span className="flex-1">
              <span className="sr-only">{t(s.done ? 'schoolProfile.setup.done' : 'schoolProfile.setup.todo')}: </span>
              {t('schoolPages.overview.ready.step', { n: n(i + 1) })} {t(`schoolPages.overview.nextSteps.steps.${s.key}`)}
            </span>
          </li>
        ))}
      </ol>
      <Link
        to={NEXT_STEP_PATH[next.key] as never}
        className="inline-flex h-10 items-center self-start rounded-lg bg-[rgb(var(--action-primary-bg))] px-4 text-sm font-semibold text-[rgb(var(--action-primary-fg))] no-underline hover:bg-[rgb(var(--action-primary-bg-hover))]"
      >
        {t('schoolPages.overview.ready.next', { step: t(`schoolPages.overview.nextSteps.steps.${next.key}`) })}
      </Link>
    </SettingsCard>
  )
}
