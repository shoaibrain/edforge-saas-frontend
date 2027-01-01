/**
 * Who answered and what (design pending-forms-responses): the children's faces
 * by classroom with what their family said, each question summed, and one
 * family's answers. Read only: nothing here sends anything.
 */
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, PenLine } from 'lucide-react'
import { useForm, useFormAnswers, useFormUnanswered } from '@edforge/api-client/hooks'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { Avatar, Drawer, EmptyState, ErrorState, NoAccess, OfflineLine, SegmentedControl, Skeleton, cn, useConversationDevice, useOnlineStatus } from '@edforge/ui'
import { SchoolLine } from '../../../../components/layout/SchoolLine'
import { placeHref, v2Role } from '../../../../config/nav-v2'
import { useSettings } from '../../../../lib/shell-context'
import { useAppStore } from '../../../../stores/app.store'
import { useAuthStore } from '../../../../stores/auth.store'
import { useSchoolChoices } from '../../../../hooks/useSchoolChoices'
import { PageTitle } from '../../PageTitle'
import { answerText, headline, leadLine, placeChildren, tally, word, type Answer, type Child, type Question } from './model'
import { useRooms } from './useRooms'
import { useFormsCrumb } from '../forms/useFormsCrumb'
import { dayWords } from '../forms/model'
import { units } from '../roles'

const card = 'rounded-2xl bg-background-secondary'
const READERS = new Set(['admin', 'principal', 'vice-principal', 'staff', 'teacher'])
type Show = 'all' | 'answered' | 'missing'

export function Answers({ formId }: { formId: string }) {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const device = useConversationDevice()
  const role = v2Role(user, schoolId)
  useFramePage()
  const navigate = useNavigate()
  const messages = role ? placeHref('messages', role) : null
  useDockPlace(
    device === 'desktop' ? null : { shape: 'list', kind: 'Notice and form', places: false, back: units['pending-forms-list'].length ? { label: 'Forms', onPress: () => void navigate({ href: '/messages/sent/forms' }) } : messages ? { label: 'Messages', href: '/messages' } : { label: 'Today', href: '/home' } },
  )
  if (!schoolId || !role) return null
  return <Body key={`${schoolId} ${formId}`} schoolId={schoolId} formId={formId} reads={READERS.has(role)} mine={role === 'teacher'} phone={device === 'phone'} />
}

function Body({ schoolId, formId, reads, mine, phone }: { schoolId: string; formId: string; reads: boolean; mine: boolean; phone: boolean }) {
  const zone = useSettings().timezone
  const schoolName = useSchoolChoices().activeSchool?.name
  const form = useForm(schoolId, formId, { canRead: reads })
  const answered = useFormAnswers(schoolId, formId, { canRead: reads })
  const unanswered = useFormUnanswered(schoolId, formId, { canRead: reads })
  const rooms = useRooms(schoolId, form.data, mine)
  const [show, setShow] = useState<Show>('all')
  const [open, setOpen] = useState<Child | null>(null)
  const online = useOnlineStatus()
  const [readAt, setReadAt] = useState(() => new Date())
  useEffect(() => {
    if (online) setReadAt(new Date())
  }, [online, answered.rows.length, unanswered.rows.length])
  useFormsCrumb(formId, form.data?.title)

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
        <div className="pt-2 pb-3">
          <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{title}</h1>
          <div className="mt-4">
            <SchoolLine />
          </div>
          {line && <p className="mt-1 mb-0 text-phone-subhead leading-5.5 text-text-secondary">{line}</p>}
        </div>
      ) : (
        <PageTitle title={title} line={line ?? undefined} />
      )}
      {!online && (
        <div data-page-offline="" className="mb-3">
          <OfflineLine asOf={formatSchoolTime(readAt, { timeZone: zone })} offline savesHere={false} note="you can’t make changes until you’re back online" />
        </div>
      )}
      {body}
    </>
  )
  const refused = <NoAccess title="You can’t open these answers" who="School leaders, the office and teachers read them." />

  if (!reads) return frame('Answers', null, refused)
  if (form.state === 'off') return frame('Family forms', null, <p className="m-0 max-w-140 rounded-xl bg-background-secondary px-5 py-4.5 text-phone-subhead leading-5.5 text-text-secondary">Family forms aren’t used at {schoolName ?? 'this school'}.</p>)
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
    return frame('Answers', null, <div className="pt-6"><ErrorState title="Couldn't load the answers" onRetry={retry} /></div>)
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
  const due = dayWords(f.dueDate)
  const answeredCount = answered.rows.length
  const rooms8 = placed.groups.map((g) => g.name).join(' and ')
  const line = `${closed ? `Closed ${due} · ${answeredCount} of ${answeredCount + missingCount} answered` : `Answers until ${due}`}${mine && rooms8 ? ` · your classes, ${rooms8}` : ''}`
  const lead = headline(f.questions)
  const groups = placed.groups
    .map((g) => ({ ...g, total: g.children.length, done: g.children.filter((c) => c.answer).length, children: g.children.filter((c) => show === 'all' || (show === 'answered' ? !!c.answer : !c.answer)) }))
    .filter((g) => g.children.length > 0)

  return frame(
    f.title,
    line,
    <>
      {(answered.stale || unanswered.stale) && <p role="status" className="mb-3 text-sm text-state-warning-fg">Couldn’t refresh. These answers may be out of date.</p>}
      <div className="grid items-start gap-2 md:grid-cols-[minmax(0,1fr)_330px] md:gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
        <div className="min-w-0">
          <p
            className={/* allow-arbitrary-spacing: the answer sentence, 28px off the phone (forms/responses .fmr-lead) */ 'ef-display m-0 text-2xl leading-7.5 font-[650] text-text-primary md:text-[28px] md:leading-8'}>{leadLine(f.questions, answered.rows, missingCount, closed, mine ? rooms8 : undefined)}</p>
          {!closed && <p className="mt-1.5 mb-1 text-phone-subhead leading-5.5 text-text-secondary">{`Answers can change until ${due}.`}</p>}
          {online && <p className="ef-fresh mt-1">{`As of ${formatSchoolTime(readAt, { timeZone: zone })}`}</p>}
          <div className="mt-3 mb-4.5">
            <SegmentedControl
              aria-label="Show"
              value={show}
              onChange={(v) => setShow(v as Show)}
              tabs={[
                { id: 'all', label: `Everyone ${answeredCount + missingCount}` },
                { id: 'answered', label: `Answered ${answeredCount}` },
                { id: 'missing', label: `${closed ? 'Didn’t answer' : 'Not yet'} ${missingCount}` },
              ]}
            />
          </div>
          {groups.map((g) => (
            <section key={g.sectionId} aria-label={g.name} className="mb-5.5">
              <h2 className="mx-4 mt-0 mb-0 flex items-baseline gap-2 text-phone-footnote leading-4.5 font-semibold text-text-secondary">
                {g.name} <span className="font-normal">{show === 'missing' ? `${g.children.length} not yet` : `${g.done} of ${g.total} answered`}</span>
              </h2>
              <ul className="m-0 mt-2 grid list-none grid-cols-4 gap-x-1 gap-y-1.5 p-0 md:grid-cols-[repeat(auto-fill,minmax(84px,1fr))]">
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
        {show !== 'missing' && <Said questions={f.questions} answers={answered.rows} names={new Map(placed.groups.flatMap((g) => g.children.map((c) => [c.studentId, c.name] as const)))} />}
      </div>
      <Drawer open={!!open} onClose={() => setOpen(null)} title="A family’s answers" presentation="auto" closeLabel="Close">
        {open && (
          <>
            <div data-clarity-mask="true" className="mb-3.5 flex items-center gap-3.5">
              <Avatar decorative name={open.name} personKind="student" className="h-14 w-14" />
              <p className="m-0 text-lg leading-6 font-semibold">{open.name}</p>
            </div>
            <Family child={open} questions={f.questions} zone={zone} closed={closed} />
          </>
        )}
      </Drawer>
    </>,
  )
}

function Face({ child, lead, closed, onOpen }: { child: Child; lead: Question | undefined; closed: boolean; onOpen: () => void }) {
  const said = word(child, lead, closed)
  const missing = said.tone === 'missing'
  return (
    <button type="button" onClick={onOpen} aria-label={`${child.name}, ${said.text}`} data-clarity-mask="true" className="flex w-full flex-col items-center gap-0.5 rounded-xl border-0 bg-transparent px-0.5 py-1.5 text-text-primary">
      <span className={cn('rounded-full', said.tone === 'no' && 'shadow-[0_0_0_2px_rgb(var(--background-primary)),0_0_0_3.5px_rgb(var(--text-primary))]')}>
        <Avatar decorative name={child.name} personKind="student" className={cn('h-13 w-13', missing && 'opacity-40 outline-[1.5px] outline-offset-2 outline-text-tertiary outline-dashed')} />
      </span>
      <span className={cn('max-w-full truncate text-phone-footnote leading-4.5', missing && 'text-text-secondary')}>{child.name.split(' ')[0]}</span>
      <span className={cn('min-h-4 text-xs leading-4', said.tone === 'no' ? 'font-semibold text-text-primary' : 'text-text-secondary')}>{said.text}</span>
    </button>
  )
}

const BARS = ['bg-text-secondary', 'bg-text-tertiary opacity-60', 'bg-border-primary']
const question = 'm-0 mb-1 text-phone-subhead leading-5.5 font-semibold text-text-primary'
const summed = 'm-0 text-sm leading-5 text-text-secondary'

function Said({ questions, answers, names }: { questions: readonly Question[]; answers: readonly Answer[]; names: ReadonlyMap<string, string> }) {
  const [all, setAll] = useState<string | null>(null)
  const lead = headline(questions)
  const saidNo = lead ? answers.filter((a) => a.answers[lead.id] === false) : []
  const nameOf = (a: Answer) => names.get(a.studentId) ?? 'A student'
  // With no answers yet the panel says so under the first question alone.
  const shown = answers.length ? questions : questions.slice(0, 1)
  return (
    <aside aria-label="What they said" className="min-w-0">
      <h2 className="ef-display m-0 mb-2.5 text-lg leading-6.5 font-semibold text-text-primary">What they said</h2>
      {shown.map((q) => {
        const sum = tally(q, answers)
        const blank = sum.blank > 0 ? `${sum.blank} left it blank` : null
        // Said of a later question only when the answers bear it out: no family that said no answered it.
        const yesOnly = q !== lead && saidNo.length > 0 && saidNo.every((a) => a.answers[q.id] === undefined)
        return (
          <div key={q.id} className={cn(card, 'mb-2.5 px-4 py-3.5')}>
            <p className={question}>
              {q.label} {!q.required && <span className="text-phone-footnote font-normal text-text-tertiary">optional</span>}
            </p>
            {answers.length === 0 && <p className={summed}>No answers yet</p>}
            {answers.length > 0 && sum.kind === 'parts' && q.type === 'yes_no' && <p className={summed}>{[...sum.parts.map((p) => `${p.count} ${p.label}`), blank].filter(Boolean).join(' · ')}</p>}
            {sum.kind === 'parts' && q === lead && saidNo.length > 0 && (
              <ul data-clarity-mask="true" className="m-0 mt-2.5 flex list-none flex-wrap gap-x-3 gap-y-1.5 p-0">
                {saidNo.map((a) => (
                  <li key={a.studentId} className="inline-flex items-center gap-1.5 text-phone-footnote leading-4.5">
                    <Avatar decorative name={nameOf(a)} personKind="student" className="h-6 w-6" />
                    {nameOf(a)}
                  </li>
                ))}
              </ul>
            )}
            {answers.length > 0 && sum.kind === 'parts' && q.type === 'choice' && (
              <>
                <div aria-hidden="true" className="mt-2 mb-1.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-background-tertiary">
                  {sum.parts.map((p, i) => (
                    <i key={p.label} className={cn('block h-full', BARS[i % BARS.length])} style={{ flex: p.count }} />
                  ))}
                </div>
                <p className="m-0 mb-1.5 flex flex-wrap gap-x-3.5 gap-y-1 text-phone-footnote leading-4.5">
                  {sum.parts.map((p, i) => (
                    <span key={p.label} className="inline-flex items-center gap-1.5">
                      <i aria-hidden="true" className={cn('inline-block h-2.5 w-2.5 rounded-[3px]', BARS[i % BARS.length])} />
                      {`${p.count} ${p.label}`}
                    </span>
                  ))}
                </p>
                {(yesOnly || blank) && <p className={summed}>{[yesOnly ? 'Only families who said yes are counted.' : null, blank].filter(Boolean).join(' · ')}</p>}
              </>
            )}
            {answers.length > 0 && sum.kind === 'text' && (
              <>
                <p className={summed}>{`${sum.written.length} ${sum.written.length === 1 ? 'family' : 'families'} wrote something`}</p>
                {(all === q.id ? sum.written : sum.written.slice(0, 3)).map((w) => (
                  <div key={w.answer.studentId} data-clarity-mask="true" className="mt-2.5 flex items-start gap-2.5 border-t-[0.5px] border-separator pt-2.5">
                    <Avatar decorative name={nameOf(w.answer)} personKind="student" className="h-8 w-8 flex-none" />
                    <div className="min-w-0">
                      <b className="text-sm font-semibold text-text-primary">{nameOf(w.answer)}</b>
                      <p className="m-0 my-0.5 text-sm leading-5 break-words">{`“${w.text}”`}</p>
                      {w.answer.signature && <small className="block text-xs leading-4 text-text-secondary">{`Signed ${w.answer.signature.name}`}</small>}
                    </div>
                  </div>
                ))}
                {sum.written.length > 3 && all !== q.id && (
                  <a
                    href={`#${q.id}`}
                    className="mt-2.5 flex min-h-9 items-center justify-between text-sm leading-5.5 text-[rgb(var(--tint-ink))] no-underline"
                    onClick={(e) => {
                      e.preventDefault()
                      setAll(q.id)
                    }}
                  >
                    {`All ${sum.written.length} written answers`}
                    <ChevronRight aria-hidden="true" className="h-4.5 w-4.5" />
                  </a>
                )}
              </>
            )}
          </div>
        )
      })}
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
