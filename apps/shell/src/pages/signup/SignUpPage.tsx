/**
 * Sign up a school (design onboarding/start/sign-up.html): the school's name
 * and an email, nothing else. The answer is the same whether or not the school
 * or the address is already known.
 */
import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Door, DoorActions, DoorField, DoorLede, DoorTitle } from '@edforge/ui'
import { FirstPage } from './FirstPage'
import { Said } from './Said'
import { useCaptcha } from './captcha'
import { keepAsked, sendSignup, SignupFailure } from './signup-api'
import { triedAgainAfter } from './words'

const TERMS_URL: string = import.meta.env.PUBLIC_TERMS_URL || '/terms'
const DATA_URL: string = import.meta.env.PUBLIC_SCHOOL_DATA_URL || '/privacy'

function watchOnline(changed: () => void) {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

export default function SignUpPage() {
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine)
  const navigate = useNavigate()
  const captcha = useCaptcha()
  const [schoolName, setSchoolName] = useState('')
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<SignupFailure | null>(null)

  const full = failure?.code === 'AT_CAPACITY'
  const ready = schoolName.trim().length > 2 && /.@.+\../.test(email) && online && failure?.code !== 'RATE_LIMITED'
  const said = online ? failure : new SignupFailure('OFFLINE', '')
  const typed = (set: (v: string) => void) => (v: string) => {
    set(v)
    setFailure(null)
  }
  const signIn = () => void navigate({ to: '/login' })
  const link = 'inline-block min-h-6 leading-6 font-semibold text-[rgb(var(--tint-ink))]'

  // A link, as drawn; the router takes the press so the app isn't reloaded.
  const signInLink = (
    <a
      className={link}
      href="/login"
      onClick={(e) => {
        e.preventDefault()
        signIn()
      }}
    >
      Sign in
    </a>
  )

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready || sending) return
    setSending(true)
    setFailure(null)
    try {
      const asked = { schoolName: schoolName.trim(), email: email.trim() }
      await sendSignup(asked.schoolName, asked.email, captcha.take())
      keepAsked(asked)
      await navigate({ to: '/signup', search: { sent: true } as never })
    } catch (err) {
      setFailure(err instanceof SignupFailure ? err : new SignupFailure('INTERNAL', ''))
    } finally {
      setSending(false)
    }
  }

  return (
    <Door
      headerEnd={signInLink}
      side={<FirstPage name={schoolName} />}
      sideOn="made"
      foot={
        <>
          <span className="hidden phone:contents">
            Already have a login? {signInLink}
            <br />
          </span>
          By sending, you agree to the{' '}
          <a className={link} href={TERMS_URL}>
            terms
          </a>{' '}
          and how EdForge{' '}
          <a className={link} href={DATA_URL}>
            keeps school data
          </a>
          .
        </>
      }
    >
      <DoorTitle>Start with your school’s name</DoorTitle>
      <DoorLede>Then set it up from the files and papers the school already has.</DoorLede>
      <form className="contents [--door-act:0px]" onSubmit={(e) => void submit(e)} noValidate>
        <DoorField label="School name" autoComplete="organization" placeholder="Your school’s full name" value={schoolName} onChange={typed(setSchoolName)} />
        <DoorField
          label="Your email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          hint="A link comes here. It’s also how you sign in."
          value={email}
          onChange={typed(setEmail)}
        />
        <div ref={captcha.box} />
        {said ? <SignUpSaid failure={said} /> : null}
        <DoorActions>
          {full ? (
            <button type="button" className="ef-btn bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]" onClick={signIn}>
              Done
            </button>
          ) : (
            <button type="submit" className="ef-btn filled" aria-disabled={!ready || sending || undefined}>
              {sending ? <span className="ef-spin" aria-hidden="true" /> : null}
              {sending ? 'Sending the link' : 'Send me the link'}
            </button>
          )}
        </DoorActions>
      </form>
    </Door>
  )
}

function SignUpSaid({ failure }: { failure: SignupFailure }) {
  switch (failure.code) {
    case 'RATE_LIMITED':
      return <Said title="Too many tries from this connection">{`${triedAgainAfter(failure.retryAfterSeconds)} What you typed is still here.`}</Said>
    case 'AT_CAPACITY':
      return <Said title="Your place is saved">An email comes when you can open your school. What you typed is kept.</Said>
    case 'OFFLINE':
      return <Said title="You’re offline">What you typed stays here. Send it when the connection is back.</Said>
    case 'INVALID':
      return <Said title="Check what you typed">{failure.message}</Said>
    default:
      return <Said title="That didn’t go through">Nothing is lost; try once more.</Said>
  }
}
