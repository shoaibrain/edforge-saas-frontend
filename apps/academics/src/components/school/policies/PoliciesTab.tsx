/**
 * Grading policies (/classrooms?tab=policies): the default policy as a card
 * with its letter scale on a ruler, letter tiles, category weights, pass
 * mark, rounding, the missing-work rule and a health line; other policies
 * below with Make default; Try a score beside them; the promotion rules
 * under the policies. ?mode=edit&policy=<id>
 * and ?mode=new open the full-page editor.
 *
 * Replaces GradingPolicyList and its modal form.
 */
import { navigateApp } from '@edforge/config/school-context-channel'
import { policyErrorMessage, isPolicyDefaultConflict } from '../../../lib/school/policy-errors'
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useResourcePermissions } from '@edforge/abac'
import { CheckCircle2, AlertTriangle, Plus, Pencil } from 'lucide-react'
import { Button, ErrorState, Input, cn } from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { gradeKeys, useGradingPolicies } from '../../../hooks/useGrades'
import { useCurrentAcademicYear } from '../../../hooks'
import { useSections, getSectionTotalFromPages } from '../../../hooks/useSections'
import { updateGradingPolicy, type GradingPolicyResponse } from '../../../services/academics.service'
import { longDate } from '../../../lib/school-date'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { letterBands, letterFor, roundPercent } from '../../../lib/school/policy'
import { draftFrom, validateDraft, type SavedPolicy } from '../../../lib/school/policy-edit'
import { ScaleRuler } from './ScaleRuler'
import { PolicyEditor } from './PolicyEditor'
import { PromotionRules } from './PromotionRules'
import { problemText, ROUNDING_EXAMPLE } from './labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

const WEIGHT_TONES = ['bg-[rgb(var(--area-academics-mark))]', 'bg-[rgb(var(--area-finance-mark))]', 'bg-[rgb(var(--tint))]', 'bg-[rgb(var(--state-warning-mark))]', 'bg-[rgb(var(--state-warning-mark))]', 'bg-[rgb(var(--action-danger-bg))]']

export function PoliciesTab() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as { mode?: 'edit' | 'new'; policy?: string; from?: 'settings' }
  const canManage = useResourcePermissions('settings').manage
  const policiesQuery = useGradingPolicies(schoolId)
  const year = useCurrentAcademicYear(schoolId)
  const sections = useSections({ schoolId, filters: { academicYearId: year.data?.yearId, isActive: true }, limit: 1, enabled: !!year.data?.yearId })
  const classrooms = getSectionTotalFromPages(sections.data) ?? 0
  const calendar = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  const [busy, setBusy] = useState<string | null>(null)

  const policies = useMemo(() => [...(policiesQuery.data ?? [])].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.policyName.localeCompare(b.policyName)), [policiesQuery.data])
  const def = policies.find((p) => p.isDefault) ?? null
  const setSearch = (patch: Record<string, unknown>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })

  // Without the policies the editor would open as a new one and save over the default, and the list would say there are none.
  if (policiesQuery.data === undefined && (policiesQuery.isError || policiesQuery.fetchStatus === 'paused')) {
    return <ErrorState title={t('school.policies.drawn.loadFailed')} onRetry={() => void policiesQuery.refetch()} />
  }

  if (canManage && (search.mode === 'new' || (search.mode === 'edit' && search.policy))) {
    const editing = search.mode === 'edit' ? policies.find((p) => p.policyId === search.policy) ?? null : null
    if (search.mode === 'edit' && policiesQuery.isLoading) return <div className="h-64 rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
    return (
      <PolicyEditor
        key={editing?.policyId ?? 'new'}
        schoolId={schoolId}
        policy={editing}
        policies={policies}
        classrooms={classrooms}
        onDone={() => (search.from === 'settings' ? navigateApp('/settings?view=grading') : setSearch({ mode: undefined, policy: undefined }))}
      />
    )
  }

  const makeDefault = async (p: GradingPolicyResponse) => {
    setBusy(p.policyId)
    try {
      // One PATCH: the server moves the default from the old policy to this one atomically.
      await updateGradingPolicy(p.policyId, schoolId, { isDefault: true })
      await queryClient.invalidateQueries({ queryKey: gradeKeys.policyList(schoolId) })
      toast.success(t('school.policies.madeDefault', { name: p.policyName }))
    } catch (err) {
      toast.error(policyErrorMessage(err, t))
      if (isPolicyDefaultConflict(err)) await queryClient.invalidateQueries({ queryKey: gradeKeys.policyList(schoolId) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-start gap-3">
          <p className="min-w-0 flex-1 text-sm text-[rgb(var(--text-secondary))]">{t('school.policies.intro')}{!canManage && ` ${t('school.policies.adminOnly')}`}</p>
          {canManage && (
            <Button onClick={() => setSearch({ mode: 'new', policy: undefined })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('school.policies.newPolicy')}
            </Button>
          )}
        </div>

        {policiesQuery.isLoading ? (
          <div className="h-80 rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
        ) : policies.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
            <p className="font-semibold text-[rgb(var(--text-primary))]">{t('school.policies.emptyTitle')}</p>
            <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{canManage ? t('school.policies.emptyBody') : t('school.policies.adminOnly')}</p>
          </div>
        ) : (
          policies.map((p) => (
            <PolicyCard
              key={p.policyId}
              policy={p}
              t={t}
              calendar={calendar}
              classrooms={classrooms}
              canEdit={canManage}
              busy={busy === p.policyId}
              onEdit={() => setSearch({ mode: 'edit', policy: p.policyId })}
              onMakeDefault={() => makeDefault(p)}
            />
          ))
        )}

        {policies.length > 0 && canManage && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-5 py-4">
            <span className="min-w-0 flex-1 text-sm text-[rgb(var(--text-secondary))]">
              <b className="block font-semibold text-[rgb(var(--text-primary))]">{t('school.policies.anotherTitle')}</b>
              {t('school.policies.anotherBody')}
            </span>
            <Button variant="outline" onClick={() => setSearch({ mode: 'new', policy: undefined })}>
              {t('school.policies.newPolicy')}
            </Button>
          </div>
        )}

        <PromotionRules schoolId={schoolId} />
      </div>

      {def && <TryScore policy={def} t={t} />}
    </div>
  )
}

function PolicyCard({
  policy,
  t,
  calendar,
  classrooms,
  canEdit,
  busy,
  onEdit,
  onMakeDefault,
}: {
  policy: GradingPolicyResponse
  t: Translate
  calendar: string
  classrooms: number
  canEdit: boolean
  busy: boolean
  onEdit: () => void
  onMakeDefault: () => void
}) {
  const bands = letterBands(policy)
  const pass = policy.minimumPassingGrade
  const lowestPassing = [...bands].reverse().find((b) => b.passing)
  const problems = validateDraft(draftFrom(policy as unknown as SavedPolicy))
  const total = policy.categoryWeights.reduce((n, c) => n + c.weight, 0)
  const ng = policy.letterGrades.find((l) => l.isTerminalFail)
  const drops = new Map((policy.dropLowestScores ?? []).map((d) => [d.categoryId, d.count]))

  return (
    <article aria-label={policy.policyName} className="flex flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold text-[rgb(var(--text-primary))]">
            {policy.policyName}
            {policy.isDefault && <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--area-academics-soft))] px-2 text-xs font-semibold text-[rgb(var(--area-academics-ink))]">{t('school.policies.default')}</span>}
          </h3>
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {policy.schemeType === 'division'
              ? policy.isDefault ? (classrooms ? t('school.policies.gradesAllDivision', { count: classrooms }) : t('school.policies.gradesEveryDivision')) : t('school.policies.notUsedDivision')
              : policy.isDefault ? (classrooms ? t('school.policies.gradesAll', { count: classrooms, scale: policy.gpaScale }) : t('school.policies.gradesEvery', { scale: policy.gpaScale })) : t('school.policies.notUsed', { scale: policy.gpaScale })}
          </p>
          {policy.description && <p className="mt-1 text-sm text-[rgb(var(--text-tertiary))]">{policy.description}</p>}
        </div>
        {canEdit && !policy.isDefault && (
          <Button variant="outline" size="sm" onClick={onMakeDefault} disabled={busy}>
            {t('school.policies.makeDefault')}
          </Button>
        )}
        {canEdit && (
          <Button variant="outline" size="sm" onClick={onEdit} aria-label={t('school.policies.editNamed', { name: policy.policyName })}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            {t('school.policies.edit')}
          </Button>
        )}
      </header>

      {policy.isDefault && (
        <>
          <section aria-label={t('school.policies.scale')} className="flex flex-col gap-3">
            <h4 className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('school.policies.scale')} · <span>{t('school.policies.scaleSub')}</span></h4>
            <ScaleRuler bands={[...bands].reverse()} passMark={pass} label={t('school.policies.rulerAria', { list: bands.map((b) => `${b.letter} ${b.min}–${b.max}`).join(', ') })} passLabel={t('school.policies.passLine', { mark: pass })} />
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
              {bands.map((b) => (
                <li key={b.letter} className={cn('flex flex-col items-center gap-0.5 rounded-lg px-2 py-2 text-center', b.passing ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]')}>
                  <b className="text-base font-bold">{b.letter}</b>
                  <span className="text-2xs tabular-nums">{b.min}–{b.max}</span>
                  <span className="text-2xs tabular-nums">{t('school.policies.gpa', { gpa: b.gpa })}</span>
                  <span className="text-2xs font-semibold">{b.passing ? t('school.policies.pass') : t('school.policies.fail')}</span>
                </li>
              ))}
              {ng && (
                <li className="flex flex-col items-center gap-0.5 rounded-lg bg-[rgb(var(--background-tertiary))] px-2 py-2 text-center text-[rgb(var(--text-secondary))]">
                  <b className="text-base font-bold">{ng.letter}</b>
                  <span className="text-2xs">{t('school.policies.ngShort')}</span>
                </li>
              )}
            </ul>
          </section>

          <section aria-label={t('school.policies.weights')} className="flex flex-col gap-2">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-[rgb(var(--text-secondary))]">
              {t('school.policies.weights')}
              <span className={cn(Math.abs(total - 100) > 0.001 && 'text-[rgb(var(--state-danger-fg))]')}>{t('school.policies.total', { total })}</span>
            </h4>
            {policy.categoryWeights.length > 0 && (
              <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={policy.categoryWeights.map((c) => `${c.categoryName} ${c.weight}%`).join(', ')}>
                {policy.categoryWeights.map((c, i) => (
                  <span key={c.categoryId} className={cn('block h-full', WEIGHT_TONES[i % WEIGHT_TONES.length])} style={{ flexGrow: c.weight, flexBasis: 0 }} />
                ))}
              </div>
            )}
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-[rgb(var(--text-secondary))]">
              {policy.categoryWeights.map((c, i) => (
                <li key={c.categoryId} className="inline-flex items-center gap-1.5">
                  <i className={cn('block h-2 w-2 rounded-full', WEIGHT_TONES[i % WEIGHT_TONES.length])} aria-hidden="true" />
                  {c.categoryName} <b className="font-semibold text-[rgb(var(--text-primary))]">{c.weight}%</b>
                  {(drops.get(c.categoryId) ?? 0) > 0 && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.policies.dropsLowest', { count: drops.get(c.categoryId) })}</span>}
                </li>
              ))}
            </ul>
          </section>

          <dl className="grid grid-cols-1 gap-3 border-t border-[rgb(var(--border-secondary))] pt-3 sm:grid-cols-3">
            <div>
              <dt className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('school.policies.passMark')}</dt>
              <dd className="text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{pass}%</dd>
              <dd className="text-xs text-[rgb(var(--text-secondary))]">{lowestPassing ? t('school.policies.lowestPassing', { letter: lowestPassing.letter }) : '—'}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('school.policies.rounding')}</dt>
              <dd className="text-xl font-bold text-[rgb(var(--text-primary))]">{t(`school.policies.round.${policy.roundingRule}`)}</dd>
              <dd className="text-xs text-[rgb(var(--text-secondary))]">{t('school.policies.roundExample', { from: ROUNDING_EXAMPLE[policy.roundingRule][0], to: ROUNDING_EXAMPLE[policy.roundingRule][1] })}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('school.policies.missing')}</dt>
              <dd className="text-xl font-bold text-[rgb(var(--text-primary))]">{t('school.policies.countsZero')}</dd>
              <dd className="text-xs text-[rgb(var(--text-secondary))]">{t('school.policies.missingNote')}</dd>
            </div>
          </dl>

          <p className={cn('flex items-start gap-2 rounded-lg px-3 py-2 text-sm', problems.length ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]')}>
            {problems.length ? <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />}
            {problems.length ? problems.map((p) => problemText(p, t)).join(' · ') : t('school.policies.healthy')}
          </p>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.policies.lastChanged', { date: longDate(policy.updatedAt, calendar) })}</p>
        </>
      )}
    </article>
  )
}

function TryScore({ policy, t }: { policy: GradingPolicyResponse; t: Translate }) {
  const [value, setValue] = useState('79.996')
  const v = Number(value)
  const ok = value.trim() !== '' && v >= 0 && v <= 100
  const band = ok ? letterFor(v, policy) : null
  const rounded = ok ? roundPercent(v, policy.roundingRule) : null
  return (
    <aside aria-labelledby="try-score-title" className="flex h-fit flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5 xl:sticky xl:top-4">
      <div>
        <h3 id="try-score-title" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.policies.try')}</h3>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.policies.trySub')}</p>
      </div>
      <Input type="number" inputMode="decimal" min={0} max={100} step={0.001} value={value} onChange={(e) => setValue(e.target.value)} aria-label={t('school.policies.tryLabel')} />
      <div aria-live="polite" className={cn('flex items-center gap-3 rounded-xl px-4 py-3', !band ? 'bg-[rgb(var(--background-tertiary))]' : band.passing ? 'bg-[rgb(var(--tint-soft))]' : 'bg-[rgb(var(--state-danger-bg))]')}>
        <b className="text-3xl font-bold text-[rgb(var(--text-primary))]">{band?.letter ?? '—'}</b>
        <span className="text-sm text-[rgb(var(--text-secondary))]">
          <b className="block font-semibold text-[rgb(var(--text-primary))]">
            {!ok ? t('school.policies.tryInvalid') : !band ? t('school.policies.noLetter', { value: rounded?.toFixed(2) }) : band.passing ? t('school.policies.passes') : t('school.policies.below', { mark: policy.minimumPassingGrade })}
          </b>
          {band && t('school.policies.tryDetail', { rounded: rounded?.toFixed(2), gpa: band.gpa, from: band.min, to: band.max })}
        </span>
      </div>
      <div className="flex flex-col gap-2 border-t border-[rgb(var(--border-secondary))] pt-3">
        <h4 className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('school.policies.howTitle')}</h4>
        <ol className="flex flex-col gap-2 text-sm text-[rgb(var(--text-secondary))]">
          {[t('school.policies.how1'), t('school.policies.how2'), t(`school.policies.how3.${policy.roundingRule}`)].map((s, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="grid h-5 w-5 flex-none place-items-center rounded-full bg-[rgb(var(--area-academics-soft))] text-xs font-bold text-[rgb(var(--area-academics-ink))]">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
      </div>
    </aside>
  )
}
