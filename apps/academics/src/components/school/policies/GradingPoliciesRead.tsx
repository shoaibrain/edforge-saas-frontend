/**
 * Grading policies to read (design v2 `classes/grading-policies`): how a score becomes a grade, for those
 * who can't change the school's settings. Nothing here opens or saves.
 */
import { useEffect, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Award, CircleCheck, ListChecks, Pencil, type LucideIcon } from 'lucide-react'
import type { GradingPolicyResponseDto } from '@aibrains/shared-types'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useTenantContext } from '@edforge/forms'
import { EmptyState, ErrorState, PageHead, SkeletonRows, useIsPhone } from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useCurrentAcademicYear } from '../../../hooks'
import { useGradingPolicies } from '../../../hooks/useGrades'
import { usePromotionRules } from '../../../hooks/usePromotionRules'
import { publishTrail } from '../../../lib/classroom-title'
import { useAcademicsI18n } from '../../../lib/i18n'
import { gradeWord } from '../classes/classes-model'
import { Title } from '../../exams/stage/ExamHead'
import { letterScale, promotionGroups, promotionKey, type PromotionGroup } from './gradingLines'
import { archetypeDefaults } from './promotionDefaults'

type Translate = (key: string, values?: Record<string, unknown>) => string
type Line = { icon: LucideIcon; text: string }

const k = (key: string) => `school.gradingRead.${key}`

function scoreLines(policy: GradingPolicyResponseDto, t: Translate, list: (items: string[]) => string): Line[] {
  const lines: Line[] = [{ icon: Pencil, text: t(k('outOf')) }]
  if (policy.schemeType === 'division' && policy.divisions?.length) {
    const bands = [...policy.divisions].sort((a, b) => b.minPercentage - a.minPercentage)
    lines.push({ icon: Award, text: t(k('divisions'), { list: list(bands.map((d) => t(k('from'), { name: d.label, pct: d.minPercentage }))) }) })
  } else {
    const scale = letterScale(policy)
    if (scale) {
      const { signed, bottom, first, second } = scale
      lines.push({ icon: Award, text: t(k(signed ? 'lettersSigned' : 'letters'), { top: first.letter, bottom, a: first.letter, aPct: first.min, b: second.letter, bPct: second.min }) })
    }
  }
  const weights = policy.categoryWeights.filter((w) => w.weight > 0)
  if (weights.length) lines.push({ icon: ListChecks, text: t(k('weights'), { list: list(weights.map((w) => t(k('weight'), { name: w.categoryName, pct: w.weight }))) }) })
  return lines
}

function promotionLines(groups: PromotionGroup[], t: Translate, list: (items: string[]) => string, grade: (code: string) => string): Line[] {
  return groups.map((g) => ({
    icon: CircleCheck,
    text: t(k(promotionKey(g, groups.length === 1)), { pass: `${g.pass}%`, attendance: `${g.attendance}%`, grades: list(g.grades.map(grade)) }),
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

export function GradingPoliciesRead() {
  const { t, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const phone = useIsPhone()
  useFramePage()
  const back = () => void navigate({ to: '/classrooms', search: { tab: undefined } } as never)
  useDockPlace({ shape: 'record', kind: 'Section', back: { label: t(k('classes')), href: '/academics/classrooms', onPress: back } })
  const schoolId = useActiveSchoolId() || ''
  const year = useCurrentAcademicYear(schoolId)
  const policies = useGradingPolicies(schoolId)
  const rules = usePromotionRules(schoolId)
  const grades = useSchoolEnabledGradeOptions(schoolId)
  const archetype = useTenantContext().archetype ?? null
  const title = t('school.tabs.policies')
  const classes = t(k('classes'))
  useEffect(() => publishTrail('/classrooms', [{ label: classes, path: '/academics/classrooms' }, { label: title }]), [classes, title])

  const sub = year.data?.name ? t(k('year'), { year: year.data.name }) : ''
  const list = (items: string[]) => new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(items)
  const policy = policies.data?.find((p) => p.isDefault && p.isActive !== false)
  const moving = promotionLines(promotionGroups(rules.data ?? [], grades.options.map((o) => o.value), archetypeDefaults(archetype)), t, list, (code) => gradeWord(code, t, String))

  const failure = (
    <ErrorState title={t(k('errorTitle'))} description={t(k('errorBody'))} onRetry={() => { void year.refetch(); void policies.refetch(); void rules.refetch(); grades.retry() }} size="card" />
  )
  let body: ReactNode
  if (year.isError || policies.isError || rules.isError || grades.failed) {
    body = failure
  } else if ((policies.data === undefined && policies.fetchStatus === 'paused') || (rules.data === undefined && rules.fetchStatus === 'paused')) {
    // A first read waiting for a connection: say so rather than wait on placeholders.
    body = failure
  } else if (!policies.data || !rules.data || grades.isLoading) {
    body = (
      <div role="status" aria-label={t(k('loading'))}>
        <SkeletonRows rows={6} />
      </div>
    )
  } else if (!policy) {
    body = <EmptyState icon={<Award aria-hidden="true" className="h-6 w-6" />} title={t(k('emptyTitle'))} description={t(k('emptyBody'))} />
  } else {
    body = (
      <div className="max-w-160">
        <Group title={t(k('scores'))} lines={scoreLines(policy, t, list)} />
        {moving.length > 0 && <Group title={t(k('movingUp'))} lines={moving} />}
        <p className="m-0 px-1 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{t(k('setBy'))}</p>
      </div>
    )
  }

  return (
    <>
      {phone ? <Title title={title} sub={sub} /> : <PageHead title={title} sub={sub} schoolLine />}
      <div className={phone ? undefined : 'mt-4'}>{body}</div>
    </>
  )
}
