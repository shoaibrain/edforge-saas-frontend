/**
 * A family answers a form (gap 4, screen "forms/answer"): one calm page, the
 * signature by typing, a receipt after, changeable until the school closes it.
 * A guardian answers only for their own children; with two children the page
 * says whose it is and who is done. Offline, the answers wait on the device.
 */
import { useEffect, useMemo, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Lock, PenLine } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolTime } from '@edforge/date-utils'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { isCode } from '@edforge/api-client/errors'
import { enqueueSave, registerSaveHandler } from '@edforge/api-client/save-queue'
import { getGuardianForm, getGuardianFormAnswer, guardianFormKeys, submitGuardianFormAnswer, type GuardianFormAnswers } from '@edforge/api-client/school-life'
import { Avatar, Button, ErrorState, GroupedListSkeleton, InlineAlert, MobilePageFrame, Textarea, useHigToast, useOnlineStatus } from '@edforge/ui'
import { useAppStore } from '../../../stores/app.store'
import { NoActiveChild } from '../../portal-shared/NoActiveChild'
import { useParentPortal } from '../ParentPortalLayout'
import { FormQuestion } from './FormQuestion'
import { buildAnswerBody, changedCount, isOpen, notReady, type DraftAnswers } from './form-model'

const ANSWER_KIND = 'guardian-form.answer'

interface QueuedAnswer {
  schoolId: string
  formId: string
  studentId: string
  body: ReturnType<typeof buildAnswerBody>
}

function useAnswerQueue() {
  useEffect(
    () =>
      registerSaveHandler<QueuedAnswer, unknown>(ANSWER_KIND, {
        send: ({ schoolId, formId, studentId, body }) => submitGuardianFormAnswer(schoolId, formId, studentId, body),
      }),
    [],
  )
}

export default function ParentFormPage() {
  const { activeChild } = useParentPortal()
  if (!activeChild) return <NoActiveChild />
  return <ParentForm />
}

function ParentForm() {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const { formId = '' } = useParams({ strict: false }) as { formId?: string }
  const { children, activeChild } = useParentPortal()
  const toast = useHigToast()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadGuardianForms')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? activeChild?.schoolId ?? ''
  useAnswerQueue()

  const formQ = useQuery({ queryKey: guardianFormKeys.one(schoolId, formId, 'Parent'), queryFn: () => getGuardianForm(schoolId, formId, 'Parent'), enabled: on && !!schoolId && !!formId })
  const form = formQ.data

  const kids = useMemo(() => {
    const ids = new Set((form?.children ?? []).map((c) => c.studentId))
    const own = children.filter((c) => ids.has(c.studentId))
    return own.length ? own : activeChild ? [activeChild] : []
  }, [form, children, activeChild])
  const [studentId, setStudentId] = useState<string>(() => activeChild?.studentId ?? '')
  const kid = kids.find((k) => k.studentId === studentId) ?? kids[0]
  const kidId = kid?.studentId ?? ''
  const first = kid?.firstName ?? ''

  const answerQ = useQuery({
    queryKey: guardianFormKeys.answer(schoolId, formId, kidId),
    queryFn: async (): Promise<GuardianFormAnswers | null> => {
      try {
        return await getGuardianFormAnswer(schoolId, formId, kidId, 'Parent')
      } catch (err) {
        if (isCode(err, 'FORM_RESPONSE_NOT_FOUND')) return null
        throw err
      }
    },
    enabled: on && !!form && !!kidId,
  })
  const earlier = answerQ.data ?? null

  const [answers, setAnswers] = useState<DraftAnswers>({})
  const [signature, setSignature] = useState('')
  const [editing, setEditing] = useState(false)
  const [problem, setProblem] = useState<'closed' | 'changed' | 'pastDue' | 'failed' | null>(null)

  useEffect(() => {
    setAnswers(earlier?.answers ?? {})
    setSignature(earlier?.signature?.name ?? '')
    setEditing(false)
  }, [earlier, kidId])

  const send = useMutation({
    mutationFn: (body: ReturnType<typeof buildAnswerBody>) => submitGuardianFormAnswer(schoolId, formId, kidId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: guardianFormKeys.all })
      toast({ message: t('forms.sentToast', { name: first }) })
    },
    onError: (err) => {
      setProblem(isCode(err, 'FORM_NOT_OPEN') ? 'closed' : isCode(err, 'FORM_PAST_DUE') ? 'pastDue' : isCode(err, 'FORM_RESPONSE_CHANGED', 'FORM_RESPONSE_EXISTS', 'FORM_CHANGED') ? 'changed' : 'failed')
      if (isCode(err, 'FORM_RESPONSE_CHANGED', 'FORM_RESPONSE_EXISTS', 'FORM_CHANGED')) void queryClient.invalidateQueries({ queryKey: guardianFormKeys.all })
    },
  })

  const title = form?.title ?? t('forms.pageTitle')
  const frame = (body: React.ReactNode, footer?: React.ReactNode) => (
    <MobilePageFrame
      title={title}
      chrome="pushed"
      back={{ label: t('forms.back'), href: '/parent-portal/forms' }}
      desktopHeader={
        <div className="mx-auto w-full max-w-2xl px-6 pt-6">
          <h1 className="ef-display m-0 text-3xl text-[rgb(var(--text-primary))]">{title}</h1>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 pb-6 pt-2 md:px-6 md:pt-4">{body}</div>
      {footer}
    </MobilePageFrame>
  )

  if (switches.status === 'loading' || formQ.isLoading) return frame(<GroupedListSkeleton rows={3} label={title} />)
  if (!on) return frame(<p className="m-0 max-w-prose text-base text-[rgb(var(--text-secondary))]">{t('forms.off')}</p>)
  if (formQ.isError || !form || !kid) return frame(<ErrorState size="card" title={title} action={<Button variant="secondary" onClick={() => void formQ.refetch()}>{t('forms.tryAgain')}</Button>} />)

  const open = isOpen(form) && problem !== 'closed'
  const reading = !!earlier && !editing
  const dayOf = (iso: string) => `${formatSchoolDate(iso, 'weekday', { language })}`
  const klass = kid.gradeLevel ? t('forms.grade', { grade: kid.gradeLevel }) : ''
  const fullName = `${kid.firstName} ${kid.lastName}`
  const sentAt = earlier ? `${formatSchoolDate(earlier.submittedAt, 'weekday', { language })}, ${formatSchoolTime(earlier.submittedAt, { language })}` : ''
  const draft = { answers, signatureName: signature }
  const blocker = notReady(form, draft)
  const touched = Object.keys(answers).length > 0 || signature.length > 0
  const changes = earlier ? changedCount(form, answers, earlier.answers) : 0

  const submit = () => {
    setProblem(null)
    if (blocker) return
    const body = buildAnswerBody(form, draft, earlier ?? undefined)
    if (!online) {
      enqueueSave<QueuedAnswer>({ kind: ANSWER_KIND, payload: { schoolId, formId, studentId: kidId, body }, subject: { formId, studentId: kidId }, label: t('forms.queuedLabel', { name: first }) })
      toast({ message: t('forms.queued') })
      return
    }
    send.mutate(body)
  }

  const kidSwitch =
    kids.length > 1 ? (
      <div role="radiogroup" aria-label={t('forms.child')} className="flex flex-wrap gap-2">
        {kids.map((k) => {
          const done = (form.children ?? []).some((c) => c.studentId === k.studentId && c.submittedAt)
          return (
            <button
              key={k.studentId}
              type="button"
              role="radio"
              aria-checked={k.studentId === kidId}
              onClick={() => setStudentId(k.studentId)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[rgb(var(--border-primary)/0.55)] px-3 text-sm aria-checked:border-[rgb(var(--tint))] aria-checked:bg-[rgb(var(--tint-soft))] aria-checked:font-semibold"
            >
              <Avatar name={`${k.firstName} ${k.lastName}`} personId={k.studentId} personKind="student" size="sm" decorative />
              {done ? t('forms.kidSent', { name: k.firstName }) : t('forms.kidNotYet', { name: k.firstName })}
            </button>
          )
        })}
      </div>
    ) : null

  const head = (
    <>
      {kidSwitch}
      <p className="m-0 flex items-center gap-3" data-clarity-mask="true">
        <Avatar name={fullName} personId={kidId} personKind="student" size="md" decorative />
        <span className="flex flex-col">
          <b className="text-base text-[rgb(var(--text-primary))]">{t('forms.forName', { name: first, klass })}</b>
          <small className="text-sm text-[rgb(var(--text-secondary))]">{open ? t('forms.answerBy', { day: dayOf(form.dueDate) }) : t('forms.closed')}</small>
        </span>
      </p>
      {!reading && form.body && <p className="m-0 whitespace-pre-line text-base text-[rgb(var(--text-primary))]">{form.body}</p>}
    </>
  )

  if (reading || !open) {
    const sig = earlier?.signature
    return frame(
      <>
        {head}
        {earlier ? (
          <div role="status" className="flex items-start gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] p-4">
            {open ? <Check className="mt-0.5 h-5 w-5 flex-none text-[rgb(var(--state-success-fg))]" aria-hidden="true" /> : <Lock className="mt-0.5 h-5 w-5 flex-none" aria-hidden="true" />}
            <div className="flex flex-col">
              <b className="text-base text-[rgb(var(--text-primary))]">{open ? t('forms.sentFor', { name: first, when: sentAt }) : t('forms.closedBanner')}</b>
              <span className="text-sm text-[rgb(var(--text-secondary))]">{open ? t('forms.canChange', { day: dayOf(form.dueDate) }) : t('forms.closedSub', { name: first })}</span>
            </div>
          </div>
        ) : (
          <InlineAlert variant="warning">{problem === 'pastDue' ? t('forms.pastDue') : t('forms.closedNoAnswer', { name: first })}</InlineAlert>
        )}
        {earlier && (
          <dl className="m-0 flex flex-col gap-4" data-clarity-mask="true">
            {form.questions.map((q) => {
              const v = earlier.answers[q.id]
              return (
                <div key={q.id} className="flex flex-col gap-0.5">
                  <dt className="text-sm text-[rgb(var(--text-secondary))]">{q.label}</dt>
                  <dd className="m-0 text-base text-[rgb(var(--text-primary))]">{typeof v === 'boolean' ? (v ? t('forms.yes') : t('forms.no')) : v ? (q.type === 'text' ? `“${v}”` : v) : t('forms.leftBlank')}</dd>
                </div>
              )
            })}
          </dl>
        )}
        {sig && (
          <p className="m-0 flex flex-col gap-1 border-t border-[rgb(var(--border-primary)/0.55)] pt-3" data-clarity-mask="true">
            <span className="ef-display text-2xl text-[rgb(var(--text-primary))]">{sig.name}</span>
            <span className="flex items-center gap-1.5 text-sm text-[rgb(var(--text-secondary))]">
              <PenLine className="h-4 w-4" aria-hidden="true" />
              {t('forms.signedFor', { name: fullName, when: `${formatSchoolDate(sig.signedAt, 'weekday', { language })}, ${formatSchoolTime(sig.signedAt, { language })}` })}
            </span>
          </p>
        )}
        {earlier && open && (
          <Button variant="outline" className="min-h-11 self-start" onClick={() => setEditing(true)}>
            <PenLine className="h-4 w-4" aria-hidden="true" />
            {t('forms.change')}
          </Button>
        )}
      </>,
    )
  }

  const label = earlier ? t('forms.saveFor', { name: first }) : form.requiresSignature ? t('forms.signSendFor', { name: first }) : t('forms.sendFor', { name: first })
  const why = touched && blocker ? (blocker === 'answers' ? t('forms.whyAnswers') : t('forms.whySignature')) : ''
  return frame(
    <>
      {head}
      {earlier && <InlineAlert variant="info">{t('forms.editing')}</InlineAlert>}
      {!online && <InlineAlert variant="warning">{t('forms.offline')}</InlineAlert>}
      {problem === 'changed' && <InlineAlert variant="warning">{t('forms.changedMeanwhile')}</InlineAlert>}
      {problem === 'pastDue' && <InlineAlert variant="warning">{t('forms.pastDue')}</InlineAlert>}
      {problem === 'failed' && <InlineAlert variant="danger">{t('forms.failed')}</InlineAlert>}
      {form.questions.map((q) => (
        <FormQuestion key={q.id} q={q} value={answers[q.id]} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
      ))}
      {form.requiresSignature && (
        <section className="flex flex-col gap-2" data-clarity-mask="true">
          <label htmlFor="form-signature" className="text-base font-medium text-[rgb(var(--text-primary))]">
            {t('forms.signLabel')}
          </label>
          <Textarea id="form-signature" rows={1} maxLength={150} size="md" value={signature} onChange={(e) => setSignature(e.target.value.replace(/\n/g, ''))} placeholder={t('forms.yourFullName')} data-clarity-mask="true" />
          <span className="text-sm text-[rgb(var(--text-secondary))]">{t('forms.signingFor', { name: fullName, klass })}</span>
        </section>
      )}
      {why && (
        <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
          {why}
        </p>
      )}
      <div className="sticky bottom-0 flex flex-col gap-2 bg-[rgb(var(--background-primary)/0.9)] py-3 backdrop-blur">
        {earlier && <span className="text-sm text-[rgb(var(--text-secondary))]">{t('forms.changedCount', { count: changes, n: changes })}</span>}
        <Button className="min-h-12 w-full" onClick={submit} isLoading={send.isPending} aria-disabled={blocker ? true : undefined}>
          {label}
        </Button>
        {earlier && (
          <Button variant="ghost" className="min-h-11 w-full" onClick={() => { setEditing(false); setAnswers(earlier.answers); setSignature(earlier.signature?.name ?? '') }} disabled={send.isPending}>
            {t('forms.keepAsSent')}
          </Button>
        )}
      </div>
    </>,
  )
}
