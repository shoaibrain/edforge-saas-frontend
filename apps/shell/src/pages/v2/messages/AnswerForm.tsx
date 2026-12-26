/**
 * A family answers one of the school's forms for one child (/messages?view=form),
 * on one page, and sees afterwards exactly what was sent.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronLeft, Lock, PenLine } from 'lucide-react'
import { Button, EmptyState, ErrorState, NoAccess, SaveBar, SaveBarRoom, Skeleton, cn, useIsPhone, PageSchoolLine } from '@edforge/ui'
import { PlainInput, PlainTextarea } from '@edforge/ui/forms'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useNavigate } from '@tanstack/react-router'
import { useForm, useFormResponse, useForms, useSendForm } from '@edforge/api-client/hooks'
import type { GuardianFormResponseDto, GuardianFormStudentResponseDto } from '@aibrains/shared-types'
import { formatSchoolDate, formatSchoolTime, schoolDayOf, schoolToday } from '@edforge/date-utils'
import { useParentChildren, type ChildProfile } from '../../../hooks/useParentChildren'
import { PortalAccessError } from '../../portal-shared/PortalAccessError'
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

const column = 'flex w-full max-w-xl flex-col gap-3'
const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 shadow-raised dark:shadow-none dark:border-[.5px] dark:border-[rgb(var(--separator))]'
const quiet = 'text-[rgb(var(--text-secondary))]'
const choice = 'flex min-h-13 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border-[1.5px] border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3.5 text-base leading-[1.4] text-[rgb(var(--text-primary))]'
const chosen = 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]'
const answer = 'justify-center text-[1.0625rem] font-semibold'
const question = 'text-[1.0625rem] leading-6 font-semibold'
const signature = 'font-[family-name:"Snell_Roundhand","Segoe_Script","Brush_Script_MT",cursive] text-3xl leading-10'
const answered = 'border-[rgb(var(--tint))] bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]'

export function AnswerForm({ schoolId, formId, childId, when, onOpen }: AnswerFormProps) {
  const { t } = useTranslation('messages')
  useFramePage({ wide: false })
  useDockPlace({ shape: 'task', kind: 'GuardianForm', places: false, back: { label: t('today'), href: '/home' } })
  const phone = useIsPhone()
  const family = useParentChildren()
  // With no form named, the next one still open for a child without an answer.
  const all = useForms(schoolId, { role: 'Parent', canRead: !formId && family.isParent })
  const today = schoolToday(when.timeZone)
  const waiting = (all.data?.items ?? []).find((f) => f.status === 'published' && f.dueDate >= today && f.children?.some((c) => !c.submittedAt))
  const id = formId ?? waiting?.formId
  const read = useForm(schoolId, id, { role: 'Parent', canRead: family.isParent })

  if (!family.isLoading && !family.isParent) return <NoAccess page={t('form.title')} />
  if (!family.isLoading && family.error) return <PortalAccessError error={family.error} portal="parent" onRetry={family.refetch} />
  if (!family.isLoading && !family.children.length) return <ErrorState size="page" title={t('noChildren')} />

  // Every line here can carry a child's name, so the page is masked for session replay whole.
  const shell = (title: string, body: React.ReactNode) => (
    <div className={column} data-clarity-mask="true">
      <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{title}</h1>
      {phone && <PageSchoolLine />}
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
            <button key={k.studentId} type="button" role="radio" aria-checked={k.studentId === kid.studentId} data-clarity-mask="true" onClick={() => onOpen(form.formId, k.studentId)} className={cn(choice, 'min-h-11 gap-2 rounded-full ps-1.5 text-sm font-semibold', k.studentId === kid.studentId && chosen)}>
              <Initials kid={k} />
              {t(asked.find((c) => c.studentId === k.studentId)?.submittedAt ? 'form.kidSent' : 'form.kidNot', { name: k.firstName })}
              {!!asked.find((c) => c.studentId === k.studentId)?.submittedAt && <Check aria-hidden="true" className="size-4 text-[rgb(var(--state-success-fg))]" />}
            </button>
          ))}
        </div>
      )}
      <ForChild key={`${form.formId}:${kid.studentId}`} schoolId={schoolId} form={form} kid={kid} when={when} />
    </>,
  )
}

function Initials({ kid }: { kid: ChildProfile }) {
  return (
    <span aria-hidden="true" className={cn('grid size-8 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-xs font-semibold', quiet)}>
      {kid.firstName.slice(0, 1)}
      {kid.lastName.slice(0, 1)}
    </span>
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
  const navigate = useNavigate()
  const open = form.status === 'published' && form.dueDate >= schoolToday(when.timeZone)
  const [editing, setEditing] = useState(false)
  const [answers, setAnswers] = useState<Answers>(earlier?.answers ?? {})
  const [name, setName] = useState('')
  const [tried, setTried] = useState(false)

  const style = { language: when.language, timeZone: when.timeZone }
  const weekday = new Intl.DateTimeFormat(when.language === 'ne' ? 'ne-NP' : 'en-US', { weekday: 'long', timeZone: 'UTC' })
  const day = (date: string) => `${weekday.format(new Date(`${date}T00:00:00Z`))}, ${formatSchoolDate(date, 'monthDay', style)}`
  const due = day(form.dueDate)
  const dayOf = (iso: string) => schoolDayOf(iso, when.timeZone) ?? iso.slice(0, 10)
  const moment = (iso: string) => `${day(dayOf(iso))}, ${formatSchoolTime(iso, style)}`
  const sentLine = (iso: string) => {
    const at = formatSchoolTime(iso, style)
    const days = Math.round((Date.parse(schoolToday(when.timeZone)) - Date.parse(dayOf(iso))) / 86_400_000)
    if (days === 0) return t('form.sentToday', { name: kid.firstName, at })
    if (days === 1) return t('form.sentYesterday', { name: kid.firstName, at })
    return t('form.sent', { name: kid.firstName, at: moment(iso) })
  }
  const full = `${kid.firstName} ${kid.lastName}`
  const who = kid.gradeLevel && /^\d+$/.test(kid.gradeLevel) ? t('form.childGrade', { name: full, grade: kid.gradeLevel }) : full

  const heading = (
    <div className="flex items-center gap-2.5" data-clarity-mask="true">
      <Initials kid={kid} />
      <div>
        <p className="m-0 font-semibold">{t('form.for', { name: kid.gradeLevel && /^\d+$/.test(kid.gradeLevel) ? t('form.childGrade', { name: kid.firstName, grade: kid.gradeLevel }) : kid.firstName })}</p>
        <p className={cn('m-0 text-sm', quiet)}>{open ? t('form.by', { day: due }) : t('form.closed')}</p>
      </div>
    </div>
  )

  const reading = !open || (!!earlier && !editing)
  if (reading) {
    return (
      <>
        {heading}
        <div role="status" className={cn('flex items-start gap-3 rounded-[var(--radius-lg)] p-4', open ? 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]' : cn('bg-[rgb(var(--background-secondary))]', quiet))}>
          {open ? <Check aria-hidden="true" className="size-6 flex-none" /> : <Lock aria-hidden="true" className="size-6 flex-none" />}
          <div>
            <b className="text-lg font-semibold text-[rgb(var(--text-primary))]">{earlier ? sentLine(earlier.submittedAt) : t('form.closedUnsent', { name: kid.firstName })}</b>
            {earlier && <p className={cn('m-0 text-sm', quiet)}>{open ? t('form.changeUntil', { day: due }) : t('form.cannotChange')}</p>}
          </div>
        </div>
        {earlier && (
          <dl className={cn(card, 'm-0 divide-y divide-[rgb(var(--separator))] py-1')} data-clarity-mask="true">
            {form.questions.map((q) => (
              <div key={q.id} className="py-3">
                <dt className={cn('text-sm', quiet)}>{q.label}</dt>
                <dd className="m-0 mt-0.5 text-lg font-semibold">{q.type === 'text' && earlier.answers[q.id] ? `“${earlier.answers[q.id]}”` : said(earlier.answers[q.id], t)}</dd>
              </div>
            ))}
          </dl>
        )}
        {earlier?.signature && (
          <div data-clarity-mask="true">
            <p className={cn(signature, 'm-0 border-b-2 border-[rgb(var(--text-primary))] px-1 pb-1')}>{earlier.signature.name}</p>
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

  const changed = (q: Question) => !!earlier && answers[q.id] !== earlier.answers[q.id]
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

  return (
    <>
      {heading}
      {form.body && <p className={cn('m-0 whitespace-pre-line text-base leading-6', quiet)}>{form.body}</p>}
      {earlier && (
        <p className={cn('m-0 flex items-start gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3.5 py-3 text-sm', quiet)}>
          <PenLine aria-hidden="true" className="size-4 flex-none" />
          {t('form.changing')}
        </p>
      )}
      {form.questions.map((q) => (
        <div key={q.id} role="group" aria-labelledby={`q-${q.id}`} className={cn(card, 'flex min-w-0 flex-col gap-2', changed(q) && 'ring-[1.5px] ring-inset ring-[rgb(var(--tint))]')}>
          <p id={`q-${q.id}`} className={cn('m-0 mb-2', question)}>
            {q.label}
            {!q.required && <span className={cn('ml-1.5 text-sm font-normal', quiet)}>{t('form.optional')}</span>}
            {changed(q) && <span className="ml-2 rounded-full bg-[rgb(var(--tint-soft))] px-2 py-0.5 text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('form.changed')}</span>}
          </p>
          {q.type === 'text' ? (
            <PlainTextarea aria-label={q.label} data-clarity-mask="true" rows={3} maxLength={2000} placeholder={t('form.writeHere')} value={String(answers[q.id] ?? '')} onChange={(e) => set(q.id, e.target.value)} className="w-full resize-y rounded-[var(--radius-md)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-3 text-base text-[rgb(var(--text-primary))] focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))]" />
          ) : (
            <div role="radiogroup" aria-label={q.label} className={q.type === 'yes_no' ? 'grid grid-cols-2 gap-2.5' : 'flex flex-col gap-2'}>
              {(q.type === 'yes_no' ? [true, false] : (q.options ?? [])).map((v) => (
                <button key={String(v)} type="button" role="radio" aria-checked={answers[q.id] === v} onClick={() => set(q.id, v)} className={cn(choice, q.type === 'yes_no' ? cn(answer, answers[q.id] === v && answered) : answers[q.id] === v && chosen)}>
                  {q.type === 'choice' ? (
                    <span aria-hidden="true" className={cn('size-5 flex-none rounded-full', answers[q.id] === v ? 'border-[6px] border-[rgb(var(--tint))]' : 'border-2 border-[rgb(var(--border-primary))]')} />
                  ) : (
                    answers[q.id] === v && <Check aria-hidden="true" className="size-4.5" />
                  )}
                  {typeof v === 'boolean' ? t(v ? 'form.yes' : 'form.no') : v}
                </button>
              ))}
            </div>
          )}
          {tried && missing(q) && <p className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('form.needed')}</p>}
        </div>
      ))}
      {form.requiresSignature && (
        <div className={card}>
          <label className="block">
            <span className={question}>{t('form.sign')}</span>
            <PlainInput value={name} maxLength={150} autoComplete="name" placeholder={t('form.yourName')} data-clarity-mask="true" onChange={(e) => setName(e.target.value)} className={cn(signature, 'mt-2 w-full border-0 border-b-2 bg-transparent px-1 py-2 text-[rgb(var(--text-primary))] placeholder:text-base focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))]', name ? 'border-[rgb(var(--text-primary))]' : 'border-[rgb(var(--border-primary))]')} />
          </label>
          <p className={cn('m-0 mt-1 text-sm', quiet)}>{t('form.signing', { name: who })}</p>
          {tried && unsigned && <p className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('form.signNeeded')}</p>}
        </div>
      )}
      <SaveBarRoom />
      <SaveBar
        state={send.isError ? 'error' : send.isPending && !send.isPaused ? 'saving' : 'changed'}
        summary={phone ? undefined : earlier ? t('form.changedCount', { count: form.questions.filter(changed).length }) : t('form.questions', { count: form.questions.length })}
        action={earlier ? t('form.save', { name: kid.firstName }) : t(form.requiresSignature ? 'form.signSend' : 'form.send', { name: kid.firstName })}
        busyLabel={t('form.sending')}
        retryLabel={t('tryAgain')}
        error={{ what: t('form.notSent'), rest: t('form.stillHere') }}
        blocked={send.isPaused ? t('form.waiting') : undefined}
        onAction={submit}
        lead={
          phone ? (
            <button type="button" aria-label={t('form.back')} onClick={() => void navigate({ to: '/home' })} className="ef-glass-clear-control ef-press grid size-13.5 flex-none cursor-pointer place-items-center rounded-full border-0 text-[rgb(var(--tint))]">
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
          ) : undefined
        }
      />
    </>
  )
}

function said(answer: boolean | string | undefined, t: (key: string) => string) {
  if (answer === undefined || answer === '') return t('form.blank')
  if (typeof answer === 'boolean') return t(answer ? 'form.yes' : 'form.no')
  return answer
}
