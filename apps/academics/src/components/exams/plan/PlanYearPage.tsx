/**
 * Plan this year's exams (#1204): pick how the school runs exams and which
 * grades follow it, review the draft exams, confirm. Nothing is scheduled;
 * every exam is created as a draft the admin opens and finishes.
 */
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft } from 'lucide-react'
import { Button, InlineAlert, OptionCardGroup, cn } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { examKeys } from '../../../hooks/useExams'
import { examGradeGroups, gradeListLabel } from '../../../lib/exams/grades'
import { mapLimit } from '../../../lib/exams/paging'
import { planYear, SCHEME_TYPES, type PlanScheme } from '../../../lib/exams/year-plan'
import { useAcademicsI18n } from '../../../lib/i18n'
import { createExam } from '../../../services/academics.service'

const SCHEMES: PlanScheme[] = ['terminals', 'unitFinal', 'monthly']

export function PlanYearPage({ ctx, yearExams }: { ctx: ExamsContext; yearExams: readonly ExamResponseDto[] }) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.plan.${key}`, o)
  const allowed = (s: PlanScheme) => SCHEME_TYPES[s].every((type) => ctx.pattern.length === 0 || ctx.pattern.includes(type))
  const [scheme, setScheme] = useState<PlanScheme>(allowed('unitFinal') ? 'unitFinal' : 'terminals')
  const groups = useMemo(() => examGradeGroups(ctx.gradeChoices), [ctx.gradeChoices])
  const [picked, setPicked] = useState<Set<string>>(() => new Set(groups.map((g) => g.group)))
  const [saving, setSaving] = useState(false)
  const grades = useMemo(() => groups.filter((g) => picked.has(g.group)).flatMap((g) => g.choices.map((c) => c.value)), [groups, picked])
  const whole = grades.length === ctx.gradeChoices.length
  const gl = (codes: readonly string[]) => gradeListLabel(codes, ctx.gradeOrder, ctx.gradeLabel)
  const ordinals = ['1', '2', '3', '4'].map((n) => t(`examModule.ordinals.${n}`))

  const plan = useMemo(
    () =>
      planYear({
        scheme,
        terms: ctx.terms,
        grades,
        existingNames: yearExams.map((e) => e.examName),
        yearLabel: ctx.yearLabel,
        words: (type) => ({ ordinals, typeLabel: t(`examModule.typeLabels.${type}`) }),
        gradeSuffix: whole || grades.length === 0 ? undefined : t('examModule.form.nameGradesMulti', { grades: gl(grades) }),
        isWholeSchool: whole,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheme, ctx.terms, grades, yearExams, ctx.yearLabel, whole],
  )
  const toCreate = plan.filter((p) => !p.existing)
  const termName = (id: string) => ctx.terms.find((x) => x.id === id)?.name ?? ''
  const fmt = (d: string) => formatSchoolDate(d, 'monthDay', { calendar: ctx.calendar, language: ctx.lang })

  const toggle = (group: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(group)) next.delete(group)
      else next.add(group)
      return next
    })

  const confirm = async () => {
    setSaving(true)
    let failed = 0
    await mapLimit(toCreate, 2, async (p) => {
      try {
        await createExam({
          examName: p.name,
          schoolId: ctx.schoolId,
          academicYearId: ctx.academicYearId,
          termId: p.termId,
          examType: p.type as ExamResponseDto['examType'],
          gradeLevels: p.grades,
          startDate: p.startDate,
          endDate: p.endDate,
        })
      } catch {
        failed += 1
      }
    })
    await queryClient.invalidateQueries({ queryKey: examKeys.all })
    setSaving(false)
    if (failed > 0) toast.error(k('partial', { failed, count: toCreate.length }))
    else toast.success(k('done', { count: toCreate.length }))
    void navigate({ to: '/exams', search: {} as never })
  }

  return (
    <div data-page="exam-plan" className="mx-auto flex max-w-3xl flex-col gap-6 p-4 lg:p-6">
      <div>
        <button type="button" onClick={() => void navigate({ to: '/exams', search: {} as never })} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[rgb(var(--tint-ink))]">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {k('back')}
        </button>
        <h1 className="m-0 text-2xl font-semibold text-[rgb(var(--text-primary))]">{k('title')}</h1>
        <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{k('intro')}</p>
      </div>

      <section aria-labelledby="plan-scheme" className="flex flex-col gap-2">
        <h2 id="plan-scheme" className="m-0 text-base font-semibold">{k('scheme.title')}</h2>
        <OptionCardGroup
          shape="soft"
          label={k('scheme.title')}
          value={scheme}
          onChange={(v) => setScheme(v as PlanScheme)}
          options={SCHEMES.map((s) => ({ value: s, title: k(`scheme.${s}.title`), hint: k(`scheme.${s}.hint`), disabled: !allowed(s) }))}
        />
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('explain')}</p>
      </section>

      <section aria-labelledby="plan-grades" className="flex flex-col gap-2">
        <h2 id="plan-grades" className="m-0 text-base font-semibold">{k('grades.title')}</h2>
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('grades.hint')}</p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {groups.map(({ group, choices }) => (
            <li key={group}>
              <label className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-2 text-sm')}>
                <input type="checkbox" className="h-5 w-5" checked={picked.has(group)} onChange={() => toggle(group)} />
                <span className="font-semibold">{t(`examModule.form.gradeGroups.${ctx.archetype === 'PABSON' ? 'PABSON' : 'GENERIC'}.${group}`)}</span>
                <span className="text-[rgb(var(--text-secondary))]">{gl(choices.map((c) => c.value))}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="plan-review" className="flex flex-col gap-2">
        <h2 id="plan-review" className="m-0 text-base font-semibold">{k('review.title')}</h2>
        {ctx.terms.length === 0 ? (
          <InlineAlert variant="warning">{k('review.noTerms')}</InlineAlert>
        ) : plan.length === 0 ? (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('review.none')}</p>
        ) : (
          <ul aria-label={k('review.title')} className="m-0 flex list-none flex-col divide-y divide-[rgb(var(--border-primary)/0.15)] overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))] p-0">
            {plan.map((p) => (
              <li key={p.key} data-existing={p.existing || undefined} className="flex flex-col gap-0.5 px-4 py-3">
                <span className="text-base font-semibold text-[rgb(var(--text-primary))]">{p.name}</span>
                <span className="text-sm text-[rgb(var(--text-secondary))]">
                  {termName(p.termId)} · {p.startDate === p.endDate ? fmt(p.startDate) : `${fmt(p.startDate)} – ${fmt(p.endDate)}`}
                  {p.existing ? ` · ${k('review.exists')}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
        <InlineAlert variant="info">{k('weights')}</InlineAlert>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button className="min-h-11" disabled={saving || toCreate.length === 0} onClick={() => void confirm()}>
          {saving ? k('creating') : k('confirm', { count: toCreate.length })}
        </Button>
        <span className="text-sm text-[rgb(var(--text-secondary))]">{k('draftNote')}</span>
      </div>
    </div>
  )
}
