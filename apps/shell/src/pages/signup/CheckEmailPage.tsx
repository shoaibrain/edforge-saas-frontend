/**
 * Confirm the email and make the school (design onboarding/start/check-email.html).
 * `Waiting` waits for the link; `Verify` is the link itself.
 * Name and password on this page, and "Ask to be added", wait on the server.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Door, DoorActions, DoorField, DoorLede, DoorTitle, showHigToast } from '@edforge/ui'
import { FirstPage } from './FirstPage'
import { Said } from './Said'
import { useCaptcha } from './captcha'
import { keepAsked, readAsked, resendLink, sendSignup, SignupFailure, verifyLink, type SignupStatus } from './signup-api'
import { schoolOr, triedAgainAfter } from './words'

const RESEND_WAIT = 60
const POLL_MS = 5000

function Shell({ school, foot, children }: { school?: string; foot?: ReactNode; children: ReactNode }) {
  return (
    // The drawing leaves the school's page off a phone here.
    <Door side={school === undefined ? undefined : <FirstPage name={school} />} sideOn="made" foot={foot} className="phone:[&_[data-door-side]]:hidden">
      {/* One gap above the buttons on a phone, not two. */}
      <div className="contents [--door-act:0px]">{children}</div>
    </Door>
  )
}

/** A failed send, said above the button. */
function SendSaid({ failure }: { failure: SignupFailure | null }) {
  if (!failure) return null
  if (failure.code === 'RATE_LIMITED') return <Said title="Too many tries from this connection">{triedAgainAfter(failure.retryAfterSeconds)}</Said>
  if (failure.code === 'OFFLINE') return <Said title="You’re offline">Send it when the connection is back.</Said>
  return <Said title="That didn’t go through">{failure.message || 'Nothing is lost; try once more.'}</Said>
}

const asFailure = (e: unknown) => (e instanceof SignupFailure ? e : new SignupFailure('INTERNAL', ''))

export function Waiting() {
  const navigate = useNavigate()
  const captcha = useCaptcha()
  const [asked, setAsked] = useState(readAsked)
  const [changing, setChanging] = useState(false)
  const [email, setEmail] = useState(asked?.email ?? '')
  const [wait, setWait] = useState(0)
  const [failure, setFailure] = useState<SignupFailure | null>(null)

  useEffect(() => {
    if (!asked) void navigate({ to: '/signup', replace: true, search: {} as never })
  }, [asked, navigate])

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  if (!asked) return null

  async function again() {
    if (wait > 0 || !asked) return
    setFailure(null)
    try {
      await resendLink(asked.email, captcha.take())
      setWait(RESEND_WAIT)
      showHigToast({ message: `Sent again at ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` })
    } catch (e) {
      setFailure(asFailure(e))
    }
  }

  async function elsewhere() {
    if (!asked || !/.@.+\../.test(email)) return
    setFailure(null)
    try {
      const next = { schoolName: asked.schoolName, email: email.trim() }
      await sendSignup(next.schoolName, next.email, captcha.take())
      keepAsked(next)
      setAsked(next)
      setChanging(false)
    } catch (e) {
      setFailure(asFailure(e))
    }
  }

  if (changing) {
    return (
      <Shell school={asked.schoolName}>
        <DoorTitle>Send it somewhere else</DoorTitle>
        <DoorLede>The first link stops working when a new one goes out.</DoorLede>
        <DoorField label="Your email" type="email" autoComplete="email" value={email} onChange={setEmail} />
        <div ref={captcha.box} />
        <SendSaid failure={failure} />
        <DoorActions>
          <button type="button" className="ef-btn filled" onClick={() => void elsewhere()}>
            Send the link
          </button>
          <button type="button" className="ef-btn plain" onClick={() => setChanging(false)}>
            Cancel
          </button>
        </DoorActions>
      </Shell>
    )
  }

  return (
    <Shell
      school={asked.schoolName}
      foot={
        <>
          Nothing after two minutes? Look in Spam, or{' '}
          <a
            className="inline-block min-h-6 leading-6 font-semibold text-[rgb(var(--tint-ink))]"
            href="#change-email"
            onClick={(e) => {
              e.preventDefault()
              setChanging(true)
            }}
          >
            change the email
          </a>
          .
        </>
      }
    >
      <DoorTitle>Open the link in your email</DoorTitle>
      <DoorLede>
        It went to <b>{asked.email}</b>. The subject is “Confirm {asked.schoolName}”, and it works for 24 hours.
      </DoorLede>
      <div ref={captcha.box} />
      <SendSaid failure={failure} />
      <DoorActions>
        <button type="button" className="ef-btn filled" onClick={() => window.location.assign('mailto:')}>
          Open your email
        </button>
        <button type="button" className="ef-btn plain" aria-disabled={wait > 0 || undefined} onClick={() => void again()}>
          {wait > 0 ? `Send again in ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` : 'Send again'}
        </button>
      </DoorActions>
    </Shell>
  )
}

type Answer = { status: SignupStatus } | { failure: SignupFailure } | null

export function Verify() {
  const navigate = useNavigate()
  const [asked] = useState(readAsked)
  const [link] = useState(() => {
    const q = new URLSearchParams(window.location.search)
    return { id: q.get('id') ?? '', token: q.get('token') ?? '' }
  })
  const [answer, setAnswer] = useState<Answer>(null)
  const [failure, setFailure] = useState<SignupFailure | null>(null)
  const captcha = useCaptcha()
  const alive = useRef(true)

  const ask = useCallback(async () => {
    try {
      const { status } = await verifyLink(link.id, link.token)
      if (alive.current) setAnswer({ status })
    } catch (e) {
      if (alive.current) setAnswer({ failure: asFailure(e) })
    }
  }, [link])

  useEffect(() => {
    alive.current = true
    void ask()
    return () => {
      alive.current = false
    }
  }, [ask])

  // While the school is being made, the same link says how far it got.
  useEffect(() => {
    if (!answer || !('status' in answer) || answer.status !== 'approved') return
    const t = setTimeout(() => void ask(), POLL_MS)
    return () => clearTimeout(t)
  }, [answer, ask])

  const name = asked?.schoolName
  const signIn = () => void navigate({ to: '/login' })
  const startOver = () => void navigate({ to: '/signup', search: {} as never })
  // After its 24 hours a resend may send nothing, so a run-out link signs up again.
  async function newLink() {
    if (!asked) return startOver()
    setFailure(null)
    try {
      await sendSignup(asked.schoolName, asked.email, captcha.take())
      await navigate({ to: '/signup', search: { sent: true } as never })
    } catch (e) {
      setFailure(asFailure(e))
    }
  }
  const action = (label: string, onClick: () => void) => (
    <DoorActions>
      <button type="button" className="ef-btn filled" onClick={onClick}>
        {label}
      </button>
    </DoorActions>
  )

  if (!answer) {
    return (
      <Shell school={name ?? ''}>
        <p role="status" className="text-[rgb(var(--text-secondary))]">
          <span className="ef-spin" aria-hidden="true" /> Checking the link
        </p>
      </Shell>
    )
  }

  if ('failure' in answer) {
    const code = answer.failure.code
    if (code === 'EXPIRED' || code === 'INVALID_TOKEN') {
      return (
        <Shell school={name ?? ''}>
          <DoorTitle>{code === 'EXPIRED' ? 'This link has run out' : 'This link doesn’t work'}</DoorTitle>
          <DoorLede>{code === 'EXPIRED' ? 'Links work for 24 hours. Send a new one and open it from your email.' : 'Open the newest link in your email, or start again.'}</DoorLede>
          <div ref={captcha.box} />
          <SendSaid failure={failure} />
          {action('Send a new link', () => void newLink())}
        </Shell>
      )
    }
    if (code === 'SCHOOL_TAKEN') {
      return (
        <Shell>
          <DoorTitle>{`${name || 'This school'} is already on EdForge`}</DoorTitle>
          <DoorLede>Your email is confirmed, so you can ask the person who runs it to add you. They choose what you see.</DoorLede>
          {action('It’s a different school', startOver)}
        </Shell>
      )
    }
    if (code === 'AT_CAPACITY') return <Placed school={name} />
    return (
      <Shell school={name ?? ''}>
        <DoorTitle>That didn’t go through</DoorTitle>
        <DoorLede>{code === 'OFFLINE' ? 'You’re offline. Try again when the connection is back.' : 'Nothing is lost; try once more.'}</DoorLede>
        {action('Try again', () => {
          setAnswer(null)
          void ask()
        })}
      </Shell>
    )
  }

  switch (answer.status) {
    case 'approved':
    case 'pending_verify':
      return (
        <Shell school={name ?? ''}>
          <DoorTitle>{`Making a place for ${schoolOr(name)}`}</DoorTitle>
          <DoorLede>
            <span role="status">About a minute. Close this page if you like; an email comes when it’s ready.</span>
          </DoorLede>
          <span className="ef-meter block w-full" role="progressbar" aria-label={`Making a place for ${schoolOr(name)}`}>
            <i className="block w-3/5" />
          </span>
        </Shell>
      )
    case 'provisioned':
      return (
        <Shell school={name ?? ''}>
          <DoorTitle>{name ? `${name} is ready` : 'Your school is ready'}</DoorTitle>
          <DoorLede>A sign-in email is on its way to you.</DoorLede>
          {action('Sign in', signIn)}
        </Shell>
      )
    case 'pending_approval':
      return <Placed school={name} />
    default:
      return (
        <Shell school={name ?? ''}>
          <DoorTitle>That didn’t go through</DoorTitle>
          <DoorLede>{`${name || 'Your school'} could not be opened yet. Nothing is lost.`}</DoorLede>
        </Shell>
      )
  }
}

function Placed({ school }: { school?: string }) {
  return (
    <Shell school={school ?? ''}>
      <DoorTitle>Your place is saved</DoorTitle>
      <DoorLede>An email comes when you can open your school.</DoorLede>
    </Shell>
  )
}
