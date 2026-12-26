import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, InlineAlert, Input, NativeSelect, cn } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { useAcademicYears, useCreateDiscountRule, useDiscountRules, useUpdateDiscountRule } from '@edforge/finance-services'
import type { DiscountRule } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { sanitizeAmountInput } from '../../../utils/amount'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { FEE_TYPES } from '../fee-form/fee-form-model'
import {
  MAX_NAMED_STUDENTS,
  SIBLING_CHOICES,
  discountRuleRefusal,
  draftOf,
  draftShape,
  emptyDraft,
  errorKey,
  MAX_NAME_LENGTH,
  overlapsOf,
  serverValidation,
  toCreate,
  toUpdate,
  validate,
  type RuleDraft,
  type RuleField,
  SUPPORTED_KINDS,
  type RuleKind,
} from './discount-rule-model'
import { RuleOverlaps } from './RuleOverlaps'
import { StudentPicker } from './StudentPicker'
import { useRuleWords } from './rule-words'
import { ReadFailed, readFailed } from '../../shared/ReadFailed'

const SEG =
  'inline-flex h-9 items-center rounded-lg border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:opacity-50'
const SEG_OFF =
  'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.8)]'
const SEG_ON = 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'

const KIND_OPTIONS: readonly { kind: RuleKind; key: string }[] = [
  { kind: 'sibling', key: 'form.kindSibling' },
  { kind: 'scholarship', key: 'form.kindScholarship' },
  { kind: 'staff_child', key: 'form.kindStaffChild' },
]

export function DiscountRuleFormPage({ rule }: { rule?: DiscountRule }) {
  const { t, i18n } = useTranslation('payments')
  const w = useRuleWords()
  const k = (key: string, o?: Record<string, unknown>) => w.k(`form.${key}`, o)
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const editing = !!rule
  const canSave = usePermission(editing ? 'edit' : 'create', 'billing', schoolId)

  const yearsRead = useAcademicYears(schoolId)
  const years = yearsRead.data ?? []
  const { label: yearLabel } = useYearLabel()
  const current = years.find((y) => y.isCurrent) ?? years.find((y) => y.status === 'active') ?? years[0]
  const rulesRead = useDiscountRules(schoolId)
  const rules = rulesRead.data ?? []
  const create = useCreateDiscountRule(schoolId)
  const update = useUpdateDiscountRule(schoolId)

  const [draft, setDraft] = useState<RuleDraft | null>(() => (rule ? draftOf(rule) : null))
  const [touched, setTouched] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const [serverFields, setServerFields] = useState<RuleField[]>([])
  // The years arrive after the first render: until one is picked, the draft is on the current year.
  const base = draft ?? emptyDraft('')
  const d: RuleDraft = base.academicYearId ? base : { ...base, academicYearId: current?.yearId ?? '' }
  const put = (patch: Partial<RuleDraft>) => {
    setDraft({ ...d, ...patch })
    setServerFields([])
  }

  const year = years.find((y) => y.yearId === d.academicYearId)
  const errors = validate(d)
  const fieldError = (f: RuleField) =>
    ((touched || (f === 'priority' && d.priorityText.trim() !== '')) && errors.includes(f)) || serverFields.includes(f)
      ? (() => {
          const key = errorKey(f, d.type, d)
          return key === 'nameLong' ? k(`errors.${key}`, { max: MAX_NAME_LENGTH }) : k(`errors.${key}`)
        })()
      : undefined
  const overlaps = overlapsOf(draftShape(d, rule?.id), rules)
  const preview = toCreate(d)
  const legacy = rule && !SUPPORTED_KINDS.includes(rule.condition.type as RuleKind) ? rule.condition.type : null
  const whoLine =
    d.kind === 'sibling' ? w.k('condition.long', { children: d.minSiblings }) : w.k('condition.named', { count: d.studentIds.length })

  const done = (id: string) => void navigate({ to: '/configuration/discount-rules', search: { sel: id } })
  const save = async () => {
    setTouched(true)
    setRefused(null)
    setServerFields([])
    if (errors.length > 0 || !canSave) return
    try {
      if (rule) {
        const patch = toUpdate(d, rule)
        if (Object.keys(patch).length === 0) return done(rule.id)
        await update.mutateAsync({ id: rule.id, data: patch })
        toast.success(k('updated', { name: d.name.trim() }))
        done(rule.id)
      } else {
        const saved = await create.mutateAsync(toCreate(d))
        toast.success(k('created', { name: d.name.trim() }))
        done(saved.id)
      }
    } catch (err) {
      const invalid = serverValidation(err)
      setServerFields(invalid.fields)
      const known = discountRuleRefusal(err, t)
      const { status, message } = readApiError(err)
      setRefused([known ?? (status === 400 ? message : k('failed')), ...invalid.other].join(' '))
    }
  }
  const pending = create.isPending || update.isPending

  return (
    <div className="flex flex-col gap-5 p-6">
      <header>
        <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">
          {editing ? k('editTitle', { name: rule.name }) : k('newTitle')}
        </h1>
        <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
          {editing
            ? k('editSub')
            : k(d.kind === 'scholarship' ? 'newSubScholarship' : d.kind === 'staff_child' ? 'newSubStaffChild' : 'newSub')}
        </p>
      </header>
      <InlineAlert variant="warning" title={k('billing')}>
        {k('billingKept')}
      </InlineAlert>
      {!canSave && <InlineAlert variant="info">{w.k('refused.staff')}</InlineAlert>}
      {legacy && <InlineAlert variant="warning">{k('wasOther', { kind: w.kind(legacy) })}</InlineAlert>}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-4">
          <Section title={k('what')}>
            <div className="grid gap-4 md:grid-cols-2">
              <Field controlId="discount-rule-name" label={k('name')} required error={fieldError('name')} helperText={k('nameHelp')}>
                <Input value={d.name} onChange={(e) => put({ name: e.target.value })} />
              </Field>
              <Field controlId="discount-rule-description" label={k('description')} optionalText={k('optional')}>
                <Input value={d.description} maxLength={1000} onChange={(e) => put({ description: e.target.value })} />
              </Field>
            </div>
          </Section>

          <Section title={k('who')}>
            <Field label={k('kind')}>
              <span role="group" aria-label={k('kind')} className="flex flex-wrap gap-2">
                {KIND_OPTIONS.map(({ kind, key }) => (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={d.kind === kind}
                    className={cn(SEG, d.kind === kind ? SEG_ON : SEG_OFF)}
                    onClick={() => put({ kind })}
                  >
                    {w.k(key)}
                  </button>
                ))}
              </span>
            </Field>

            {d.kind === 'sibling' ? (
              <>
                <p className="text-sm text-[rgb(var(--text-secondary))]">
                  {w.k('condition.long', { children: d.minSiblings })} {w.k('condition.how')}
                </p>
                <Field label={k('children')}>
                  <span role="group" aria-label={k('children')} className="flex flex-wrap gap-2">
                    {[...new Set([...SIBLING_CHOICES, d.minSiblings])].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={d.minSiblings === n}
                        className={cn(SEG, d.minSiblings === n ? SEG_ON : SEG_OFF)}
                        onClick={() => put({ minSiblings: n })}
                      >
                        {k('childrenOption', { children: n })}
                      </button>
                    ))}
                  </span>
                </Field>
              </>
            ) : (
              <>
                {d.kind === 'scholarship' && (
                  <Field
                    controlId="discount-rule-scholarship-label"
                    label={k('scholarshipLabel')}
                    optionalText={k('optional')}
                    helperText={k('scholarshipLabelHelp')}
                  >
                    <Input value={d.scholarshipLabel} maxLength={100} onChange={(e) => put({ scholarshipLabel: e.target.value })} />
                  </Field>
                )}
                <StudentPicker
                  schoolId={schoolId}
                  selected={d.studentIds}
                  onChange={(ids) => put({ studentIds: ids })}
                  max={MAX_NAMED_STUDENTS}
                  label={k('students')}
                  helperText={k('studentsHelp')}
                  error={fieldError('students')}
                />
              </>
            )}
          </Section>

          <Section title={k('howMuch')}>
            <Field label={k('type')}>
              <span role="group" aria-label={k('type')} className="flex flex-wrap gap-2">
                {(['percentage', 'fixed'] as const).map((ty) => (
                  <button
                    key={ty}
                    type="button"
                    aria-pressed={d.type === ty}
                    className={cn(SEG, d.type === ty ? SEG_ON : SEG_OFF)}
                    onClick={() => put({ type: ty })}
                  >
                    {k(`types.${ty}`)}
                  </button>
                ))}
              </span>
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field
                controlId="discount-rule-value"
                label={d.type === 'percentage' ? k('percent') : k('amount')}
                required
                error={fieldError('value')}
                helperText={d.type === 'percentage' ? k('percentHelp') : k('fixedHelp')}
              >
                <Input
                  inputMode="decimal"
                  value={d.valueText}
                  suffix={d.type === 'percentage' ? '%' : undefined}
                  prefix={d.type === 'fixed' ? settings.currency : undefined}
                  onChange={(e) => put({ valueText: sanitizeAmountInput(e.target.value, d.valueText) })}
                />
              </Field>
              {d.type === 'percentage' && (
                <Field
                  controlId="discount-rule-cap"
                  label={k('cap')}
                  optionalText={k('optional')}
                  error={fieldError('cap')}
                  helperText={k('capHelp')}
                >
                  <Input
                    inputMode="decimal"
                    value={d.capText}
                    prefix={settings.currency}
                    onChange={(e) => put({ capText: sanitizeAmountInput(e.target.value, d.capText) })}
                  />
                </Field>
              )}
            </div>
          </Section>

          <Section title={k('fees')}>
            <span role="group" aria-label={k('fees')} className="flex flex-wrap gap-2">
              {[...new Set([...FEE_TYPES, ...d.feeTypes])].map((ft) => {
                const on = d.feeTypes.includes(ft)
                return (
                  <button
                    key={ft}
                    type="button"
                    aria-pressed={on}
                    className={cn(SEG, on ? SEG_ON : SEG_OFF)}
                    onClick={() => put({ feeTypes: on ? d.feeTypes.filter((x) => x !== ft) : [...d.feeTypes, ft] })}
                  >
                    {w.fee(ft)}
                  </button>
                )
              })}
            </span>
            {fieldError('feeTypes') ? (
              <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
                {fieldError('feeTypes')}
              </p>
            ) : (
              <p className="text-sm text-[rgb(var(--text-secondary))]">{k('feesHelp')}</p>
            )}
          </Section>

          <Section title={k('yearPriority')}>
            <ReadFailed reads={[yearsRead]} title={t('loadFailed.years')} />
            <div className="grid gap-4 md:grid-cols-2">
              <NativeSelect
                controlId="discount-rule-year"
                label={k('year')}
                options={years.map((y) => ({ value: y.yearId, label: yearLabel(y) }))}
                value={d.academicYearId || null}
                disabled={editing}
                helperText={editing ? k('yearLocked') : k('yearHelp')}
                error={fieldError('year')}
                onChange={(v) => put({ academicYearId: v ?? '' })}
              />
              <Field controlId="discount-rule-priority" label={k('priority')} error={fieldError('priority')} helperText={k('priorityHelp')}>
                <Input inputMode="numeric" value={d.priorityText} maxLength={10} onChange={(e) => put({ priorityText: e.target.value })} />
              </Field>
            </div>
          </Section>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-4" aria-label={k('preview')}>
          <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] shadow-sm">
            <div className="flex justify-between bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm font-bold text-[rgb(var(--state-warning-fg))]">
              <span>{k('preview')}</span>
              <span>{year ? yearLabel(year) : ''}</span>
            </div>
            <div className="flex flex-col gap-3 px-4 py-4">
              <span className="flex items-baseline gap-2">
                <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{w.amount(preview, formatWhole)}</b>
                <span className="text-sm text-[rgb(var(--text-secondary))]">{w.per(preview, formatWhole)}</span>
              </span>
              <p className="text-sm text-[rgb(var(--text-primary))]">{d.feeTypes.length > 0 ? w.fees(d.feeTypes) : k('noFees')}</p>
              <p className="text-sm text-[rgb(var(--text-secondary))]">{whoLine}</p>
              <div className="flex flex-col gap-1.5 border-t border-[rgb(var(--border-secondary))] pt-3">
                <p className="text-xs font-semibold text-[rgb(var(--text-tertiary))]">{k('withOthers')}</p>
                {readFailed(rulesRead) ? <ReadFailed reads={[rulesRead]} title={t('loadFailed.overlaps')} /> : <RuleOverlaps overlaps={overlaps} />}
              </div>
            </div>
          </div>
          {refused && (
            <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
              {refused}
            </p>
          )}
          {touched && errors.length > 0 && (
            <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
              {k('fix')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" disabled={pending || !canSave} onClick={() => void save()}>
              {pending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
              {editing ? k('save') : k('add')}
            </Button>
            <Link
              to="/configuration/discount-rules"
              search={rule ? { sel: rule.id } : {}}
              className="inline-flex h-10 items-center rounded-lg border border-[rgb(var(--border-primary))] px-4 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]"
            >
              {k('cancel')}
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-4">
      <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{title}</h2>
      {children}
    </section>
  )
}
