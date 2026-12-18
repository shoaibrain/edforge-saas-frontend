import { useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, Camera, FileText, Link2, ShieldCheck } from 'lucide-react'
import { DateInput, Input, Select, bsYearsBefore, cn, focusRing } from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'
import { useCurrency } from '@edforge/types/use-currency'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { documentAccept } from '../../../../lib/file-checks'
import { ageOn } from '../../../../lib/school/students'
import { RELATIONSHIPS, emisProblem, nextGrade, type Need, type StepKey } from '../../../../lib/school/admission'
import { StaffAvatar } from '../../../common/StaffAvatar'
import { Fld, FieldGrid, GRAY, PLAIN, Segmented, StepCard, type StepLook } from './AdmitParts'
import type { Admission, PaperKind, SectionChoice } from './useAdmission'
import { useAdmitWords, type AdmitWords } from './words'

const DOB_YEARS_BACK = 8

export function AdmitSteps({ a, phone }: { a: Admission; phone: boolean }) {
  const w = useAdmitWords()
  const steps: StepKey[] = a.papersOn ? ['family', 'child', 'class', 'services', 'papers'] : ['family', 'child', 'class', 'services']
  return (
    <div className="flex flex-col gap-3">
      {steps.map((step, i) => (
        <StepCard key={step} n={w.digits(i + 1)} title={w.t(`admit.${step}.title`)} look={a.stepState(step) as StepLook} answer={answerOf(step, a, w)} editLabel={w.t('admit.edit')} onEdit={a.phase === 'form' ? () => a.goTo(step) : undefined}>
          {a.current === step && <StepBody step={step} a={a} w={w} phone={phone} last={i === steps.length - 1} />}
        </StepCard>
      ))}
    </div>
  )
}

function StepBody({ step, a, w, phone, last }: { step: StepKey; a: Admission; w: AdmitWords; phone: boolean; last: boolean }) {
  const shown = a.shown(step)
  const needs = new Set<Need>(shown ? a.needs(step) : [])
  const problem = (need: Need, field?: string) => (needs.has(need) ? w.t(`admit.fix.${need}`) : field ? (a.fieldErrors[field] ?? null) : null)
  return (
    <>
      {step === 'family' && <FamilyStep a={a} w={w} problem={problem} />}
      {step === 'child' && <ChildStep a={a} w={w} problem={problem} />}
      {step === 'class' && <ClassStep a={a} w={w} problem={problem} phone={phone} />}
      {step === 'services' && <ServicesStep a={a} w={w} problem={problem} />}
      {step === 'papers' && <PapersStep a={a} w={w} />}
      <div>
        <button type="button" className={GRAY} onClick={() => a.next(step)}>
          {w.t(last ? 'admit.doneStep' : 'admit.continue')}
        </button>
      </div>
    </>
  )
}

type Problem = (need: Need, field?: string) => string | null

function FamilyStep({ a, w, problem }: { a: Admission; w: AdmitWords; problem: Problem }) {
  const { draft: d, match } = a
  const sib = match?.sibling
  return (
    <>
      <Fld id="adm-phone" label={w.t('admit.family.mobile')} hint={a.lookup === 'idle' ? w.t('admit.family.mobileHint') : undefined} error={problem('phone', 'guardians')} wide>
        <Input id="adm-phone" type="tel" inputMode="tel" autoComplete="off" placeholder={w.t('admit.family.mobilePlaceholder')} value={d.guardianPhone} invalid={!!problem('phone', 'guardians')} onChange={(e) => a.set({ guardianPhone: e.target.value })} />
      </Fld>
      {a.lookup === 'idle' && (
        <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">
          {w.t('admit.family.many')}{' '}
          <Link to="/students/import" className={cn('font-semibold text-tint-ink underline-offset-2 hover:underline', focusRing)}>
            {w.t('admit.family.import')}
          </Link>
        </p>
      )}
      {a.lookup === 'looking' && (
        <p role="status" className="m-0 text-phone-footnote text-text-secondary">
          {w.t('admit.family.looking')}
        </p>
      )}
      {a.lookup === 'failed' && (
        <p role="status" className="m-0 text-phone-footnote text-text-secondary">
          {w.t('admit.family.failed')}
        </p>
      )}
      {match && sib && (
        <div className="rounded-2xl border border-separator bg-background-primary p-4">
          <div className="flex items-start gap-3">
            <StaffAvatar staffId={null} name={`${match.guardian.firstName} ${match.guardian.lastName}`} size="md" decorative />
            <div className="min-w-0 flex-1">
              <b className="block text-phone-subhead font-semibold leading-5 text-text-primary">{w.t('admit.family.matchTitle', { name: `${match.guardian.firstName} ${match.guardian.lastName}` })}</b>
              <span className="block text-phone-footnote leading-4.5 text-text-secondary">
                {w.t('admit.family.matchSub', { rel: w.rel(match.guardian.relationship), child: `${sib.firstName} ${sib.lastName}`, grade: sib.gradeLevel ? w.grade(sib.gradeLevel) : w.t('admit.family.noGrade') })}
              </span>
            </div>
          </div>
          <p className="mb-2 mt-3 text-phone-subhead leading-5 text-text-primary">{w.t('admit.family.question', { name: sib.firstName })}</p>
          <div role="group" aria-label={w.t('admit.family.question', { name: sib.firstName })} className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={d.familyAnswer === 'link'} className={cn(GRAY, d.familyAnswer === 'link' && 'ring-2 ring-tint')} onClick={() => a.answerFamily('link')}>
              <Link2 className="h-4 w-4" aria-hidden="true" />
              {w.t('admit.family.link', { name: sib.firstName })}
            </button>
            <button type="button" aria-pressed={d.familyAnswer === 'different'} className={cn(PLAIN, 'min-h-10', d.familyAnswer === 'different' && 'ring-2 ring-tint')} onClick={() => a.answerFamily('different')}>
              {w.t('admit.family.different')}
            </button>
          </div>
          {problem('familyAnswer') && (
            <p role="alert" className="m-0 mt-2 text-phone-footnote text-state-danger-fg">
              {problem('familyAnswer')}
            </p>
          )}
          <p className="m-0 mt-2 text-phone-footnote leading-4.5 text-text-tertiary">{w.t('admit.family.linkNote')}</p>
        </div>
      )}
      {a.lookup !== 'idle' && a.lookup !== 'looking' && !match && a.lookup !== 'failed' && <p className="m-0 text-phone-footnote text-text-secondary">{w.t('admit.family.noMatch')}</p>}
      {a.lookup !== 'idle' && a.lookup !== 'looking' && (!match || d.familyAnswer === 'different') && (
        <FieldGrid>
          <Fld id="adm-gname" label={w.t('admit.family.guardianName')} error={problem('guardianName', 'guardianName')}>
            <Input id="adm-gname" autoComplete="off" value={d.guardianName} invalid={!!problem('guardianName', 'guardianName')} onChange={(e) => a.set({ guardianName: e.target.value })} />
          </Fld>
          <Fld id="adm-grel" label={w.t('admit.family.relationship')} error={problem('guardianRelationship')}>
            <Select
              controlId="adm-grel"
              aria-label={w.t('admit.family.relationship')}
              value={d.guardianRelationship || null}
              placeholder={w.t('admit.choose')}
              invalid={!!problem('guardianRelationship')}
              options={RELATIONSHIPS.map((r) => ({ value: r, label: w.t(`admit.rel.${r}`) }))}
              onChange={(v) => a.set({ guardianRelationship: (v ?? '') as typeof d.guardianRelationship })}
            />
          </Fld>
        </FieldGrid>
      )}
      {a.lookup !== 'idle' && a.lookup !== 'looking' && (
        <FieldGrid>
          <Fld id="adm-father" label={w.t('admit.family.father')} hint={a.linked && sib && d.fatherName ? w.t('admit.family.fromRecord', { name: sib.firstName }) : undefined} error={a.fieldErrors.fatherName}>
            <Input id="adm-father" autoComplete="off" value={d.fatherName} onChange={(e) => a.set({ fatherName: e.target.value })} />
          </Fld>
          <Fld id="adm-mother" label={w.t('admit.family.mother')} hint={a.linked && sib && d.motherName ? w.t('admit.family.fromRecord', { name: sib.firstName }) : undefined} error={a.fieldErrors.motherName}>
            <Input id="adm-mother" autoComplete="off" value={d.motherName} onChange={(e) => a.set({ motherName: e.target.value })} />
          </Fld>
        </FieldGrid>
      )}
    </>
  )
}

function ChildStep({ a, w, problem }: { a: Admission; w: AdmitWords; problem: Problem }) {
  const { draft: d } = a
  const { calendar } = useSchoolDate()
  const age = ageOn(d.dateOfBirth, a.today)
  const emisBad = d.emis && emisProblem(d.emis) ? w.t('admit.fix.emis') : null
  return (
    <>
      {a.papersOn && <PaperPick kind="photo" a={a} w={w} />}
      <FieldGrid>
        <Fld id="adm-first" label={w.t('admit.child.first')} error={problem('firstName', 'firstName')}>
          <Input id="adm-first" autoComplete="off" value={d.firstName} invalid={!!problem('firstName', 'firstName')} onChange={(e) => a.set({ firstName: e.target.value, duplicateReason: null })} />
        </Fld>
        <Fld id="adm-last" label={w.t('admit.child.last')} error={problem('lastName', 'lastName')}>
          <Input id="adm-last" autoComplete="off" value={d.lastName} invalid={!!problem('lastName', 'lastName')} onChange={(e) => a.set({ lastName: e.target.value, duplicateReason: null })} />
        </Fld>
        <Fld id="adm-dob" label={w.t('admit.child.dob')} hint={age !== null ? w.t('admit.child.age', { count: age, n: w.digits(age) }) : undefined} error={problem('dateOfBirth', 'dateOfBirth')}>
          <DateInput id="adm-dob" value={d.dateOfBirth} onChange={(v) => a.set({ dateOfBirth: v, duplicateReason: null })} calendarSystem={calendar} max={a.today} today={a.today} defaultYear={bsYearsBefore(a.today, DOB_YEARS_BACK)} />
        </Fld>
        <Segmented
          id="adm-gender"
          label={w.t('admit.child.gender')}
          value={d.gender}
          error={problem('gender', 'gender')}
          options={[
            { value: 'male', label: w.t('admit.child.boy') },
            { value: 'female', label: w.t('admit.child.girl') },
            { value: 'other', label: w.t('admit.child.other') },
          ]}
          onChange={(v) => a.set({ gender: v })}
        />
        <Fld id="adm-emis" label={w.t('admit.child.emis')} hint={w.t('admit.child.emisHint')} error={problem('emis', 'emis') ?? emisBad}>
          <Input id="adm-emis" inputMode="numeric" autoComplete="off" placeholder="0000 0000 0000 0000" value={d.emis} invalid={!!(problem('emis', 'emis') ?? emisBad)} onChange={(e) => a.set({ emis: e.target.value })} />
        </Fld>
        <Segmented
          id="adm-joining"
          label={w.t('admit.child.joining')}
          value={d.joining}
          error={problem('joining', 'joining')}
          options={[
            { value: 'new', label: w.t('admit.child.new') },
            { value: 'transfer_in', label: w.t('admit.child.transfer') },
          ]}
          onChange={(v) => a.set({ joining: v })}
        />
        {d.joining === 'transfer_in' && (
          <>
            <Fld id="adm-prev" label={w.t('admit.child.previous')} error={a.fieldErrors.previousSchool}>
              <Input id="adm-prev" autoComplete="off" value={d.previousSchool} onChange={(e) => a.set({ previousSchool: e.target.value })} />
            </Fld>
            <Fld id="adm-lastgrade" label={w.t('admit.child.lastGrade')} error={a.fieldErrors.lastGradePassed}>
              <Select controlId="adm-lastgrade" aria-label={w.t('admit.child.lastGrade')} value={d.lastGradePassed || null} placeholder={w.t('admit.choose')} clearable options={a.grades.map((g) => ({ value: g, label: w.grade(g) }))} onChange={(v) => a.set({ lastGradePassed: v ?? '' })} />
            </Fld>
          </>
        )}
      </FieldGrid>
      {a.duplicates.length > 0 && (
        <div role="group" aria-labelledby="adm-dup-h" className="rounded-2xl border border-separator bg-background-primary p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 flex-none text-state-warning-fg" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <b id="adm-dup-h" className="block text-phone-subhead font-semibold leading-5 text-text-primary">
                {w.t('admit.child.dupTitle')}
              </b>
              <ul className="m-0 mt-1 list-none p-0">
                {a.duplicates.map((m) => (
                  <li key={m.studentId} className="text-phone-footnote leading-4.5 text-text-secondary">
                    <Link to="/students/$studentId" params={{ studentId: m.studentId }} className={cn('font-semibold text-tint-ink hover:underline', focusRing)}>
                      {m.firstName} {m.lastName}
                    </Link>
                    {m.dateOfBirth ? ` · ${w.t('admit.child.born', { date: w.date(m.dateOfBirth) })}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-3">
            <Segmented
              id="adm-dup"
              label={w.t('admit.child.dupWhy')}
              value={d.duplicateReason ?? ''}
              error={problem('duplicate')}
              options={[
                { value: 'twin', label: w.t('admit.child.twin') },
                { value: 'same_name', label: w.t('admit.child.sameName') },
              ]}
              onChange={(v) => a.set({ duplicateReason: v })}
            />
          </div>
        </div>
      )}
    </>
  )
}

function ClassStep({ a, w, problem, phone }: { a: Admission; w: AdmitWords; problem: Problem; phone: boolean }) {
  const { draft: d } = a
  const suggested = d.joining === 'transfer_in' && d.lastGradePassed && nextGrade(d.lastGradePassed, a.grades) === d.gradeLevel
  const smallest = a.sections && a.sections.filter((s) => !s.full).length > 1 ? [...a.sections].filter((s) => !s.full).sort((x, y) => x.enrolled - y.enrolled)[0] : null
  const allFull = !!a.sections && a.sections.length > 0 && a.sections.every((s) => s.full)
  return (
    <>
      <FieldGrid>
        <Fld id="adm-grade" label={w.t('admit.class.grade')} hint={suggested ? w.t('admit.class.after', { grade: w.grade(d.lastGradePassed) }) : undefined} error={problem('grade', 'gradeLevel')}>
          <Select controlId="adm-grade" aria-label={w.t('admit.class.grade')} value={d.gradeLevel || null} placeholder={w.t('admit.choose')} invalid={!!problem('grade', 'gradeLevel')} options={a.grades.map((g) => ({ value: g, label: w.grade(g) }))} onChange={(v) => a.set({ gradeLevel: v ?? '', sectionId: null })} />
        </Fld>
      </FieldGrid>
      {d.gradeLevel && a.sectionsFailed && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-state-warning-bg px-3.5 py-3 text-phone-subhead leading-5 text-state-warning-fg">
          <AlertTriangle className="h-4 w-4 flex-none" aria-hidden="true" />
          <span className="min-w-0 flex-1">{w.t('admit.class.seatsFailed', { grade: w.grade(d.gradeLevel) })}</span>
          <button type="button" className={cn(PLAIN, 'text-text-primary')} onClick={a.retrySections}>
            {w.t('admit.tryAgain')}
          </button>
        </div>
      )}
      {d.gradeLevel && !a.sectionsFailed && a.sections === null && (
        <p role="status" className="m-0 text-phone-footnote text-text-secondary">
          {w.t('admit.class.loading')}
        </p>
      )}
      {d.gradeLevel && a.sections && a.sections.length === 0 && <p className="m-0 text-phone-subhead text-text-secondary">{w.t('admit.class.none', { grade: w.grade(d.gradeLevel) })}</p>}
      {allFull && <p className="m-0 text-phone-subhead text-text-secondary">{w.t('admit.class.allFull', { grade: w.grade(d.gradeLevel) })}</p>}
      {a.sections && a.sections.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span id="adm-sec-l" className="text-phone-footnote font-semibold leading-4.5 text-text-secondary">
            {w.t('admit.class.section')}
          </span>
          <div role="group" aria-labelledby="adm-sec-l" className={cn('grid gap-3', phone ? 'grid-cols-1' : 'grid-cols-2')}>
            {a.sections.map((s) => (
              <SectionCard key={s.sectionId} s={s} on={d.sectionId === s.sectionId} smaller={smallest?.sectionId === s.sectionId} single={a.sections!.length === 1} grade={d.gradeLevel} w={w} onPick={() => a.set({ sectionId: s.sectionId })} />
            ))}
          </div>
          {problem('section', 'sectionId') && (
            <p role="alert" className="m-0 text-phone-footnote text-state-danger-fg">
              {problem('section', 'sectionId')}
            </p>
          )}
        </div>
      )}
    </>
  )
}

function SectionCard({ s, on, smaller, single, grade, w, onPick }: { s: SectionChoice; on: boolean; smaller: boolean; single: boolean; grade: string; w: AdmitWords; onPick: () => void }) {
  const seats = w.t('admit.class.seats', { n: w.digits(s.enrolled), cap: w.digits(s.capacity) })
  const line = [s.capacity > 0 ? seats : null, s.room, s.full ? w.t('admit.class.full') : smaller ? w.t('admit.class.smaller') : null].filter(Boolean).join(' · ')
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={s.full}
      onClick={onPick}
      className={cn(
        'flex min-h-16 items-center gap-3.5 rounded-2xl border border-separator bg-background-secondary px-4 py-3.5 text-left disabled:cursor-not-allowed disabled:opacity-60',
        on && 'border-tint ring-2 ring-tint',
        focusRing,
      )}
    >
      <span aria-hidden="true" className="flex-none text-lg font-bold text-text-primary">
        {w.classCode(grade, s.letter, single)}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          {s.teacherName && <StaffAvatar staffId={s.teacherId} name={s.teacherName} size="xs" decorative />}
          <b className="truncate text-phone-subhead font-semibold text-text-primary">{s.teacherName ?? w.t('admit.class.noTeacher')}</b>
        </span>
        <span className="text-phone-footnote leading-4.5 text-text-secondary">{line}</span>
        <span className="sr-only">{w.className(grade, s.letter, single)}</span>
      </span>
    </button>
  )
}

function ServicesStep({ a, w, problem }: { a: Admission; w: AdmitWords; problem: Problem }) {
  const { formatWhole } = useCurrency({ ...SYSTEM_DEFAULTS, ...getSchoolContext().resolvedSettings })
  const fees = a.admissionFees
  return (
    <>
      <Segmented
        id="adm-res"
        label={w.t('admit.services.stays')}
        value={a.draft.residency}
        error={problem('residency', 'residency')}
        options={[
          { value: 'day_scholar', label: w.t('admit.services.day') },
          { value: 'boarder', label: w.t('admit.services.boarder') },
        ]}
        onChange={(v) => a.set({ residency: v })}
      />
      {fees && (
        <div className="flex flex-col gap-1.5">
          <span className="text-phone-footnote font-semibold leading-4.5 text-text-secondary">{w.t('admit.services.fees')}</span>
          {fees.lines.length === 0 ? (
            <p className="m-0 text-phone-subhead text-text-secondary">{w.t('admit.services.noFees', { grade: w.grade(a.draft.gradeLevel) })}</p>
          ) : (
            <dl className="m-0 overflow-hidden rounded-xl border border-separator">
              {fees.lines.map((l) => (
                <div key={l.id} className="flex items-baseline justify-between gap-3 border-b border-separator px-4 py-2.5 text-phone-subhead">
                  <dt className="text-text-primary">{l.name}</dt>
                  <dd className="m-0 tabular-nums text-text-primary">{formatWhole(l.amount)}</dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-phone-subhead font-semibold">
                <dt className="text-text-primary">{w.t('admit.services.total')}</dt>
                <dd className="m-0 tabular-nums text-text-primary">{formatWhole(fees.total)}</dd>
              </div>
            </dl>
          )}
          <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{w.t('admit.services.feesNote')}</p>
        </div>
      )}
    </>
  )
}

function PapersStep({ a, w }: { a: Admission; w: AdmitWords }) {
  return (
    <div className="flex flex-col gap-3">
      <PaperPick kind="birth_certificate" a={a} w={w} />
      {a.draft.joining === 'transfer_in' && <PaperPick kind="transfer_certificate" a={a} w={w} />}
      <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{w.t('admit.papers.note')}</p>
    </div>
  )
}

const PAPER_ICON = { photo: Camera, birth_certificate: FileText, transfer_certificate: ShieldCheck } as const

function PaperPick({ kind, a, w }: { kind: PaperKind; a: Admission; w: AdmitWords }) {
  const input = useRef<HTMLInputElement>(null)
  const file = a.papers[kind]
  const problem = file ? a.paperProblem(kind, file) : null
  const Icon = PAPER_ICON[kind]
  return (
    <div className="flex items-center gap-3 rounded-xl border border-separator px-3.5 py-3">
      <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-lg bg-background-tertiary text-text-secondary">
        <Icon className="h-4 w-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-phone-subhead font-semibold leading-5 text-text-primary">{w.t(`admit.papers.${kind}`)}</b>
        <span className={cn('truncate text-phone-footnote leading-4.5', problem ? 'text-state-danger-fg' : 'text-text-secondary')}>{problem ?? file?.name ?? w.t(`admit.papers.${kind}Sub`)}</span>
      </span>
      <input
        ref={input}
        type="file"
        hidden
        accept={documentAccept(kind).join(',')}
        aria-label={w.t(`admit.papers.${kind}`)}
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null
          e.target.value = ''
          if (f) a.choosePaper(kind, f)
        }}
      />
      <button type="button" className={PLAIN} onClick={() => input.current?.click()}>
        {w.t(file ? 'admit.papers.change' : 'admit.papers.add')}
      </button>
    </div>
  )
}

function answerOf(step: StepKey, a: Admission, w: AdmitWords): string | null {
  const d = a.draft
  switch (step) {
    case 'family': {
      const phone = w.phone(d.guardianPhone)
      if (a.linked && a.match) {
        const g = a.match.guardian
        return [`${g.firstName} ${g.lastName}, ${w.relLower(g.relationship)}`, phone, w.t('admit.family.siblingOf', { name: `${a.match.sibling.firstName} ${a.match.sibling.lastName}` })].join(' · ')
      }
      return [d.guardianName.trim() ? `${d.guardianName.trim()}${d.guardianRelationship ? `, ${w.relLower(d.guardianRelationship)}` : ''}` : null, phone].filter(Boolean).join(' · ') || null
    }
    case 'child': {
      const age = ageOn(d.dateOfBirth, a.today)
      const from = d.joining === 'transfer_in' && d.previousSchool.trim() ? w.t(d.lastGradePassed ? 'admit.child.fromPassed' : 'admit.child.from', { school: d.previousSchool.trim(), grade: d.lastGradePassed ? w.grade(d.lastGradePassed) : '' }) : null
      return [`${d.firstName} ${d.lastName}`.trim(), d.gender ? w.t(`admit.child.word.${d.gender}`) : null, age !== null ? w.t('admit.child.years', { count: age, n: w.digits(age) }) : null, from].filter(Boolean).join(' · ') || null
    }
    case 'class': {
      if (!d.gradeLevel) return null
      const s = a.section
      if (!s) return w.grade(d.gradeLevel)
      const single = (a.sections?.length ?? 0) === 1
      return [w.className(d.gradeLevel, s.letter, single), s.teacherName ? w.t('admit.class.teacher', { name: s.teacherName }) : null, s.capacity > 0 ? w.t('admit.class.after2', { n: w.digits(s.enrolled + 1), cap: w.digits(s.capacity) }) : null].filter(Boolean).join(' · ')
    }
    case 'services':
      return d.residency ? w.t(`admit.services.${d.residency === 'boarder' ? 'boarder' : 'day'}`) : null
    case 'papers': {
      const names = (['birth_certificate', 'transfer_certificate'] as const).filter((k) => a.papers[k]).map((k) => w.t(`admit.papers.${k}`))
      return names.length ? w.t('admit.papers.chosen', { list: names.join(', ') }) : w.t('admit.papers.none')
    }
  }
}
