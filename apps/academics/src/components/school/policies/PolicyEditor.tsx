/**
 * The grading policy editor (?tab=policies&mode=edit&policy=<id>, mode=new):
 * name and use, letters and GPA with a live ruler and inline errors, pass
 * mark, NG, GPA scale, the result scheme (letter and GPA, or Division bands),
 * categories with weights and drop-lowest, rounding, and a "Before you save"
 * panel listing problems and the scores that would change letter. Save goes
 * to the first problem; leaving with unsaved changes asks first. While the
 * server re-derives letters (acadRederiveLetters), saving the policy that
 * grades every classroom asks first, because it rewrites saved letters.
 *
 * The default can only move to another policy, never vanish.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { useAcadFlag } from '@edforge/abac'
import { Button, Checkbox, Input, RadioGroup, Select, Switch, Textarea, cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useCreateGradingPolicy, useUpdateGradingPolicy } from '../../../hooks/useGrades'
import { type GradingPolicyResponse } from '../../../services/academics.service'
import { letterBands } from '../../../lib/school/policy'
import {
  draftAsPolicy,
  draftFrom,
  draftToPayload,
  letterChanges,
  validateDraft,
  weightsTotal,
  type Draft,
  type DraftCategory,
  type DraftDivision,
  type DraftLetter,
  type SavedPolicy,
} from '../../../lib/school/policy-edit'
import { ConfirmationDialog } from '../../common/ConfirmationDialog'
import { ScaleRuler } from './ScaleRuler'
import { problemText, ROUNDING_EXAMPLE } from './labels'

let rowSeq = 0
const rowKey = () => `n${(rowSeq += 1)}`

function targetId(target: string): string {
  return `policy-${target.replace(':', '-')}`
}

function Section({ n, title, children, id }: { n: number; title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} aria-labelledby={`policy-sec-${n}`} className="flex flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
      <h3 id={`policy-sec-${n}`} className="flex items-center gap-2.5 text-base font-bold text-[rgb(var(--text-primary))]">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-[rgb(var(--crayon-violet-soft))] text-xs font-bold text-[rgb(var(--crayon-violet-ink))]">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  )
}

function FieldError({ messages, id }: { messages: string[]; id?: string }) {
  if (messages.length === 0) return null
  return (
    <p id={id} role="alert" className="text-sm font-medium text-[rgb(var(--state-danger-fg))]">
      {messages.join(' ')}
    </p>
  )
}

export function PolicyEditor({
  schoolId,
  policy,
  policies,
  classrooms,
  onDone,
}: {
  schoolId: string
  policy: GradingPolicyResponse | null
  policies: GradingPolicyResponse[]
  classrooms: number
  onDone: () => void
}) {
  const { t } = useAcademicsI18n()
  const saved = policy as unknown as SavedPolicy | null
  const initial = useMemo(() => {
    const d = draftFrom(saved)
    if (!saved && policies.length === 0) d.isDefault = true
    return d
  }, [saved, policies.length])
  const [draft, setDraft] = useState<Draft>(initial)
  const [leaving, setLeaving] = useState(false)
  const [rewriting, setRewriting] = useState(false)
  const [tried, setTried] = useState(false)
  const rederives = useAcadFlag('acadRederiveLetters')
  const createPolicy = useCreateGradingPolicy()
  const updatePolicy = useUpdateGradingPolicy()
  const saving = createPolicy.isPending || updatePolicy.isPending

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const problems = validateDraft(draft)
  const at = (target: string) => problems.filter((p) => p.target === target).map((p) => problemText(p, t))
  const show = (target: string) => (tried || dirty ? at(target) : [])
  const asPolicy = draftAsPolicy(draft)
  const bands = letterBands(asPolicy)
  const changes = policy ? letterChanges(policy, asPolicy) : []
  const pass = Number(draft.passMark)
  const lowestPassing = [...bands].reverse().find((b) => b.min >= pass)
  const wasDefault = !!policy?.isDefault
  const currentDefault = policies.find((p) => p.isDefault && p.policyId !== policy?.policyId) ?? null

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const setLetter = (k: string, patch: Partial<DraftLetter>) => setDraft((d) => ({ ...d, letters: d.letters.map((l) => (l.key === k ? { ...l, ...patch } : l)) }))
  const setCategory = (k: string, patch: Partial<DraftCategory>) => setDraft((d) => ({ ...d, categories: d.categories.map((c) => (c.key === k ? { ...c, ...patch } : c)) }))
  const setDivision = (k: string, patch: Partial<DraftDivision>) => setDraft((d) => ({ ...d, divisions: d.divisions.map((b) => (b.key === k ? { ...b, ...patch } : b)) }))

  const goTo = (target: string) => {
    const el = document.getElementById(targetId(target))
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    el?.focus()
  }

  const leave = () => (dirty ? setLeaving(true) : onDone())

  const rewritesLetters = rederives && draft.isDefault

  const persist = async () => {
    const payload = draftToPayload(draft, (policy?.letterGrades ?? []).filter((l) => l.isTerminalFail))
    try {
      if (policy) await updatePolicy.mutateAsync({ policyId: policy.policyId, schoolId, data: payload })
      else await createPolicy.mutateAsync({ ...payload, schoolId })
      onDone()
    } catch {
      // The mutation hooks show the refusal's copy (lib/school/policy-errors) and reload on a conflict;
      // the editor stays open so nothing typed is lost.
    }
  }

  const save = () => {
    setTried(true)
    if (problems.length > 0) {
      goTo(problems[0].target)
      return
    }
    if (rewritesLetters) setRewriting(true)
    else void persist()
  }

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={leave} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('school.policies.back')}
      </button>
      <div>
        <h2 className="text-xl font-bold text-[rgb(var(--text-primary))]">{policy ? t('school.policies.editTitle', { name: policy.policyName }) : t('school.policies.newTitle')}</h2>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{policy?.isDefault ? t('school.policies.editNoteDefault') : t('school.policies.editNote')}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Section n={1} title={t('school.policies.sec.name')}>
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
              {t('school.policies.field.name')}
              <Input id={targetId('name')} value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={200} aria-invalid={show('name').length > 0} />
            </label>
            <FieldError messages={show('name')} />
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
              {t('school.policies.field.description')}
              <Textarea value={draft.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} rows={2} />
            </label>
            <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.policies.nameHint')}</p>
            <div className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3">
              <Switch
                checked={draft.isDefault}
                disabled={wasDefault || (!policy && policies.length === 0)}
                onChange={(checked) => set({ isDefault: checked })}
                label={t('school.policies.defaultSwitch')}
                description={wasDefault ? t('school.policies.defaultLocked') : currentDefault ? t('school.policies.defaultMove', { name: currentDefault.policyName }) : t('school.policies.defaultFirst')}
              />
            </div>
          </Section>

          <Section n={2} title={t('school.policies.sec.scale')} id={targetId('letters')}>
            <ScaleRuler bands={[...bands].reverse()} passMark={Number.isFinite(pass) ? pass : null} label={t('school.policies.rulerAria', { list: bands.map((b) => `${b.letter} ${b.min}–${b.max}`).join(', ') })} passLabel={t('school.policies.passLine', { mark: draft.passMark })} />
            <div role="table" aria-label={t('school.policies.lettersTable')} className="flex flex-col gap-1.5">
              <div role="row" className="grid grid-cols-[72px_1fr_1fr_80px_72px_32px] gap-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                {['letter', 'from', 'to', 'gpa', 'result'].map((k) => <span key={k} role="columnheader">{t(`school.policies.col.${k}`)}</span>)}
                <span role="columnheader"><span className="sr-only">{t('school.policies.remove')}</span></span>
              </div>
              {draft.letters.map((l) => {
                const msgs = show(`letter:${l.key}`)
                const passing = Number(l.from) >= pass
                return (
                  <div key={l.key} role="row" className="flex flex-col gap-1">
                    <div className="grid grid-cols-[72px_1fr_1fr_80px_72px_32px] items-center gap-2">
                      <Input id={targetId(`letter:${l.key}`)} value={l.letter} onChange={(e) => setLetter(l.key, { letter: e.target.value })} maxLength={5} aria-label={t('school.policies.col.letter')} aria-invalid={msgs.length > 0} />
                      <Input type="number" step={0.01} min={0} max={100} value={l.from} onChange={(e) => setLetter(l.key, { from: e.target.value })} aria-label={t('school.policies.fromFor', { letter: l.letter })} />
                      <Input type="number" step={0.01} min={0} max={100} value={l.to} onChange={(e) => setLetter(l.key, { to: e.target.value })} aria-label={t('school.policies.toFor', { letter: l.letter })} />
                      <Input type="number" step={0.1} min={0} max={Number(draft.gpaScale)} value={l.gpa} onChange={(e) => setLetter(l.key, { gpa: e.target.value })} aria-label={t('school.policies.gpaFor', { letter: l.letter })} />
                      <span className={cn('inline-flex h-6 w-fit items-center rounded-md px-2 text-xs font-semibold', passing ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' : 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]')}>
                        {passing ? t('school.policies.pass') : t('school.policies.fail')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, letters: d.letters.filter((x) => x.key !== l.key) }))}
                        disabled={draft.letters.length <= 1}
                        aria-label={t('school.policies.removeLetter', { letter: l.letter || '?' })}
                        className="grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-secondary))] disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <FieldError messages={msgs} />
                  </div>
                )
              })}
            </div>
            <Button variant="outline" size="sm" className="w-fit" onClick={() => setDraft((d) => ({ ...d, letters: [...d.letters, { key: rowKey(), letter: '', from: '', to: '', gpa: '' }] }))}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t('school.policies.addLetter')}
            </Button>

            <div className="grid grid-cols-1 gap-4 border-t border-[rgb(var(--border-secondary))] pt-4 sm:grid-cols-3">
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
                {t('school.policies.passMark')}
                <Input id={targetId('pass')} type="number" min={0} max={100} step={0.01} value={draft.passMark} onChange={(e) => set({ passMark: e.target.value })} aria-invalid={show('pass').length > 0} />
                <span className="text-xs font-normal text-[rgb(var(--text-secondary))]">{lowestPassing && lowestPassing.min === pass ? t('school.policies.passExplains', { letter: lowestPassing.letter, mark: draft.passMark }) : ''}</span>
                <FieldError messages={show('pass')} />
              </label>
              <div className="flex flex-col gap-1.5 text-sm">
                <span className="font-semibold text-[rgb(var(--text-primary))]">{t('school.policies.ng')}</span>
                <Checkbox checked={draft.ng} onChange={(e) => set({ ng: e.target.checked })} label={t('school.policies.ngAdd')} description={t('school.policies.ngHelp')} />
              </div>
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
                {t('school.policies.gpaScale')}
                <Select value={draft.gpaScale} onChange={(v) => v && set({ gpaScale: v as Draft['gpaScale'] })} options={[{ value: '4.0', label: '4.0' }, { value: '5.0', label: '5.0' }]} aria-label={t('school.policies.gpaScale')} />
              </label>
            </div>
          </Section>

          <Section n={3} title={t('school.policies.sec.scheme')} id={targetId('divisions')}>
            <RadioGroup
              aria-label={t('school.policies.sec.scheme')}
              name="scheme"
              variant="card"
              direction="horizontal"
              value={draft.scheme}
              onChange={(v) => set({ scheme: v as Draft['scheme'] })}
              options={(['letter_gpa', 'division'] as const).map((s) => ({
                value: s,
                label: t(`school.policies.scheme.${s}`),
                description: t(`school.policies.scheme.${s}Help`),
              }))}
            />
            {draft.scheme === 'division' && (
              <>
                <div role="table" aria-label={t('school.policies.divisionsTable')} className="flex flex-col gap-1.5">
                  <div role="row" className="grid grid-cols-[1fr_120px_32px] gap-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                    {['division', 'from'].map((k) => <span key={k} role="columnheader">{t(`school.policies.col.${k}`)}</span>)}
                    <span role="columnheader"><span className="sr-only">{t('school.policies.remove')}</span></span>
                  </div>
                  {draft.divisions.map((b) => {
                    const msgs = show(`division:${b.key}`)
                    return (
                      <div key={b.key} role="row" className="flex flex-col gap-1">
                        <div className="grid grid-cols-[1fr_120px_32px] items-center gap-2">
                          <Input id={targetId(`division:${b.key}`)} value={b.label} onChange={(e) => setDivision(b.key, { label: e.target.value })} maxLength={60} aria-label={t('school.policies.col.division')} aria-invalid={msgs.length > 0} />
                          <Input type="number" step={0.01} min={0} max={100} value={b.min} onChange={(e) => setDivision(b.key, { min: e.target.value })} aria-label={t('school.policies.divisionFrom', { label: b.label || '?' })} />
                          <button
                            type="button"
                            onClick={() => setDraft((d) => ({ ...d, divisions: d.divisions.filter((x) => x.key !== b.key) }))}
                            aria-label={t('school.policies.removeDivision', { label: b.label || '?' })}
                            className="grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-secondary))]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                        <FieldError messages={msgs} />
                      </div>
                    )
                  })}
                </div>
                <FieldError messages={show('divisions')} />
                <Button variant="outline" size="sm" className="w-fit" onClick={() => setDraft((d) => ({ ...d, divisions: [...d.divisions, { key: rowKey(), label: '', min: '' }] }))}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('school.policies.addDivision')}
                </Button>
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.policies.divisionsHint')}</p>
              </>
            )}
          </Section>

          <Section n={4} title={t('school.policies.sec.categories')} id={targetId('categories')}>
            <p className={cn('text-sm font-semibold', Math.abs(weightsTotal(draft) - 100) > 0.001 ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--crayon-teal-ink))]')}>{t('school.policies.total', { total: Math.round(weightsTotal(draft) * 100) / 100 })}</p>
            <div role="table" aria-label={t('school.policies.categoriesTable')} className="flex flex-col gap-1.5">
              <div role="row" className="grid grid-cols-[1fr_90px_140px_90px_32px] gap-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                {['category', 'weight', 'usually', 'dropLowest'].map((k) => <span key={k} role="columnheader">{t(`school.policies.col.${k}`)}</span>)}
                <span role="columnheader"><span className="sr-only">{t('school.policies.remove')}</span></span>
              </div>
              {draft.categories.map((c) => {
                const msgs = show(`category:${c.key}`)
                return (
                  <div key={c.key} role="row" className="flex flex-col gap-1">
                    <div className="grid grid-cols-[1fr_90px_140px_90px_32px] items-center gap-2">
                      <Input id={targetId(`category:${c.key}`)} value={c.name} onChange={(e) => setCategory(c.key, { name: e.target.value })} aria-label={t('school.policies.col.category')} aria-invalid={msgs.length > 0} />
                      <Input type="number" min={0} max={100} value={c.weight} onChange={(e) => setCategory(c.key, { weight: e.target.value })} aria-label={t('school.policies.weightFor', { name: c.name })} />
                      <Select
                        value={c.usually}
                        onChange={(v) => setCategory(c.key, { usually: (v ?? '') as DraftCategory['usually'] })}
                        clearable
                        placeholder="—"
                        options={[{ value: 'formative', label: t('school.policies.formative') }, { value: 'summative', label: t('school.policies.summative') }]}
                        aria-label={t('school.policies.usuallyFor', { name: c.name })}
                      />
                      <Input type="number" min={0} max={10} value={c.dropLowest} onChange={(e) => setCategory(c.key, { dropLowest: e.target.value })} aria-label={t('school.policies.dropFor', { name: c.name })} />
                      <button
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, categories: d.categories.filter((x) => x.key !== c.key) }))}
                        aria-label={t('school.policies.removeCategory', { name: c.name || '?' })}
                        className="grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-secondary))]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <FieldError messages={msgs} />
                  </div>
                )
              })}
            </div>
            <FieldError messages={show('categories')} />
            <Button variant="outline" size="sm" className="w-fit" onClick={() => setDraft((d) => ({ ...d, categories: [...d.categories, { key: rowKey(), categoryId: '', name: '', weight: '0', usually: '', dropLowest: '0' }] }))}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t('school.policies.addCategory')}
            </Button>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.policies.usuallyHint')}</p>
          </Section>

          <Section n={5} title={t('school.policies.sec.rounding')}>
            <RadioGroup
              aria-label={t('school.policies.rounding')}
              name="rounding"
              variant="card"
              direction="horizontal"
              value={draft.rounding}
              onChange={(v) => set({ rounding: v as Draft['rounding'] })}
              options={(['nearest', 'up', 'down'] as const).map((r) => ({
                value: r,
                label: t(`school.policies.round.${r}`),
                description: t('school.policies.roundBecomes', { from: ROUNDING_EXAMPLE[r][0], to: ROUNDING_EXAMPLE[r][1] }),
              }))}
            />
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.policies.roundHint')}</p>
          </Section>
        </div>

        <aside aria-labelledby="policy-before-save" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5 xl:sticky xl:top-4">
          <h3 id="policy-before-save" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.policies.beforeSave')}</h3>
          {problems.length > 0 ? (
            <div className="flex flex-col gap-2 rounded-xl bg-[rgb(var(--state-danger-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
              <b className="font-semibold">{t('school.policies.problems', { count: problems.length })}</b>
              <ul className="flex flex-col gap-1">
                {problems.slice(0, 6).map((p, i) => (
                  <li key={i} className="flex items-start justify-between gap-2">
                    <span>{problemText(p, t)}</span>
                    <button type="button" onClick={() => goTo(p.target)} className="whitespace-nowrap font-semibold underline-offset-2 hover:underline">{t('school.policies.goTo')}</button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="rounded-xl bg-[rgb(var(--crayon-teal-soft))] px-3.5 py-3 text-sm text-[rgb(var(--crayon-teal-ink))]">{t('school.policies.noProblems')}</p>
          )}
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-[rgb(var(--text-secondary))]">{t('school.policies.gradedBy')}</dt>
              <dd className="font-semibold text-[rgb(var(--text-primary))]">{draft.isDefault ? t('school.policies.allClassrooms', { count: classrooms }) : t('school.policies.noneUntilDefault')}</dd>
            </div>
          </dl>
          {policy && <p className="text-xs text-[rgb(var(--text-secondary))]">{t(rewritesLetters ? 'school.policies.savedGradesRewritten' : 'school.policies.savedGrades')}</p>}
          {policy && (
            <div className="flex flex-col gap-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.policies.changes')}</h4>
              {changes.length === 0 ? (
                <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.policies.noChanges')}</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm">
                  {changes.slice(0, 8).map((c) => (
                    <li key={`${c.from}-${c.to}`} className="flex justify-between gap-3 tabular-nums">
                      <span className="text-[rgb(var(--text-secondary))]">{c.from.toFixed(2)}–{c.to.toFixed(2)}</span>
                      <b className="font-semibold text-[rgb(var(--text-primary))]">{(c.before ?? t('school.policies.noLetterShort'))} → {(c.after ?? t('school.policies.noLetterShort'))}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2 border-t border-[rgb(var(--border-secondary))] pt-3">
            <Button onClick={save} disabled={saving}>{t('school.policies.save')}</Button>
            <Button variant="ghost" onClick={leave}>{t('school.policies.cancel')}</Button>
          </div>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.policies.saveHint')}</p>
        </aside>
      </div>

      <ConfirmationDialog
        open={rewriting}
        onClose={() => setRewriting(false)}
        onConfirm={() => {
          setRewriting(false)
          void persist()
        }}
        title={t('school.policies.rewriteTitle')}
        description={t('school.policies.rewriteBody')}
        confirmText={t('school.policies.rewriteGo')}
        cancelText={t('school.policies.keepEditing')}
      />
      <ConfirmationDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        onConfirm={() => {
          setLeaving(false)
          onDone()
        }}
        title={t('school.policies.leaveTitle')}
        description={t('school.policies.leaveBody')}
        confirmText={t('school.policies.leave')}
        cancelText={t('school.policies.keepEditing')}
        variant="destructive"
      />
    </div>
  )
}
