/**
 * A family answers one of the school's forms for one child (/messages?view=form),
 * on one page, and sees afterwards exactly what was sent.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Lock, PenLine } from 'lucide-react'
import { Button, EmptyState, ErrorState, NoAccess, Skeleton, cn, useIsPhone } from '@edforge/ui'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useForm, useFormResponse, useForms, useSendForm } from '@edforge/api-client/hooks'
import type { GuardianFormResponseDto, GuardianFormStudentResponseDto } from '@aibrains/shared-types'
import { formatSchoolDate, formatSchoolTime, schoolDayOf, schoolToday } from '@edforge/date-utils'
import { useParentChildren, type ChildProfile } from '../../../hooks/useParentChildren'
import type { When } from './when'

type Question = GuardianFormResponseDto['questions'][number]
type Answers = Record<string, boolean | string>

export interface AnswerFormProps {
  schoolId: string
  formId: string | undefined
  childId: string | undefined
  when: When
  onOpen: (formId: string, childId: string) => void
}

const column = 'mx-auto flex w-full max-w-xl flex-col gap-3'
const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 shadow-raised dark:shadow-none dark:border-[.5px] dark:border-[rgb(var(--separator))]'
const quiet = 'text-[rgb(var(--text-secondary))]'
const choice = 'flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[rgb(var(--separator))] bg-transparent px-4 text-base text-[rgb(var(--text-primary))]'
const chosen = 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold'

export function AnswerForm({ schoolId, formId, childId, when, onOpen }: AnswerFormProps) {
  const { t } = useTranslation('messages')
  useFramePage({ wide: false })
  useDockPlace({ shape: 'task', kind: 'GuardianForm', places: false, back: { label: t('today'), href: '/home' } })
  const family = useParentChildren()
  // With no form named, the next one still open for a child without an answer.
  const all = useForms(schoolId, { role: 'Parent', canRead: !formId && family.isParent })
  const today = schoolToday(when.timeZone)
  const waiting = (all.data?.items ?? []).find((f) => f.status === 'published' && f.dueDate >= today && f.children?.some((c) => !c.submittedAt))
  const id = formId ?? waiting?.formId
  const read = useForm(schoolId, id, { role: 'Parent', canRead: family.isParent })

  if (!family.isLoading && !family.isParent) return <NoAccess page={t('form.title')} />

  const shell = (title: string, body: React.ReactNode) => (
    <div className={column}>
      <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{title}</h1>
      {body}
    </div>
  )
  const state = id ? read.state : all.state
  if (state === 'off') return shell(t('form.title'), <p className={cn('m-0', quiet)}>{t('form.off')}</p>)
  if (state === 'refused') return <NoAccess page={t('form.title')} />
  if (state === 'failed' || state === 'missing') return shell(t('form.title'), <ErrorState size="card" title={t('failed')} onRetry={id ? read.refetch : all.refetch} />)
  if (!id && all.state === 'ready') return shell(t('form.title'), <EmptyState size="card" title={t('form.empty.title')} description={t('form.empty.body')} />)
  const form = read.data
  if (!form || family.isLoading) {
    return (
      <div className={column} aria-busy="true">
        <Skeleton className="h-9 w-3/5" />
        <Skeleton className="h-18" />
        <Skeleton className="h-30" />
      </div>
    )
  }

  const asked = form.children ?? []
  const kids = asked.flatMap((c) => family.children.filter((k) => k.studentId === c.studentId))
  const kid = kids.find((k) => k.studentId === childId) ?? kids.find((k) => !asked.find((c) => c.studentId === k.studentId)?.submittedAt) ?? kids[0]
  if (!kid) return shell(form.title, <ErrorState size="card" title={t('failed')} onRetry={family.refetch} />)

  return shell(
    form.title,
    <>
      {kids.length > 1 && (
        <div role="radiogroup" aria-label={t('aboutWhich')} className="flex flex-wrap gap-2">
          {kids.map((k) => (
            <button key={k.studentId} type="button" role="radio" aria-checked={k.studentId === kid.studentId} data-clarity-mask="true" onClick={() => onOpen(form.formId, k.studentId)} className={cn(choice, k.studentId === kid.studentId && chosen)}>
              {t(asked.find((c) => c.studentId === k.studentId)?.submittedAt ? 'form.kidSent' : 'form.kidNot', { name: k.firstName })}
            </button>
          ))}
        </div>
      )}
      <ForChild key={`${form.formId}:${kid.studentId}`} schoolId={schoolId} form={form} kid={kid} when={when} />
    </>,
  )
}

function ForChild({ schoolId, form, kid, when }: { schoolId: string; form: GuardianFormResponseDto; kid: ChildProfile; when: When }) {
  const { t } = useTranslation('messages')
  const sent = useFormResponse(schoolId, form.formId, kid.studentId, { role: 'Parent' })
  if (sent.state === 'loading') return <Skeleton className="h-30" />
  if (sent.state === 'failed' || sent.state === 'refused') return <ErrorState size="card" title={t('failed')} onRetry={sent.refetch} />
  return <Sheet schoolId={schoolId} form={form} kid={kid} earlier={sent.state === 'ready' ? sent.data : undefined} when={when} onRead={sent.refetch} />
}

function Sheet({ schoolId, form, kid, earlier, when, onRead }: { schoolId: string; form: GuardianFormResponseDto; kid: ChildProfile; earlier: GuardianFormStudentResponseDto | undefined; when: When; onRead: () => void }) {
  const { t } = useTranslation('messages')
  const phone = useIsPhone()
  const send = useSendForm(schoolId, form.formId, kid.studentId, 'Parent')
  const open = form.status === 'published' && form.dueDate >= schoolToday(when.timeZone)
  const [editing, setEditing] = useState(false)
  const [answers, setAnswers] = useState<Answers>(earlier?.answers ?? {})
  const [name, setName] = useState('')
  const [tried, setTried] = useState(false)

  const style = { language: when.language, timeZone: when.timeZone }
  const due = formatSchoolDate(form.dueDate, 'weekday', style)
  const moment = (iso: string) => `${formatSchoolDate(schoolDayOf(iso, when.timeZone) ?? iso.slice(0, 10), 'monthDay', style)}, ${formatSchoolTime(iso, style)}`
  const full = `${kid.firstName} ${kid.lastName}`
  const who = kid.gradeLevel && /^\d+$/.test(kid.gradeLevel) ? t('form.childGrade', { name: full, grade: kid.gradeLevel }) : full

  const heading = (
    <div data-clarity-mask="true">
      <p className="m-0 font-semibold">{t('form.for', { name: who })}</p>
      <p className={cn('m-0 text-sm', quiet)}>{open ? t('form.by', { day: due }) : t('form.closed')}</p>
    </div>
  )

  const reading = !open || (!!earlier && !editing)
  if (reading) {
    return (
      <>
        {heading}
        <div role="status" className={cn(card, 'flex items-start gap-3')}>
          {open ? <Check aria-hidden="true" className="size-5 flex-none" /> : <Lock aria-hidden="true" className="size-5 flex-none" />}
          <div>
            <b className="font-semibold">{earlier ? t('form.sent', { name: kid.firstName, at: moment(earlier.submittedAt) }) : t('form.closedUnsent', { name: kid.firstName })}</b>
            {earlier && <p className={cn('m-0 text-sm', quiet)}>{open ? t('form.changeUntil', { day: due }) : t('form.cannotChange')}</p>}
          </div>
        </div>
        {earlier && (
          <dl className={cn(card, 'm-0 flex flex-col gap-3')} data-clarity-mask="true">
            {form.questions.map((q) => (
              <div key={q.id}>
                <dt className={cn('text-sm', quiet)}>{q.label}</dt>
                <dd className="m-0">{said(q, earlier.answers[q.id], t)}</dd>
              </div>
            ))}
          </dl>
        )}
        {earlier?.signature && (
          <div data-clarity-mask="true">
            <p className="ef-display m-0 border-b border-[rgb(var(--separator))] pb-1 text-2xl">{earlier.signature.name}</p>
            <p className={cn('m-0 mt-1 flex items-center gap-1.5 text-sm', quiet)}>
              <PenLine aria-hidden="true" className="size-4" />
              {t('form.signed', { name: full, at: moment(earlier.signature.signedAt) })}
            </p>
          </div>
        )}
        {earlier && open && (
          <Button
            variant="plain"
            className="self-start"
            onClick={() => {
              setAnswers(earlier.answers)
              setEditing(true)
            }}
          >
            <PenLine aria-hidden="true" />
            {t('form.change')}
          </Button>
        )}
      </>
    )
  }

  const missing = (q: Question) => q.required && (answers[q.id] === undefined || answers[q.id] === '')
  const unsigned = form.requiresSignature && name.trim().length < 2
  const set = (id: string, value: boolean | string) => setAnswers((a) => ({ ...a, [id]: value }))
  const submit = () => {
    setTried(true)
    if (unsigned || form.questions.some(missing)) return
    const given = Object.fromEntries(Object.entries(answers).filter(([, v]) => v !== ''))
    send.mutate(
      { answers: given, ...(form.requiresSignature ? { signatureName: name.trim() } : {}), ...(earlier ? { version: earlier.version } : {}) },
      {
        onSuccess: () => {
          setEditing(false)
          onRead()
        },
      },
    )
  }
  const label = send.isError ? t('tryAgain') : earlier ? t('form.save', { name: kid.firstName }) : t(form.requiresSignature ? 'form.signSend' : 'form.send', { name: kid.firstName })

  return (
    <>
      {heading}
      {form.body && <p className="m-0 whitespace-pre-line text-base leading-6">{form.body}</p>}
      {form.questions.map((q) => (
        <fieldset key={q.id} className={cn(card, 'm-0 flex min-w-0 flex-col gap-2 border-0')}>
          <legend className="float-left mb-2 w-full p-0 font-semibold">
            {q.label}
            {!q.required && <span className={cn('ml-1.5 font-normal', quiet)}>{t('form.optional')}</span>}
          </legend>
          {q.type === 'text' ? (
            <textarea aria-label={q.label} data-clarity-mask="true" rows={3} maxLength={2000} placeholder={t('form.writeHere')} value={String(answers[q.id] ?? '')} onChange={(e) => set(q.id, e.target.value)} className="w-full rounded-[var(--radius-md)] border border-[rgb(var(--separator))] bg-transparent p-3 text-base text-[rgb(var(--text-primary))]" />
          ) : (
            <div role="radiogroup" aria-label={q.label} className={q.type === 'yes_no' ? 'grid grid-cols-2 gap-2' : 'flex flex-col gap-2'}>
              {(q.type === 'yes_no' ? [true, false] : (q.options ?? [])).map((v) => (
                <button key={String(v)} type="button" role="radio" aria-checked={answers[q.id] === v} onClick={() => set(q.id, v)} className={cn(choice, q.type === 'choice' && 'justify-start', answers[q.id] === v && chosen)}>
                  {answers[q.id] === v && <Check aria-hidden="true" className="size-4" />}
                  {typeof v === 'boolean' ? t(v ? 'form.yes' : 'form.no') : v}
                </button>
              ))}
            </div>
          )}
          {tried && missing(q) && <p className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('form.needed')}</p>}
        </fieldset>
      ))}
      {form.requiresSignature && (
        <div className={card}>
          <label className="block">
            <span className="font-semibold">{t('form.sign')}</span>
            <input value={name} maxLength={150} autoComplete="name" placeholder={t('form.yourName')} data-clarity-mask="true" onChange={(e) => setName(e.target.value)} className="ef-display mt-2 w-full border-0 border-b border-[rgb(var(--separator))] bg-transparent px-0 py-2 text-2xl text-[rgb(var(--text-primary))]" />
          </label>
          <p className={cn('m-0 mt-1 text-sm', quiet)}>{t('form.signing', { name: who })}</p>
          {tried && unsigned && <p className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('form.signNeeded')}</p>}
        </div>
      )}
      <div className={cn('flex flex-col gap-2', phone && 'sticky bottom-0 bg-[rgb(var(--background-primary))] py-3')}>
        {send.isPaused && <p role="status" className={cn('m-0 text-sm', quiet)}>{t('notice.waiting')}</p>}
        {send.isError && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('form.notSent')}</p>}
        <Button variant="filled" size="lg" isLoading={send.isPending && !send.isPaused} disabled={send.isPaused} onClick={submit}>
          {label}
        </Button>
      </div>
    </>
  )
}

function said(q: Question, answer: boolean | string | undefined, t: (key: string) => string) {
  if (answer === undefined || answer === '') return t('form.blank')
  if (typeof answer === 'boolean') return t(answer ? 'form.yes' : 'form.no')
  return answer
}
