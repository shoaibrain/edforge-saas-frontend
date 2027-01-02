/**
 * Grading policies to read (design v2 `classes/grading-policies`): how a score becomes a grade, for those
 * who can't change the school's settings. Nothing here opens or saves.
 */
import { useEffect, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Award, CircleCheck, ListChecks, Lock, Pencil, type LucideIcon } from 'lucide-react'
import type { GradingPolicyResponseDto, PromotionRuleResponseDto } from '@aibrains/shared-types'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolTime, schoolToday, useSchoolDate } from '@edforge/date-utils'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useTenantContext } from '@edforge/forms'
import { EmptyState, ErrorState, NoAccess, OfflineBanner, PageHead, Skeleton, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useCurrentAcademicYear } from '../../../hooks'
import { useGradingPeriods } from '../../../hooks/useSchool'
import { useGradingPolicies } from '../../../hooks/useGrades'
import { usePromotionRules } from '../../../hooks/usePromotionRules'
import { publishTrail } from '../../../lib/classroom-title'
import { periodId, pickTerm } from '../../../lib/progress'
import { useAcademicsI18n } from '../../../lib/i18n'
import { gradeWord } from '../classes/classes-model'
import { Title } from '../../exams/stage/ExamHead'
import { archetypeDefaults, type Defaults } from './promotionDefaults'

type Translate = (key: string, values?: Record<string, unknown>) => string
type Line = { icon: LucideIcon; text: string }

const k = (key: string) => `school.gradingRead.${key}`
const bare = (letter: string) => letter.replace(/[+\-−]/g, '')

function scoreLines(policy: GradingPolicyResponseDto, t: Translate, list: (items: string[]) => string): Line[] {
  const lines: Line[] = [{ icon: Pencil, text: t(k('outOf')) }]
  if (policy.schemeType === 'division' && policy.divisions?.length) {
    const bands = [...policy.divisions].sort((a, b) => b.minPercentage - a.minPercentage)
    lines.push({ icon: Award, text: t(k('divisions'), { list: list(bands.map((d) => t(k('from'), { name: d.label, pct: d.minPercentage }))) }) })
  } else {
    const grades = [...policy.letterGrades].sort((a, b) => b.minPercentage - a.minPercentage)
    // Where each letter starts: the plain A and B where the school writes them, else the lowest of that letter.
    const floors = new Map<string, number>()
    for (const g of grades) floors.set(bare(g.letter), g.minPercentage)
    for (const g of grades) if (g.letter === bare(g.letter)) floors.set(g.letter, g.minPercentage)
    const [first, second] = [...floors]
    if (first && second) {
      const signed = grades.some((g) => bare(g.letter) !== g.letter)
      const values = { top: first[0], bottom: [...floors.keys()].at(-1), a: first[0], aPct: first[1], b: second[0], bPct: second[1] }
      lines.push({ icon: Award, text: t(k(signed ? 'lettersSigned' : 'letters'), values) })
    }
  }
  const weights = policy.categoryWeights.filter((w) => w.weight > 0)
  if (weights.length) lines.push({ icon: ListChecks, text: t(k('weights'), { list: list(weights.map((w) => t(k('weight'), { name: w.categoryName, pct: w.weight }))) }) })
  return lines
}

function promotionLines(rules: PromotionRuleResponseDto[], enabled: string[], defaults: Defaults, t: Translate, list: (items: string[]) => string, grade: (code: string) => string): Line[] {
  const groups = new Map<string, { pass: number; attendance: number; grades: string[] }>()
  const byGrade = new Map(rules.filter((r) => r.isActive).map((r) => [r.gradeLevel as string, r]))
  // Every grade the school teaches: one without a rule of its own moves up on the school's defaults.
  for (const code of new Set([...enabled, ...byGrade.keys()])) {
    const { passingThresholdPct: pass, minAttendancePct: attendance } = byGrade.get(code) ?? defaults
    const key = `${pass}/${attendance}`
    const group = groups.get(key) ?? { pass, attendance, grades: [] }
    group.grades.push(code)
    groups.set(key, group)
  }
  return [...groups.values()].map((g) => ({
    icon: CircleCheck,
    text: t(k(`${groups.size === 1 ? 'movesUp' : 'movesUpFor'}${g.attendance > 0 ? '' : 'Plain'}`), { pass: g.pass, attendance: g.attendance, grades: list(g.grades.map(grade)) }),
  }))
}

function Group({ title, lines }: { title: string; lines: Line[] }) {
  return (
    <section className="mb-7">
      <h2 className="ef-display m-0 px-1 pb-2 text-lg leading-6.5 font-semibold">{title}</h2>
      <ul className="m-0 list-none rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))] p-0">
        {lines.map(({ icon: Icon, text }) => (
          <li key={text} className="flex min-h-14 items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] px-4 py-2 first:border-t-0">
            <Icon aria-hidden="true" className="h-4.5 w-4.5 shrink-0 text-text-primary" />
            <span className="min-w-0 flex-1 text-phone-subhead leading-5.5 text-text-primary">{text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** `refused`: someone who isn't a teacher or a school leader gets the same page saying so, with the policies unread. */
export function GradingPoliciesRead({ refused = false }: { refused?: boolean }) {
  const { t, i18n } = useAcademicsI18n()
  const { t: tErrors } = useTranslation('errors')
  const navigate = useNavigate()
  const phone = useIsPhone()
  useFramePage()
  const back = () => void navigate({ to: '/classrooms', search: { tab: undefined } } as never)
  useDockPlace({ shape: 'record', kind: 'Section', back: { label: t(k('classes')), href: '/academics/classrooms', onPress: back } })
  const schoolId = useActiveSchoolId() || ''
  const year = useCurrentAcademicYear(schoolId)
  const policies = useGradingPolicies(refused ? '' : schoolId)
  const rules = usePromotionRules(refused ? '' : schoolId)
  const grades = useSchoolEnabledGradeOptions(schoolId)
  const archetype = useTenantContext().archetype ?? null
  const periods = useGradingPeriods(schoolId, year.data?.yearId ?? '', !refused)
  const { format } = useSchoolDate()
  const online = useOnlineStatus()
  const title = t('school.tabs.policies')
  const classes = t(k('classes'))
  useEffect(() => (refused ? undefined : publishTrail('/classrooms', [{ label: classes, path: '/academics/classrooms' }, { label: title }])), [refused, classes, title])

  const sub = year.data?.name ? t(k('year'), { year: year.data.name }) : ''
  const list = (items: string[]) => new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(items)
  const policy = policies.data?.find((p) => p.isDefault && p.isActive !== false)
  const moving = promotionLines(rules.data ?? [], grades.options.map((o) => o.value), archetypeDefaults(archetype), t, list, (code) => gradeWord(code, t, String))

  const termId = pickTerm(periods.data ?? [], schoolToday(getSchoolContext().resolvedSettings?.timezone))
  const term = periods.data?.find((p) => periodId(p) === termId)
  const due = term?.gradesDueDate?.slice(0, 10)
  const dueLine: Line[] = due ? [{ icon: Lock, text: t(k(due === term?.endDate.slice(0, 10) ? 'scoresUntilLastDay' : 'scoresUntil'), { date: format(due, 'monthDayLong') }) }] : []

  // Offline with the page already read, it stays; with nothing saved there is nothing to show.
  const saved = !!policies.data && !!rules.data
  const failed = year.isError || policies.isError || rules.isError || periods.isError || grades.failed

  let body: ReactNode
  if (refused) {
    body = <NoAccess title={tErrors('accessDenied.screens.grading.title')} who={tErrors('accessDenied.screens.grading.who')} />
  } else if (online ? failed : !saved) {
    body = <ErrorState title={t(k('errorTitle'))} description={t(k('errorBody'))} onRetry={() => { void year.refetch(); void policies.refetch(); void rules.refetch(); void periods.refetch(); grades.retry() }} size="card" />
  } else if (!saved || year.isLoading || periods.isLoading || grades.isLoading) {
    body = (
      <div role="status" aria-label={t(k('loading'))}>
        <Skeleton className="h-50 w-full rounded-[var(--radius-md)]" />
        <Skeleton className="mt-7 h-37.5 w-full rounded-[var(--radius-md)]" />
      </div>
    )
  } else if (!policy) {
    body = <EmptyState icon={<Award aria-hidden="true" />} title={t(k('emptyTitle'))} description={t(k('emptyBody'))} />
  } else {
    body = (
      <div className="max-w-160">
        <Group title={t(k('scores'))} lines={[...scoreLines(policy, t, list), ...dueLine]} />
        {moving.length > 0 && <Group title={t(k('movingUp'))} lines={moving} />}
        <p className="m-0 px-1 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{t(k('setBy'))}</p>
      </div>
    )
  }

  return (
    <>
      {phone ? <div className="[&>div>p]:leading-5.5"><Title title={title} sub={sub} /></div> : <PageHead title={title} sub={sub} />}
      <div className={phone ? undefined : 'mt-4'}>
        {!online && saved && !refused && (
          // The shell draws no offline line of its own over a page that has one.
          <div data-page-offline="">
            <OfflineBanner className="mb-4 [&>svg]:!h-4.5 [&>svg]:!w-4.5" message={t(k('offline'), { time: formatSchoolTime(new Date(Math.min(policies.dataUpdatedAt, rules.dataUpdatedAt)), { language: i18n.language }) })} />
          </div>
        )}
        {body}
      </div>
    </>
  )
}
