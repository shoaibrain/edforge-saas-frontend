/**
 * The sign-up place, `/signup`: the form, the wait for the email (`?sent`), and
 * the link from that email (`?id&token`). One address, as the design draws one
 * place with steps.
 */
import { useLocation } from '@tanstack/react-router'
import { Verify, Waiting } from './CheckEmailPage'
import SignUpForm from './SignUpPage'

export default function SignUpRoute() {
  const search = useLocation().search as Record<string, unknown>
  if ('token' in search) return <Verify />
  if ('sent' in search) return <Waiting />
  return <SignUpForm />
}
