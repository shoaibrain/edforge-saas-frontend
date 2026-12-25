/**
 * Who answered and what (design pending-forms-responses): the children's faces
 * by classroom with what their family said, each question summed, and one
 * family's answers. Read only: nothing here sends anything.
 */
import { useEffect, useMemo, useState } from 'react'
import { PenLine } from 'lucide-react'
import { useForm, useFormAnswers, useFormUnanswered } from '@edforge/api-client/hooks'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { Avatar, Drawer, EmptyState, ErrorState, NoAccess, OfflineBanner, SegmentedControl, Skeleton, cn, useConversationDevice } from '@edforge/ui'
import { SchoolLine } from '../../../../components/layout/SchoolLine'
import { placeHref, v2Role } from '../../../../config/nav-v2'
import { useSettings } from '../../../../lib/shell-context'
import { useAppStore } from '../../../../stores/app.store'
import { useAuthStore } from '../../../../stores/auth.store'
import { PageTitle } from '../../PageTitle'
import { answerText, headline, leadLine, placeChildren, tally, word, type Answer, type Child, type Question } from './model'
import { useRooms } from './useRooms'
import { units } from '../roles'

const card = 'rounded-2xl border-[0.5px] border-separator bg-background-secondary'
const READERS = new Set(['admin', 'principal', 'vice-principal', 'staff', 'teacher'])
type Show = 'all' | 'answered' | 'missing'

export function Answers({ formId }: { formId: string }) {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const device = useConversationDevice()
  const role = v2Role(user, schoolId)
  useFramePage()
  const messages = role ? placeHref('messages', role) : null
  useDockPlace(
    device === 'desktop' ? null : { shape: 'list', kind: 'Notice and form', places: false, back: units['pending-forms-list'].length ? { label: 'Forms', href: '/messages/sent' } : messages ? { label: 'Messages', href: messages } : { label: 'Today', href: '/home' } },
  )
  if (!schoolId || !role) return null
  return <Body key={`${schoolId} ${formId}`} schoolId={schoolId} formId={formId} reads={READERS.has(role)} mine={role === 'teacher'} phone={device === 'phone'} />
}

function Body({ schoolId, formId, reads, mine, phone }: { schoolId: string; formId: string; reads: boolean; mine: boolean; phone: boolean }) {
  const zone = useSettings().timezone
  const form = useForm(schoolId, formId, { canRead: reads })
  const answered = useFormAnswers(schoolId, formId, { canRead: reads })
  const unanswered = useFormUnanswered(schoolId, formId, { canRead: reads })
  const rooms = useRooms(schoolId, form.data, mine)
  const [show, setShow] = useState<Show>('all')
  const [open, setOpen] = useState<Child | null>(null)

  // Every count on this page is over all the answers, so every page of them is read.
  useEffect(() => {
    if (answered.hasMore && !answered.moreFailed) answered.loadMore()
    if (unanswered.hasMore && !unanswered.moreFailed) unanswered.loadMore()
  }, [answered, unanswered])

  const placed = useMemo(() => placeChildren(rooms.rooms, answered.rows, unanswered.rows), [rooms.rooms, answered.rows, unanswered.rows])

  const frame = (title: string, line: string | null, body: React.ReactNode) => (
    <>
      {phone ? (
        // The frame draws no title on a phone yet, so the page draws it and the school under it.
        <div className="pb-3">
          <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{title}</h1>
          <SchoolLine />
          {line && <p className="m-0 text-sm leading-5 text-text-secondary">{line}</p>}
        </div>
      ) : (
        <PageTitle title={title} line={line ?? undefined} />
      )}
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      {body}
    </>
  )
  const refused = <NoAccess title="You can’t open these answers" who="School leaders, the office and teachers read them." />

  if (!reads) return frame('Answers', null, refused)
  if (form.state === 'off') return frame('Family forms', null, <EmptyState title="Family forms aren’t used at this school." />)
  const states = [form.state, answered.state, unanswered.state]
  if (states.includes('refused')) return frame('Answers', null, refused)
  if (form.state === 'missing') return frame('Answers', null, <EmptyState title="This form isn’t here" description="It may have been removed." />)
  if (states.includes('failed') || states.includes('missing') || answered.moreFailed || unanswered.moreFailed || rooms.failed) {
    const retry = () => {
      form.refetch()
      answered.refetch()
      unanswered.refetch()
      rooms.retry()
    }
    return frame('Answers', null, <ErrorState title="Couldn’t load the answers" onRetry={retry} />)
  }
  if (!form.data || states.includes('loading') || rooms.loading || answered.hasMore || unanswered.hasMore) {
    return frame(
      form.data?.title ?? 'Answers',
      null,
      <div aria-busy="true">
        <p role="status" className="sr-only">Loading the answers…</p>
        <Skeleton className="mb-4.5 h-7 w-3/5" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>,
    )
  }
  const f = form.data
  if (f.status === 'draft') return frame(f.title, null, <EmptyState title="This form isn’t published yet" description="Answers show up here once families have it." />)

  const closed = f.status === 'closed' || f.dueDate.slice(0, 10) < schoolToday(zone)
  const missingCount = unanswered.total ?? unanswered.rows.length
  const due = formatSchoolDate(f.dueDate, 'weekday', { timeZone: zone })
  const line = `${closed ? `Closed ${due}` : `Answers until ${due}`}${mine ? ' · your classrooms' : ''}`
  const lead = headline(f.questions)
  const groups = placed.groups
    .map((g) => ({ ...g, total: g.children.length, done: g.children.filter((c) => c.answer).length, children: g.children.filter((c) => show === 'all' || (show === 'answered' ? !!c.answer : !c.answer)) }))
    .filter((g) => g.children.length > 0)

  return frame(
    f.title,
    line,
    <>
      {(answered.stale || unanswered.stale) && <p role="status" className="mb-3 text-sm text-state-warning-fg">Couldn’t refresh. These answers may be out of date.</p>}
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <p className="ef-display m-0 mb-3 text-xl leading-7 font-[650]">{leadLine(f.questions, answered.rows, missingCount, closed)}</p>
          <SegmentedControl
            aria-label="Show"
            value={show}
            onChange={(v) => setShow(v as Show)}
            tabs={[
              { id: 'all', label: 'Everyone', count: answered.rows.length + missingCount },
              { id: 'answered', label: 'Answered', count: answered.rows.length },
              { id: 'missing', label: closed ? 'Didn’t answer' : 'Not yet', count: missingCount },
            ]}
          />
          {groups.map((g) => (
            <section key={g.sectionId} aria-label={g.name} className="mt-5">
              <h2 className="m-0 mb-2 text-phone-footnote font-semibold text-text-secondary">
                {g.name} <span className="font-normal">{`${g.done} of ${g.total} answered`}</span>
              </h2>
              <ul className={cn(card, 'm-0 grid list-none grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-1 p-2')}>
                {g.children.map((c) => (
                  <li key={c.studentId}>
                    <Face child={c} lead={lead} closed={closed} onOpen={() => setOpen(c)} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {placed.unplaced > 0 && (
            <p className="mt-3 text-sm text-text-secondary">{`${placed.unplaced} more ${placed.unplaced === 1 ? 'child isn’t' : 'children aren’t'} in a classroom, so ${placed.unplaced === 1 ? 'isn’t' : 'aren’t'} shown.`}</p>
          )}
        </div>
        {answered.rows.length > 0 && show !== 'missing' && <Said questions={f.questions} answers={answered.rows} names={new Map(placed.groups.flatMap((g) => g.children.map((c) => [c.studentId, c.name] as const)))} />}
      </div>
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} presentation="auto" closeLabel="Close">
        {open && <Family child={open} questions={f.questions} zone={zone} closed={closed} />}
      </Drawer>
    </>,
  )
}

const TONE = { yes: 'text-state-success-fg', no: 'text-state-danger-fg', missing: 'text-state-warning-fg' }

function Face({ child, lead, closed, onOpen }: { child: Child; lead: Question | undefined; closed: boolean; onOpen: () => void }) {
  const said = word(child, lead, closed)
  return (
    <button type="button" onClick={onOpen} aria-label={`${child.name}, ${said.text}`} data-clarity-mask="true" className="flex w-full flex-col items-center gap-0.5 rounded-xl border-0 bg-transparent px-1 py-2 text-text-primary">
      <Avatar decorative name={child.name} personKind="student" className={cn('h-12 w-12', said.tone === 'missing' && 'opacity-50')} />
      <span className="max-w-full truncate text-xs leading-4">{child.name.split(' ')[0]}</span>
      <span className={cn('text-xs leading-4 font-semibold', TONE[said.tone])}>{said.text}</span>
    </button>
  )
}

function Said({ questions, answers, names }: { questions: readonly Question[]; answers: readonly Answer[]; names: ReadonlyMap<string, string> }) {
  const [all, setAll] = useState<string | null>(null)
  return (
    <aside aria-label="What they said" className="min-w-0">
      <h2 className="m-0 mb-2 text-phone-footnote font-semibold text-text-secondary">What they said</h2>
      <div className={cn(card, 'px-4')}>
        {questions.map((q) => {
          const sum = tally(q, answers)
          const saidNo = q.type === 'yes_no' ? answers.filter((a) => a.answers[q.id] === false) : []
          return (
            <div key={q.id} className="border-t-[0.5px] border-separator py-3 first:border-t-0">
              <p className="m-0 text-sm leading-5 font-semibold">
                {q.label} {!q.required && <span className="font-normal text-text-secondary">optional</span>}
              </p>
              {sum.kind === 'parts' ? (
                <ul className="m-0 mt-1.5 list-none p-0">
                  {sum.parts.map((p) => (
                    <li key={p.label} className="mb-1 text-sm leading-5 text-text-secondary">
                      {`${p.count} ${p.label}`}
                      <span aria-hidden="true" className="mt-0.5 block h-1.5 rounded-full bg-text-tertiary" style={{ width: `${(p.count / answers.length) * 100}%` }} />
                    </li>
                  ))}
                </ul>
              ) : (
                <>
                  <p className="m-0 text-sm text-text-secondary">{`${sum.written.length} ${sum.written.length === 1 ? 'family' : 'families'} wrote something`}</p>
                  {(all === q.id ? sum.written : sum.written.slice(0, 3)).map((w) => (
                    <div key={w.answer.studentId} data-clarity-mask="true" className="mt-2 text-sm leading-5">
                      <b className="font-semibold">{names.get(w.answer.studentId) ?? 'A student'}</b>
                      <p className="m-0 break-words">{w.text}</p>
                    </div>
                  ))}
                  {sum.written.length > 3 && all !== q.id && (
                    <button type="button" className="mt-2 border-0 bg-transparent p-0 text-sm font-semibold text-action-primary-bg" onClick={() => setAll(q.id)}>
                      {`All ${sum.written.length} written answers`}
                    </button>
                  )}
                </>
              )}
              {saidNo.length > 0 && (
                <p data-clarity-mask="true" className="m-0 mt-1 text-sm leading-5">{`Said no: ${saidNo.map((a) => names.get(a.studentId) ?? 'a student').join(', ')}`}</p>
              )}
              {sum.blank > 0 && <p className="m-0 mt-1 text-xs text-text-secondary">{`${sum.blank} left it blank`}</p>}
            </div>
          )
        })}
      </div>
    </aside>
  )
}

function Family({ child, questions, zone, closed }: { child: Child; questions: readonly Question[]; zone: string; closed: boolean }) {
  const a = child.answer
  if (!a) return <p data-clarity-mask="true" className="m-0 text-base leading-6">{closed ? 'Their family didn’t answer.' : 'Nothing has come back from their family yet.'}</p>
  return (
    <div data-clarity-mask="true">
      <dl className="m-0">
        {questions.map((q) => (
          <div key={q.id} className="border-t-[0.5px] border-separator py-3 first:border-t-0 first:pt-0">
            <dt className="text-sm leading-5 text-text-secondary">{q.label}</dt>
            <dd className="m-0 text-base leading-6 break-words">{answerText(a.answers[q.id])}</dd>
          </div>
        ))}
      </dl>
      {a.signature && (
        <div className="mt-2 rounded-xl border-[0.5px] border-separator p-3">
          <p className="ef-display m-0 text-xl">{a.signature.name}</p>
          <p className="m-0 flex items-center gap-1.5 text-xs text-text-secondary">
            <PenLine aria-hidden="true" className="h-3.5 w-3.5" />
            {`Signed by typing their name · ${formatSchoolDate(a.signature.signedAt, 'monthDay', { timeZone: zone })}, ${formatSchoolTime(a.signature.signedAt, { timeZone: zone })}`}
          </p>
        </div>
      )}
      {!closed && <p className="mt-3 text-sm text-text-secondary">The family can change these answers until the form closes.</p>}
    </div>
  )
}
