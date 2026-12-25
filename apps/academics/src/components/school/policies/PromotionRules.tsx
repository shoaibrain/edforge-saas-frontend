/**
 * Promotion rules (/classrooms?tab=policies, under the grading policies): per
 * grade, the pass mark and attendance minimum the year-end promotion
 * suggestions are worked out from. A grade without its own rule uses the
 * archetype's default, which the server writes the first time the grade is
 * evaluated.
 */
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Pencil, RotateCcw } from 'lucide-react'
import { getArchetypeDefaults } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import { useResourcePermissions } from '@edforge/abac'
import { useTenantContext } from '@edforge/forms'
import { Button, ErrorState, Field, InlineAlert, Input, Modal, ModalFooter, cn } from '@edforge/ui'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useDeletePromotionRule, usePromotionRules, useSavePromotionRule } from '../../../hooks/usePromotionRules'
import type { PromotionRule } from '../../../services/academics.service'
import { useAcademicsI18n } from '../../../lib/i18n'
import { gradeName } from '../curriculum/labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

interface Defaults {
  archetypeId: string
  passingThresholdPct: number
  minAttendancePct: number
}

function archetypeDefaults(archetype: string | null): Defaults {
  try {
    const profile = getArchetypeDefaults(archetype ?? 'GENERIC')
    return { archetypeId: profile.archetype, ...profile.promotionDefaults }
  } catch {
    const generic = getArchetypeDefaults('GENERIC')
    return { archetypeId: generic.archetype, ...generic.promotionDefaults }
  }
}

/** A refused rule write in plain words. */
function promotionRuleRefusal(err: unknown, t: Translate): { text: string; reload: boolean } {
  const { status } = readApiError(err)
  if (status === 403) return { text: t('school.promotionRules.refusal.role'), reload: false }
  if (status === 409) return { text: t('school.promotionRules.refusal.changed'), reload: true }
  if (status === 404) return { text: t('school.promotionRules.refusal.gone'), reload: true }
  if (status === 400) return { text: t('school.promotionRules.refusal.invalid'), reload: false }
  return { text: t('school.promotionRules.refusal.failed'), reload: false }
}

const isPercent = (value: string) => value.trim() !== '' && Number(value) >= 0 && Number(value) <= 100

export function PromotionRules({ schoolId }: { schoolId: string }) {
  const { t } = useAcademicsI18n()
  const perms = useResourcePermissions('grades')
  const archetype = useTenantContext().archetype ?? null
  const defaults = useMemo(() => archetypeDefaults(archetype), [archetype])
  const rules = usePromotionRules(schoolId)
  const { options: gradeOptions } = useSchoolEnabledGradeOptions(schoolId)
  const [editing, setEditing] = useState<string | null>(null)
  const [removing, setRemoving] = useState<PromotionRule | null>(null)

  const rows = useMemo(() => {
    const byGrade = new Map((rules.data ?? []).map((r) => [r.gradeLevel, r]))
    const grades: string[] = gradeOptions.map((o) => o.value)
    for (const r of rules.data ?? []) if (!grades.includes(r.gradeLevel)) grades.push(r.gradeLevel)
    return grades.map((grade) => ({ grade, rule: byGrade.get(grade) ?? null }))
  }, [rules.data, gradeOptions])

  return (
    <section aria-labelledby="promotion-rules-title" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
      <header>
        <h3 id="promotion-rules-title" className="text-lg font-bold text-[rgb(var(--text-primary))]">{t('school.promotionRules.title')}</h3>
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {t('school.promotionRules.intro', { pass: defaults.passingThresholdPct, attendance: defaults.minAttendancePct })}
        </p>
      </header>

      {rules.isLoading ? (
        <div className="h-40 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : rules.isError || (rules.data === undefined && rules.fetchStatus === 'paused') ? (
        rules.error && readApiError(rules.error).status === 403 ? (
          <InlineAlert variant="info">{t('school.promotionRules.refusal.roleRead')}</InlineAlert>
        ) : (
          <ErrorState
            size="inline"
            title={t('school.promotionRules.loadFailed')}
            action={<Button variant="outline" size="sm" onClick={() => rules.refetch()}>{t('school.promotionRules.retry')}</Button>}
          />
        )
      ) : (
        <ul className="flex flex-col divide-y divide-[rgb(var(--border-secondary))]">
          {rows.map(({ grade, rule }) =>
            editing === grade ? (
              <li key={grade} className="py-3">
                <RuleEditor schoolId={schoolId} grade={grade} rule={rule} defaults={defaults} t={t} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <RuleRow
                key={grade}
                grade={grade}
                rule={rule}
                defaults={defaults}
                t={t}
                canEdit={rule ? perms.edit : perms.create}
                canRemove={!!rule && !rule.archetypeDefaulted && perms.delete}
                onEdit={() => setEditing(grade)}
                onRemove={() => rule && setRemoving(rule)}
              />
            ),
          )}
        </ul>
      )}

      {removing && <RemoveRuleDialog schoolId={schoolId} rule={removing} defaults={defaults} t={t} onClose={() => setRemoving(null)} />}
    </section>
  )
}

function RuleRow({ grade, rule, defaults, t, canEdit, canRemove, onEdit, onRemove }: {
  grade: string
  rule: PromotionRule | null
  defaults: Defaults
  t: Translate
  canEdit: boolean
  canRemove: boolean
  onEdit: () => void
  onRemove: () => void
}) {
  const pass = rule?.passingThresholdPct ?? defaults.passingThresholdPct
  const attendance = rule?.minAttendancePct ?? defaults.minAttendancePct
  const isDefault = !rule || rule.archetypeDefaulted
  const name = gradeName(grade, t)
  return (
    <li className="flex flex-wrap items-center gap-3 py-3" aria-label={name}>
      <span className="min-w-24 font-semibold text-[rgb(var(--text-primary))]">{name}</span>
      <span className="text-sm text-[rgb(var(--text-secondary))]">{t('school.promotionRules.passMark', { value: pass })}</span>
      <span className="text-sm text-[rgb(var(--text-secondary))]">{t('school.promotionRules.attendance', { value: attendance })}</span>
      <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', isDefault ? 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' : 'bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]')}>
        {isDefault ? t('school.promotionRules.default') : t('school.promotionRules.custom')}
      </span>
      <span className="ml-auto flex gap-2">
        {canRemove && (
          <Button variant="ghost" size="sm" onClick={onRemove} aria-label={t('school.promotionRules.resetNamed', { grade: name })}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t('school.promotionRules.reset')}
          </Button>
        )}
        {canEdit && (
          <Button variant="outline" size="sm" onClick={onEdit} aria-label={t('school.promotionRules.editNamed', { grade: name })}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            {t('school.promotionRules.edit')}
          </Button>
        )}
      </span>
    </li>
  )
}

function RuleEditor({ schoolId, grade, rule, defaults, t, onDone }: {
  schoolId: string
  grade: string
  rule: PromotionRule | null
  defaults: Defaults
  t: Translate
  onDone: () => void
}) {
  const save = useSavePromotionRule(schoolId)
  const [pass, setPass] = useState(String(rule?.passingThresholdPct ?? defaults.passingThresholdPct))
  const [attendance, setAttendance] = useState(String(rule?.minAttendancePct ?? defaults.minAttendancePct))
  const [refusal, setRefusal] = useState<string | null>(null)
  const name = gradeName(grade, t)
  const valid = isPercent(pass) && isPercent(attendance)

  const submit = () => {
    setRefusal(null)
    const passingThresholdPct = Number(pass)
    const minAttendancePct = Number(attendance)
    const input = rule
      ? {
          ruleId: rule.ruleId,
          body: {
            ...(passingThresholdPct !== rule.passingThresholdPct && { passingThresholdPct }),
            ...(minAttendancePct !== rule.minAttendancePct && { minAttendancePct }),
          },
        }
      : { body: { schoolId, gradeLevel: grade, archetypeId: defaults.archetypeId, passingThresholdPct, minAttendancePct, subjectsRequired: [] } }
    if (rule && Object.keys(input.body).length === 0) {
      onDone()
      return
    }
    save.mutate(input, {
      onSuccess: () => {
        toast.success(t('school.promotionRules.saved', { grade: name }))
        onDone()
      },
      onError: (err) => setRefusal(promotionRuleRefusal(err, t).text),
    })
  }

  return (
    <form
      aria-label={t('school.promotionRules.editNamed', { grade: name })}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) submit()
      }}
    >
      <span className="font-semibold text-[rgb(var(--text-primary))]">{name}</span>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t('school.promotionRules.passLabel')} helperText={t('school.promotionRules.passHelp')} error={isPercent(pass) ? undefined : t('school.promotionRules.percentError')} required>
          <Input type="number" inputMode="decimal" min={0} max={100} step={0.5} value={pass} onChange={(e) => setPass(e.target.value)} suffix="%" />
        </Field>
        <Field label={t('school.promotionRules.attendanceLabel')} helperText={t('school.promotionRules.attendanceHelp')} error={isPercent(attendance) ? undefined : t('school.promotionRules.percentError')} required>
          <Input type="number" inputMode="decimal" min={0} max={100} step={0.5} value={attendance} onChange={(e) => setAttendance(e.target.value)} suffix="%" />
        </Field>
      </div>
      {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onDone} disabled={save.isPending}>{t('school.promotionRules.cancel')}</Button>
        <Button type="submit" size="sm" disabled={!valid} isLoading={save.isPending}>{t('school.promotionRules.save')}</Button>
      </div>
    </form>
  )
}

function RemoveRuleDialog({ schoolId, rule, defaults, t, onClose }: {
  schoolId: string
  rule: PromotionRule
  defaults: Defaults
  t: Translate
  onClose: () => void
}) {
  const remove = useDeletePromotionRule(schoolId)
  const [refusal, setRefusal] = useState<string | null>(null)
  const name = gradeName(rule.gradeLevel, t)
  const confirm = () => {
    setRefusal(null)
    remove.mutate(rule.ruleId, {
      onSuccess: () => {
        toast.success(t('school.promotionRules.resetDone', { grade: name }))
        onClose()
      },
      onError: (err) => setRefusal(promotionRuleRefusal(err, t).text),
    })
  }
  return (
    <Modal
      open
      onClose={() => !remove.isPending && onClose()}
      title={t('school.promotionRules.resetTitle', { grade: name })}
      description={t('school.promotionRules.resetBody', { pass: defaults.passingThresholdPct, attendance: defaults.minAttendancePct })}
      size="sm"
    >
      {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={remove.isPending}>{t('school.promotionRules.cancel')}</Button>
        <Button variant="danger" onClick={confirm} isLoading={remove.isPending}>{t('school.promotionRules.reset')}</Button>
      </ModalFooter>
    </Modal>
  )
}
