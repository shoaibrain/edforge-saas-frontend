/**
 * Who answered a family form (gap 4, screen "forms/responses"): the answers
 * read as a sentence, each question summed up in its own shape, and the
 * families as a list you can filter to Answered or Not yet; one family opens
 * beside it with the typed signature. Leaders and office staff see every
 * family; a teacher sees the families of their own classes (the server
 * scopes it). Nothing chases the missing: forms have no remind route.
 * Route: /academics/forms/$formId/responses.
 */
import { useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolTime, localDigits } from '@edforge/date-utils'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { getGuardianForm, guardianFormKeys, listGuardianFormResponses, type GuardianFormAnswers } from '@edforge/api-client/school-life'
import { Avatar, Button, Drawer, EmptyState, ErrorState, GroupedList, GroupedListSkeleton, InlineAlert, ListRow, MobilePageFrame, StatusWord, focusRingInset } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { useAppStore } from '../../stores/app.store'
import { classLine, fullName, useFormStudents } from './useFormStudents'
import { leadCounts, summarize } from './responses-model'

type Show = 'everyone' | 'answered' | 'missing'

async function readAnswered(schoolId: string, formId: string): Promise<GuardianFormAnswers[]> {
  const all: GuardianFormAnswers[] = []
  let cursor: string | undefined
  for (let page = 0; page < 10; page += 1) {
    const r = await listGuardianFormResponses(schoolId, formId, { state: 'answered', limit: 200, cursor })
    all.push(...(r.items ?? []))
    cursor = r.nextCursor
    if (!cursor) break
  }
  return all
}

export default function ResponsesPage() {
  const { t, i18n } = useTranslation('academics')
  const language = i18n.language
  const { formId = '' } = useParams({ strict: false }) as { formId?: string }
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadGuardianForms')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const [show, setShow] = useState<Show>('everyone')
  const [openId, setOpenId] = useState<string | null>(null)

  const formQ = useQuery({ queryKey: guardianFormKeys.one(schoolId, formId, 'Staff'), queryFn: () => getGuardianForm(schoolId, formId, 'Staff'), enabled: on && !!schoolId && !!formId })
  const answeredQ = useQuery({ queryKey: guardianFormKeys.responses(schoolId, formId, 'answered'), queryFn: () => readAnswered(schoolId, formId), enabled: on && !!formId && !!schoolId })
  const missingQ = useQuery({ queryKey: guardianFormKeys.responses(schoolId, formId, 'missing'), queryFn: () => listGuardianFormResponses(schoolId, formId, { state: 'missing', limit: 200 }), enabled: on && !!formId && !!schoolId })
  const form = formQ.data
  const responses = answeredQ.data ?? []
  const missingIds = missingQ.data?.missingStudentIds ?? []
  const missingTotal = missingQ.data?.missingTotal ?? missingIds.length
  const students = useFormStudents(schoolId, [...responses.map((r) => r.studentId), ...missingIds])
  const n = (v: number) => localDigits(String(v), language)
  const grade = t('forms.responses.grade')
  const title = form?.title ?? t('forms.responses.pageTitle')

  const frame = (body: React.ReactNode, extra?: React.ReactNode) => (
    <>
      <MobilePageFrame
        title={title}
        chrome="pushed"
        back={{ label: t('forms.compose.back'), href: '/academics/forms' }}
        desktopHeader={
          <div className="mx-auto w-full max-w-3xl px-6 pt-6">
            <h1 className="ef-display m-0 text-3xl text-[rgb(var(--text-primary))]">{title}</h1>
          </div>
        }
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-6 pt-2 md:px-6 md:pt-4">{body}</div>
      </MobilePageFrame>
      {extra}
    </>
  )

  if (switches.status === 'loading' || formQ.isLoading || answeredQ.isLoading || missingQ.isLoading) return frame(<GroupedListSkeleton rows={4} label={title} />)
  if (!on) return frame(<p className="m-0 max-w-prose text-base text-[rgb(var(--text-secondary))]">{t('forms.off')}</p>)
  if (formQ.isError || answeredQ.isError || missingQ.isError || !form)
    return frame(<ErrorState size="card" title={title} action={<Button variant="secondary" onClick={() => { void formQ.refetch(); void answeredQ.refetch(); void missingQ.refetch() }}>{t('forms.tryAgain')}</Button>} />)

  const closed = form.status === 'closed'
  const words = { yes: t('forms.yes'), no: t('forms.no') }
  const summaries = summarize(form, responses, words)
  const lead = leadCounts(summaries, responses.length, missingTotal)
  const leadText =
    lead.total === 0
      ? t('forms.responses.noFamilies')
      : lead.answered === 0
        ? t('forms.responses.leadNone')
        : lead.yes !== undefined
          ? t(closed ? 'forms.responses.leadYesNoClosed' : 'forms.responses.leadYesNo', { yes: n(lead.yes), total: n(lead.total), no: n(lead.no ?? 0), missing: n(lead.missing) })
          : t('forms.responses.leadAnswered', { answered: n(lead.answered), total: n(lead.total) })
  const opened = responses.find((r) => r.studentId === openId) ?? null
  const dayTime = (iso: string) => `${formatSchoolDate(iso, 'weekday', { language })}, ${formatSchoolTime(iso, { language })}`

  const answerWord = (r: GuardianFormAnswers) => {
    const first = form.questions[0]
    const v = first ? r.answers[first.id] : undefined
    return typeof v === 'boolean' ? (v ? words.yes : words.no) : typeof v === 'string' && v ? v : t('forms.responses.answered')
  }
  const answeredRow = (r: GuardianFormAnswers) => {
    const s = students.get(r.studentId)
    return <ListRow key={r.studentId} title={fullName(s) || t('forms.responses.loadingName')} subtitle={classLine(s, grade)} leading={<Avatar name={fullName(s)} personId={r.studentId} personKind="student" size="md" decorative />} badge={<StatusWord tone="success" label={answerWord(r)} />} onPress={() => setOpenId(r.studentId)} />
  }
  const missingRow = (id: string) => {
    const s = students.get(id)
    return <ListRow key={id} title={fullName(s) || t('forms.responses.loadingName')} subtitle={classLine(s, grade)} leading={<Avatar name={fullName(s)} personId={id} personKind="student" size="md" decorative />} badge={<StatusWord tone="warning" label={closed ? t('forms.responses.didNot') : t('forms.responses.notYet')} />} />
  }

  const tabs: [Show, string, number][] = [
    ['everyone', t('forms.responses.everyone'), lead.total],
    ['answered', t('forms.responses.answered'), responses.length],
    ['missing', closed ? t('forms.responses.didNot') : t('forms.responses.notYet'), missingTotal],
  ]

  const body = (
    <>
      <div className="flex flex-col gap-1">
        <p className="ef-display m-0 text-xl text-[rgb(var(--text-primary))]">{leadText}</p>
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{closed ? t('forms.responses.closedSub') : t('forms.responses.openSub', { day: formatSchoolDate(form.dueDate, 'weekday', { language }) })}</p>
      </div>
      {missingQ.data?.nextCursor && <InlineAlert variant="info">{t('forms.responses.more')}</InlineAlert>}
      {lead.total === 0 ? (
        <EmptyState title={t('forms.responses.noFamilies')} description={t('forms.responses.noFamiliesBody')} />
      ) : (
        <>
          <div role="radiogroup" aria-label={t('forms.responses.show')} className="flex flex-wrap gap-2">
            {tabs.map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={show === key}
                onClick={() => setShow(key)}
                className={cn('inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm', focusRingInset, show === key ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]' : 'border-[rgb(var(--border-primary)/0.55)] text-[rgb(var(--text-primary))]')}
              >
                {label} <span className="text-[rgb(var(--text-secondary))]">{n(count)}</span>
              </button>
            ))}
          </div>
          {show !== 'missing' && responses.length > 0 && (
            <section className="flex flex-col gap-4" aria-label={t('forms.responses.byQuestion')}>
              {summaries.map((s) => (
                <div key={s.question.id} className="flex flex-col gap-2" data-clarity-mask="true">
                  <h3 className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">{s.question.label}</h3>
                  {s.counts.length > 0 && (
                    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                      {s.counts.map((c) => (
                        <li key={c.label} className="flex items-center gap-3 text-sm text-[rgb(var(--text-primary))]">
                          <span className="w-40 flex-none truncate">{c.label}</span>
                          <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-[rgb(var(--background-secondary))]">
                            <i className="block h-full rounded-full bg-[rgb(var(--tint))]" style={{ width: `${s.answered ? Math.round((c.n / s.answered) * 100) : 0}%` }} />
                          </span>
                          <b className="w-8 text-end">{n(c.n)}</b>
                        </li>
                      ))}
                    </ul>
                  )}
                  {s.question.type === 'text' && (
                    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                      {s.written.length === 0 && <li className="text-sm text-[rgb(var(--text-secondary))]">{t('forms.responses.noWords')}</li>}
                      {s.written.map((w) => (
                        <li key={w.studentId} className="text-sm text-[rgb(var(--text-primary))]">
                          <b>{fullName(students.get(w.studentId)) || t('forms.responses.loadingName')}</b>
                          {w.signedBy ? <span className="text-[rgb(var(--text-secondary))]">{` · ${w.signedBy}`}</span> : null}
                          <span>{`: “${w.text}”`}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </section>
          )}
          {show !== 'missing' && responses.length > 0 && <GroupedList header={t('forms.responses.answered')}>{responses.map(answeredRow)}</GroupedList>}
          {show !== 'answered' && missingIds.length > 0 && <GroupedList header={closed ? t('forms.responses.didNot') : t('forms.responses.notYet')}>{missingIds.map(missingRow)}</GroupedList>}
        </>
      )}
    </>
  )

  return frame(
    body,
    opened && (
      <Drawer open onClose={() => setOpenId(null)} title={fullName(students.get(opened.studentId)) || t('forms.responses.loadingName')} presentation="auto">
        <div className="flex flex-col gap-4" data-clarity-mask="true">
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('forms.responses.sentOn', { when: dayTime(opened.submittedAt) })}</p>
          <dl className="m-0 flex flex-col gap-3">
            {form.questions.map((q) => {
              const v = opened.answers[q.id]
              return (
                <div key={q.id} className="flex flex-col gap-0.5">
                  <dt className="text-sm text-[rgb(var(--text-secondary))]">{q.label}</dt>
                  <dd className="m-0 text-base text-[rgb(var(--text-primary))]">{typeof v === 'boolean' ? (v ? words.yes : words.no) : v ? (q.type === 'text' ? `“${v}”` : v) : t('forms.responses.leftBlank')}</dd>
                </div>
              )
            })}
          </dl>
          {opened.signature && (
            <p className="m-0 flex flex-col gap-1 border-t border-[rgb(var(--border-primary)/0.55)] pt-3">
              <span className="ef-display text-2xl text-[rgb(var(--text-primary))]">{opened.signature.name}</span>
              <span className="text-sm text-[rgb(var(--text-secondary))]">{t('forms.responses.signedOn', { when: dayTime(opened.signature.signedAt) })}</span>
            </p>
          )}
        </div>
      </Drawer>
    ),
  )
}
