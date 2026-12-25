/**
 * A family asks a school for a place (design final-inquiries-public-form), at
 * /public-inquiries/<token>. No sign-in and no app frame: the school's name and
 * crest, one form, and a slip of what was sent. Nothing typed is ever cleared by
 * a failed send, and only a 404 says the link no longer works.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, ChoiceChips, Door, DoorActions, DoorCrest, DoorLede, DoorTitle, SchoolCrest, Skeleton, brandFromSchool, useOnlineStatus } from '@edforge/ui'
import { Field, Input, Textarea } from '@edforge/ui/forms'
import { openForm, send, type Outcome } from './api'
import { bodyOf, check, EMPTY, gradeName, problemsFor, RELATIONS, type Draft, type Problems } from './model'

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
  const formEl = useRef<HTMLFormElement>(null)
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

  const submit = async (e: FormEvent) => {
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
  const text = (key: keyof Draft, path: string | null, label: string, props: { type?: string; autoComplete?: string; inputMode?: 'tel' | 'email'; hint?: string; maxLength?: number; optional?: boolean }) => (
    <Field label={label} optionalText={props.optional ? 'optional' : ''} error={path ? problems[path] : undefined} helperText={props.hint}>
      <Input type={props.type ?? 'text'} autoComplete={props.autoComplete ?? 'off'} inputMode={props.inputMode} maxLength={props.maxLength} value={draft[key]} onChange={(e) => set(key)(e.target.value)} />
    </Field>
  )

  return (
    <Door className="[&_header]:hidden" crest={crest} foot={`Only the ${school} office sees what you send.`}>
      <DoorTitle>Ask about a place</DoorTitle>
      <DoorLede>Tell the school about your child. The office calls you back on your mobile.</DoorLede>
      <form ref={formEl} noValidate onSubmit={(e) => void submit(e)} data-clarity-mask="true" className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold leading-6">Your child</h2>
        {text('givenName', 'child.givenName', 'Given name', { maxLength: 80 })}
        {text('familyName', 'child.familyName', 'Family name', { maxLength: 80 })}
        {text('dateOfBirth', 'child.dateOfBirth', 'Date of birth', { type: 'date', optional: true })}
        <Field label="Grade" optionalText="" error={problems.gradeSought}>
          <ChoiceChips aria-label="Grade" options={grades.map((g) => ({ value: g, label: gradeName(g) }))} value={draft.grade} onChange={set('grade')} />
        </Field>
        <h2 className="m-0 mt-2 text-lg font-semibold leading-6">You</h2>
        {text('name', 'guardian.name', 'Your name', { autoComplete: 'name', maxLength: 120 })}
        {text('phone', 'guardian.phone', 'Mobile', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', maxLength: 24, hint: 'The office calls you on this number.' })}
        <Field label="You are the child’s">
          <ChoiceChips aria-label="You are the child’s" options={RELATIONS.map((r) => ({ value: r, label: r }))} value={draft.relation} onChange={set('relation')} />
        </Field>
        {text('email', 'guardian.email', 'Email', { type: 'email', inputMode: 'email', autoComplete: 'email', optional: true, maxLength: 200 })}
        <Field label="Anything you’d like to ask" error={problems.note}>
          <Textarea rows={3} maxLength={1000} value={draft.note} onChange={(e) => set('note')(e.target.value)} />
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
          <Button type="submit" variant="filled" isLoading={sending} disabled={!online}>
            {said === 'failed' ? 'Try sending again' : 'Send to the school office'}
          </Button>
        </DoorActions>
      </form>
    </Door>
  )
}
