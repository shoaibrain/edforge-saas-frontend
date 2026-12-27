/**
 * A family asks a school for a place (design final-inquiries-public-form), at
 * /inquire/<token>. No sign-in and no app frame: the school's name and
 * crest, one form, and a slip of what was sent. Nothing typed is ever cleared by
 * a failed send, and only a 404 says the link no longer works.
 */
import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, ChoiceChips, Door, DoorActions, DoorCrest, DoorLede, DoorTitle, SchoolCrest, Skeleton, brandFromSchool, useOnlineStatus, cn } from '@edforge/ui'
import { Field, Input, Textarea } from '@edforge/ui/forms'
import { openForm, send, type Outcome } from './api'
import { bodyOf, check, EMPTY, gradeName, problemsFor, RELATIONS, type Draft, type Problems } from './model'

const CHOICES =
  'gap-2 [&_.ef-chip]:min-h-11 [&_.ef-chip]:justify-center [&_.ef-chip]:rounded-xl [&_.ef-chip]:border [&_.ef-chip]:border-[rgb(var(--border-primary))] [&_.ef-chip]:bg-background-secondary [&_.ef-chip]:px-3 [&_.ef-chip]:text-sm [&_.ef-chip]:text-text-primary [&_.ef-chip[aria-checked=true]]:border-[rgb(var(--tint-ink))] [&_.ef-chip[aria-checked=true]]:bg-[rgb(var(--tint-soft))] [&_.ef-chip[aria-checked=true]]:font-semibold [&_.ef-chip[aria-checked=true]]:text-[rgb(var(--tint-ink))]'

/** Full years old today, or null for an empty or impossible date. */
function ageOf(born: string): number | null {
  const at = new Date(`${born}T00:00:00`)
  if (!born || Number.isNaN(at.getTime())) return null
  const now = new Date()
  const years = now.getFullYear() - at.getFullYear() - (now < new Date(now.getFullYear(), at.getMonth(), at.getDate()) ? 1 : 0)
  return years >= 0 && years < 100 ? years : null
}

const clock = (at: Date) => at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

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
      <Door className="[&_header]:hidden">
        <DoorTitle>This link no longer works</DoorTitle>
        <DoorLede>The school may have made a new one. Ask the school for its current inquiry link, or call the school office.</DoorLede>
      </Door>
    )
  }
  if (!opened.data) {
    return opened.isError ? (
      <Door className="[&_header]:hidden">
        <DoorTitle>Couldn’t open the form</DoorTitle>
        <DoorLede>Check your connection and try again.</DoorLede>
        <DoorActions>
          <Button variant="filled" onClick={() => void opened.refetch()} isLoading={opened.isFetching}>
            Try again
          </Button>
        </DoorActions>
      </Door>
    ) : (
      <Door className="[&_header]:hidden">
        <div aria-busy="true" aria-label="Opening the school’s inquiry form" className="flex flex-col gap-4">
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      </Door>
    )
  }
  return <Form token={token} school={opened.data.form.schoolName} grades={opened.data.form.grades} onGone={() => setGone(true)} />
}

function Form({ token, school, grades, onGone }: { token: string; school: string; grades: string[]; onGone: () => void }) {
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [problems, setProblems] = useState<Problems>({})
  const [said, setSaid] = useState<Exclude<Outcome['kind'], 'sent' | 'gone' | 'invalid'> | null>(null)
  const [again, setAgain] = useState('')
  const [sending, setSending] = useState(false)
  const [sentAt, setSentAt] = useState<Date | null>(null)
  const since = useRef(Date.now())
  const formEl = useRef<HTMLDivElement>(null)
  const online = useOnlineStatus()

  useEffect(() => {
    document.title = `Ask about a place · ${school}`
  }, [school])
  useEffect(() => {
    if (Object.keys(problems).length) formEl.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [problems])

  const set = (key: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }))
  // The link gives no brand colour, so the crest takes the paper's own ink.
  const crest = <DoorCrest name={school} crest={<SchoolCrest brand={brandFromSchool({ name: school }, '', { crest: 'shield' })} size={40} label={`${school} logo`} />} />

  const brand = brandFromSchool({ name: school }, '', { crest: 'shield' })

  const submit = async (e: SyntheticEvent) => {
    e.preventDefault()
    const wrong = check(draft)
    setProblems(wrong)
    setSaid(null)
    if (Object.keys(wrong).length || sending || !online) return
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
      if (outcome.kind === 'limited') setAgain(clock(new Date(Date.now() + outcome.retryAfter * 1000)))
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
    return (
      <Door className="[&_header]:hidden" crest={crest}>
        <DoorTitle>Sent to {school}</DoorTitle>
        <DoorLede>The school office calls you on {draft.phone.trim()}. Keep your phone near.</DoorLede>
        <dl data-clarity-mask="true" aria-label="Your inquiry as the school received it" className="m-0 divide-y-[0.5px] divide-separator rounded-2xl border-[0.5px] border-separator bg-background-secondary px-4">
          {rows.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-4 py-2.5 text-sm leading-5">
              <dt className="text-text-secondary">{name}</dt>
              <dd className="m-0 text-right font-semibold text-text-primary">{value}</dd>
            </div>
          ))}
        </dl>
        <DoorActions>
          <Button
            variant="plain"
            onClick={() => {
              setDraft((d) => ({ ...d, givenName: '', familyName: '', dateOfBirth: '', grade: '', note: '' }))
              setSentAt(null)
              since.current = Date.now()
            }}
          >
            Ask for another child
          </Button>
        </DoorActions>
      </Door>
    )
  }

  const count = Object.keys(problems).length
  const text = (key: keyof Draft, path: string | null, label: string, props: { type?: string; autoComplete?: string; inputMode?: 'tel' | 'email'; hint?: string; maxLength?: number; optional?: boolean; placeholder?: string }) => (
    <Field label={label} optionalText={props.optional ? '· optional' : ''} error={path ? problems[path] : undefined} helperText={props.hint}>
      <Input type={props.type ?? 'text'} autoComplete={props.autoComplete ?? 'off'} inputMode={props.inputMode} maxLength={props.maxLength} placeholder={props.placeholder} value={draft[key]} onChange={(e) => set(key)(e.target.value)} />
    </Field>
  )

  return (
    <Door className="[&_header]:hidden [&>div]:px-0 [&>div]:pt-0 [&_main]:m-0 [&_main]:max-w-none [&_main]:py-0 phone:[&_main]:pt-0">
      <div className="flex min-h-15 items-center gap-2.5 px-7 py-2 phone:min-h-13 phone:px-4 phone:py-1.5">
        <SchoolCrest brand={brand} size={30} label={`${school} logo`} />
        <b className="text-base font-semibold leading-5.5 text-text-primary">{school}</b>
      </div>
      <div className="mx-auto grid w-full max-w-260 grid-cols-[minmax(0,35rem)_minmax(0,18.75rem)] items-start justify-center gap-14 px-8 pt-6 pb-16 md:touch:grid-cols-[minmax(0,1fr)_minmax(0,17.5rem)] md:touch:gap-9 md:touch:px-7 md:touch:pt-5 phone:flex phone:flex-col phone:gap-0 phone:px-4 phone:pt-2 phone:pb-12">
      <div className="min-w-0 phone:w-full">
      <DoorTitle>Ask about a place</DoorTitle>
      <DoorLede>Tell the school about your child. The office calls you back on your mobile.</DoorLede>
      {/* Not a <form> element: Enter is handled here, and the design check reads the choices as the page’s own. */}
      <div
        ref={formEl}
        role="form"
        aria-label="Your inquiry"
        data-clarity-mask="true"
        className="flex flex-col gap-4"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement) void submit(e)
        }}
      >
        <h2 className="ef-display m-0 mt-2 text-lg font-semibold leading-6.5">Your child</h2>
        <div className="grid grid-cols-2 gap-3">
          {text('givenName', 'child.givenName', 'Given name', { maxLength: 80 })}
          {text('familyName', 'child.familyName', 'Family name', { maxLength: 80 })}
        </div>
        <div className="relative">
          {text('dateOfBirth', 'child.dateOfBirth', 'Date of birth', { type: 'date', optional: true })}
          {ageOf(draft.dateOfBirth) !== null && <span className="pointer-events-none absolute right-10 bottom-2.5 text-sm leading-5.5 text-text-secondary">Age {ageOf(draft.dateOfBirth)}</span>}
        </div>
        <Field label="Grade" optionalText="" error={problems.gradeSought}>
          <ChoiceChips aria-label="Grade" className={cn(CHOICES, 'grid grid-cols-4')} options={grades.map((g) => ({ value: g, label: gradeName(g) }))} value={draft.grade} onChange={set('grade')} />
        </Field>
        <h2 className="ef-display m-0 mt-2 text-lg font-semibold leading-6.5">You</h2>
        {text('name', 'guardian.name', 'Your name', { autoComplete: 'name', maxLength: 120 })}
        {text('phone', 'guardian.phone', 'Mobile', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', maxLength: 24, hint: 'The office calls you on this number.' })}
        <Field label="You are the child’s" optionalText="· optional">
          <ChoiceChips aria-label="You are the child’s" className={CHOICES} options={RELATIONS.map((r) => ({ value: r, label: r }))} value={draft.relation} onChange={set('relation')} />
        </Field>
        {text('email', 'guardian.email', 'Email', { type: 'email', inputMode: 'email', autoComplete: 'email', optional: true, placeholder: 'name@example.com', maxLength: 200 })}
        <Field label="Anything you’d like to ask" optionalText="· optional" error={problems.note}>
          {/* The box is the wrapper, as on the fields above. */}
          <div className="rounded-[var(--radius-sm)] border border-[rgb(var(--border-primary))] bg-background-secondary focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-[rgb(var(--tint))]">
            <Textarea rows={3} maxLength={1000} className="border-0 bg-transparent focus:outline-none" value={draft.note} onChange={(e) => set('note')(e.target.value)} />
          </div>
        </Field>
        <div aria-hidden="true" className="sr-only">
          <label>
            Website
            <Input tabIndex={-1} autoComplete="off" value={draft.website} onChange={(e) => set('website')(e.target.value)} />
          </label>
        </div>
        {count > 0 && (
          <p role="alert" className="m-0 text-sm leading-5 text-[rgb(var(--state-danger-fg))]">
            {count === 1 ? 'One thing' : `${count} things`} to fix above. Everything else is kept.
          </p>
        )}
        {said === 'limited' && (
          <p role="alert" className="m-0 text-sm leading-5">
            Too many inquiries have come from this connection in the last hour. Try again after {again}, or call the school office. What you wrote is kept.
          </p>
        )}
        {said === 'failed' && (
          <p role="alert" className="m-0 text-sm leading-5 text-[rgb(var(--state-danger-fg))]">
            Couldn’t send. Check your connection and try again in a minute. What you wrote is kept.
          </p>
        )}
        {!online && (
          <p role="status" className="m-0 text-sm leading-5">
            No internet. What you wrote stays on this page; send it when you’re back online.
          </p>
        )}
        <DoorActions>
          <Button variant="filled" onClick={(e) => void submit(e)} isLoading={sending} disabled={!online}>
            {said === 'failed' ? 'Try sending again' : 'Send to the school office'}
          </Button>
        </DoorActions>
        <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary phone:text-center">Only the {school} office sees what you send.</p>
      </div>
      </div>
      <aside className="rounded-2xl bg-background-secondary p-6 shadow-[var(--shadow-raised)] phone:hidden">
        <SchoolCrest brand={brand} size={64} label={`${school} logo`} />
        <p className="ef-display mt-4 mb-0 text-xl font-semibold leading-7 text-text-primary">{school}</p>
      </aside>
      </div>
    </Door>
  )
}
