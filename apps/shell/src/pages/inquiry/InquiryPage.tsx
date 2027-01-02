/**
 * A family asks a school for a place (design final-inquiries-public-form), at
 * /inquire/<token>. No sign-in and no app frame: the school's name and
 * crest, one form, and a slip of what was sent. Nothing typed is ever cleared by
 * a failed send, and only a 404 says the link no longer works.
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react'
import { useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Check, CircleAlert, Clock, Link as LinkIcon, Send, WifiOff } from 'lucide-react'
import { Button, ChoiceChips, PAPER, SchoolCrest, Skeleton, brandFromSchool, paperColors, useOnlineStatus, cn } from '@edforge/ui'
import { PlainInput, PlainTextarea, type PlainInputProps } from '@edforge/ui/forms'
import { openForm, send, type Outcome } from './api'
import { bodyOf, check, EMPTY, gradeName, problemsFor, RELATIONS, SPOKEN_COUNTS, type Draft, type Problems } from './model'
import './inquiry.css'

/** Full years old today, or null for an empty or impossible date. */
function ageOf(born: string): number | null {
  const at = new Date(`${born}T00:00:00`)
  if (!born || Number.isNaN(at.getTime())) return null
  const now = new Date()
  const years = now.getFullYear() - at.getFullYear() - (now < new Date(now.getFullYear(), at.getMonth(), at.getDate()) ? 1 : 0)
  return years >= 0 && years < 100 ? years : null
}

const clock = (at: Date) => at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

// The link gives no brand colour, so the crest and the slip take the paper's own ink.
const brandOf = (school: string) => brandFromSchool({ name: school }, '', { crest: 'shield' })

/** The page frame: the school's name over one column. A dead or unread link names no school. */
function Page({ school, children, className, ...rest }: { school?: string; children: ReactNode; className: string; 'aria-busy'?: boolean }) {
  return (
    <div className="pf">
      <header className="pf-bar">
        {school && (
          <span className="pf-bt">
            <SchoolCrest brand={brandOf(school)} size={32} label={`${school} logo`} />
            <span>{school}</span>
          </span>
        )}
      </header>
      <main id="main-content" className={cn('pf-page', className)} {...rest}>
        {children}
      </main>
    </div>
  )
}

export default function InquiryPage() {
  const { token } = useParams({ strict: false }) as { token?: string }
  const opened = useQuery({
    queryKey: ['public-inquiry', token],
    queryFn: () => openForm(token ?? ''),
    enabled: !!token,
    retry: 1,
    refetchOnWindowFocus: false,
    gcTime: 0,
  })
  const [gone, setGone] = useState(false)

  if (gone || opened.data?.kind === 'gone' || !token) {
    return (
      <Page className="pf-narrow">
        <div className="pf-gone">
          <div className="pf-circle" aria-hidden="true">
            <LinkIcon />
          </div>
          <h1 className="pf-h1">This link no longer works</h1>
          <p className="pf-lede">The school may have made a new one. Ask the school for its current inquiry link, or call the school office.</p>
        </div>
      </Page>
    )
  }
  if (!opened.data) {
    if (opened.isError) {
      return (
        <Page className="pf-narrow">
          <div className="pf-gone">
            <h1 className="pf-h1">Couldn’t open the form</h1>
            <p className="pf-lede">Check your connection and try again.</p>
            <Button variant="filled" onClick={() => void opened.refetch()} isLoading={opened.isFetching}>
              Try again
            </Button>
          </div>
        </Page>
      )
    }
    const bar = (width: string, height = 44) => <Skeleton className="mb-3.5 rounded-[10px]" style={{ width, height }} />
    return (
      <Page className="pf-narrow" aria-busy>
        <p className="pf-fine pf-opening">Opening the school’s inquiry form</p>
        {bar('70%', 34)}
        {bar('90%', 18)}
        <div className="h-4" />
        {bar('100%')}
        {bar('100%')}
        {bar('100%', 88)}
        {bar('100%')}
        {bar('100%')}
      </Page>
    )
  }
  return <Form token={token} school={opened.data.form.schoolName} grades={opened.data.form.grades} onGone={() => setGone(true)} />
}

interface FieldProps extends Omit<PlainInputProps, 'onChange' | 'value'> {
  label: string
  value: string
  onChange: (value: string) => void
  optional?: boolean
  error?: string
  hint?: string
  /** Quiet words at the end of the box. */
  after?: string
  /** Lines of a longer answer; absent for one line. */
  rows?: number
}

function Labelled({ id, label, optional }: { id: string; label: string; optional?: boolean }) {
  return (
    <label id={`${id}-label`} htmlFor={id} className="pf-lb">
      {label}
      {optional && (
        <>
          {' '}
          <span className="opt">· optional</span>
        </>
      )}
    </label>
  )
}

function Problem({ id, children }: { id: string; children: string }) {
  return (
    <span className="pf-err" id={id}>
      <CircleAlert aria-hidden="true" />
      {children}
    </span>
  )
}

function TextField({ label, value, onChange, optional, error, hint, after, rows, ...input }: FieldProps) {
  const id = useId()
  const describedBy = error || hint ? `${id}-more` : undefined
  return (
    <div className="pf-f">
      <Labelled id={id} label={label} optional={optional} />
      <div className={cn('pf-inp', rows && 'pf-ta', error && 'pf-bad')}>
        {rows ? (
          <PlainTextarea id={id} rows={rows} maxLength={input.maxLength} value={value} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <PlainInput id={id} autoComplete="off" {...input} value={value} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={(e) => onChange(e.target.value)} />
        )}
        {after && <span className="pf-ad">{after}</span>}
      </div>
      {error ? (
        <Problem id={`${id}-more`}>{error}</Problem>
      ) : hint ? (
        <span className="pf-hint" id={`${id}-more`}>
          {hint}
        </span>
      ) : null}
    </div>
  )
}

function Form({ token, school, grades, onGone }: { token: string; school: string; grades: string[]; onGone: () => void }) {
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [problems, setProblems] = useState<Problems>({})
  const [said, setSaid] = useState<Exclude<Outcome['kind'], 'sent' | 'gone' | 'invalid'> | null>(null)
  const [until, setUntil] = useState<number | null>(null)
  const [sending, setSending] = useState(false)
  const [sentAt, setSentAt] = useState<Date | null>(null)
  const since = useRef(Date.now())
  const formEl = useRef<HTMLDivElement>(null)
  const sendEl = useRef<HTMLDivElement>(null)
  const online = useOnlineStatus()
  const limited = said === 'limited'

  useEffect(() => {
    document.title = `Ask about a place · ${school}`
  }, [school])
  useEffect(() => {
    if (Object.keys(problems).length) formEl.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [problems])
  // The line that says why nothing was sent sits above the button: bring both into view.
  useEffect(() => {
    if (said || !online) sendEl.current?.scrollIntoView?.({ block: 'end' })
  }, [said, online])
  useEffect(() => {
    if (!until) return
    const timer = window.setTimeout(() => setSaid(null), until - Date.now())
    return () => window.clearTimeout(timer)
  }, [until])

  const set = (key: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }))

  const submit = async (e: SyntheticEvent) => {
    e.preventDefault()
    if (sending || limited || !online) return
    const wrong = check(draft)
    setProblems(wrong)
    setSaid(null)
    if (Object.keys(wrong).length) return
    setSending(true)
    const outcome = await send(token, bodyOf(draft, Date.now() - since.current))
    setSending(false)
    if (outcome.kind === 'sent') {
      setSentAt(new Date())
      window.scrollTo(0, 0)
    } else if (outcome.kind === 'gone') onGone()
    else if (outcome.kind === 'invalid') {
      const marked = problemsFor(outcome.fields)
      setProblems(marked)
      if (!Object.keys(marked).length) setSaid('failed')
    } else {
      if (outcome.kind === 'limited') setUntil(Date.now() + outcome.retryAfter * 1000)
      setSaid(outcome.kind)
    }
  }

  if (sentAt) {
    const rows = [
      ['Child', `${draft.givenName.trim()} ${draft.familyName.trim()}`],
      ['Grade', gradeName(draft.grade)],
      ['Asked by', draft.relation ? `${draft.name.trim()}, ${draft.relation.toLowerCase()}` : draft.name.trim()],
      ['Mobile', draft.phone.trim()],
      ['Sent', `${sentAt.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })} · ${clock(sentAt)}`],
    ]
    const brand = brandOf(school)
    const colors = paperColors(brand)
    return (
      <Page school={school} className="pf-narrow">
        <div className="pf-sent">
          <span className="pf-tick" aria-hidden="true">
            <Check />
          </span>
          <h1 className="pf-h1">Sent to {school}</h1>
          <p className="pf-lede">The school office calls you on {draft.phone.trim()}. Keep your phone near.</p>
          <figure
            className="sp-card pf-slip"
            data-clarity-mask="true"
            data-surface="light"
            aria-label="Your inquiry as the school received it"
            style={{ '--sp-brand': colors.fill, '--sp-on': colors.onFill, '--sp-paper': PAPER.paper, '--sp-text': PAPER.ink, '--sp-text-muted': PAPER.inkMuted } as CSSProperties}
          >
            <div className="sp-head" data-surface="dark">
              <SchoolCrest brand={brand} size={30} label={`${school} logo`} />
              <div className="sp-sch">
                <b>{school}</b>
                <small>Inquiry received</small>
              </div>
            </div>
            <div className="sp-body">
              <dl className="sp-fs">
                {rows.map(([name, value]) => (
                  <div key={name} className="sp-f">
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </figure>
          <p className="pf-again">
            Asking for another child too?{' '}
            <a
              href={window.location.pathname}
              onClick={(e) => {
                e.preventDefault()
                setDraft((d) => ({ ...d, givenName: '', familyName: '', dateOfBirth: '', grade: '', note: '' }))
                setSentAt(null)
                since.current = Date.now()
              }}
            >
              Ask for another child
            </a>
          </p>
        </div>
      </Page>
    )
  }

  const count = Object.keys(problems).length
  const age = ageOf(draft.dateOfBirth)
  const short = problems['guardian.phone'] && draft.phone.replace(/\D/g, '').length < 6
  return (
    <Page school={school} className="">
      <div className="pf-grid">
        <div className="min-w-0">
          <h1 className="pf-h1">Ask about a place</h1>
          <p className="pf-lede">Tell the school about your child. The office calls you back on your mobile.</p>
          {/* Not a <form> element: Enter is handled here, and the design check reads the choices as the page’s own. */}
          <div
            ref={formEl}
            role="form"
            aria-label="Your inquiry"
            data-clarity-mask="true"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.target instanceof HTMLInputElement) void submit(e)
            }}
          >
            <h2 className="pf-h2">Your child</h2>
            <div className="pf-two">
              <TextField label="Given name" maxLength={80} value={draft.givenName} onChange={set('givenName')} error={problems['child.givenName']} />
              <TextField label="Family name" maxLength={80} value={draft.familyName} onChange={set('familyName')} error={problems['child.familyName']} />
            </div>
            <TextField label="Date of birth" type="date" optional value={draft.dateOfBirth} onChange={set('dateOfBirth')} error={problems['child.dateOfBirth']} after={age === null ? undefined : `Age ${age}`} />
            <div className="pf-f">
              <span className="pf-lb">Grade</span>
              <ChoiceChips aria-label="Grade" className="pf-grades" options={grades.map((g) => ({ value: g, label: gradeName(g) }))} value={draft.grade} onChange={set('grade')} />
              {problems.gradeSought && <Problem id="pf-grade-problem">{problems.gradeSought}</Problem>}
            </div>
            <h2 className="pf-h2">You</h2>
            <TextField label="Your name" autoComplete="name" maxLength={120} value={draft.name} onChange={set('name')} error={problems['guardian.name']} />
            <TextField
              label="Mobile"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={24}
              value={draft.phone}
              onChange={set('phone')}
              error={short ? `That number is too short. ${problems['guardian.phone']}` : problems['guardian.phone']}
              hint="The office calls you on this number."
            />
            <div className="pf-f">
              <span className="pf-lb">
                You are the child’s <span className="opt">· optional</span>
              </span>
              <ChoiceChips aria-label="You are the child’s" className="pf-rel" options={RELATIONS.map((r) => ({ value: r, label: r }))} value={draft.relation} onChange={set('relation')} />
            </div>
            <TextField label="Email" type="email" inputMode="email" autoComplete="email" optional placeholder="name@example.com" maxLength={200} value={draft.email} onChange={set('email')} error={problems['guardian.email']} />
            <TextField label="Anything you’d like to ask" optional rows={2} maxLength={1000} value={draft.note} onChange={set('note')} error={problems.note} />
            <div aria-hidden="true" className="pf-trap">
              <PlainInput tabIndex={-1} autoComplete="off" aria-label="Website" value={draft.website} onChange={(e) => set('website')(e.target.value)} />
            </div>
            <div ref={sendEl} className="pf-send">
              {count > 0 && (
                <p role="alert" className="pf-line bad">
                  <CircleAlert aria-hidden="true" />
                  <span>{`${SPOKEN_COUNTS[count - 1] ?? count} ${count === 1 ? 'thing' : 'things'} to fix above. Everything else is kept.`}</span>
                </p>
              )}
              {limited && until && (
                <p role="alert" className="pf-line warn">
                  <Clock aria-hidden="true" />
                  <span>Too many inquiries have come from this connection in the last hour. Try again after {clock(new Date(until))}, or call the school office. What you wrote is kept.</span>
                </p>
              )}
              {said === 'failed' && (
                <p role="alert" className="pf-line bad">
                  <CircleAlert aria-hidden="true" />
                  <span>Couldn’t send. Check your connection and try again in a minute. What you wrote is kept.</span>
                </p>
              )}
              {!online && (
                <p role="status" className="pf-line">
                  <WifiOff aria-hidden="true" />
                  <span>No internet. What you wrote stays on this page; send it when you’re back online.</span>
                </p>
              )}
              <Button variant="filled" className="pf-btn" onClick={(e) => void submit(e)} isLoading={sending} aria-disabled={!online || limited || undefined}>
                <Send aria-hidden="true" />
                {said === 'failed' ? 'Try sending again' : 'Send to the school office'}
              </Button>
              <p className="pf-fine">Only the {school} office sees what you send.</p>
            </div>
          </div>
        </div>
        <aside className="pf-school">
          <SchoolCrest brand={brandOf(school)} size={64} label={`${school} logo`} />
          <p className="pf-sn2">{school}</p>
        </aside>
      </div>
    </Page>
  )
}
