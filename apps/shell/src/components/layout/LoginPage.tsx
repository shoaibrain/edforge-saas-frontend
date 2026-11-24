/**
 * Login Page
 *
 * Embedded Cognito sign-in (no hosted-UI redirect) on the "school town" scene.
 * The card's logo is a crayon drawing that colors itself in as the form is
 * completed: a valid email colors the base bar, a password the middle bar,
 * and signing in the stem. See docs/design-system/prototypes/sign-in.html.
 *
 * Flows: sign in → /home; NEW_PASSWORD_REQUIRED → set a new password (Cognito
 * policy shown as rule chips) → /home; Cognito errors map to friendly copy.
 *
 * Fields use @edforge/forms (React Hook Form + Zod). Email validation is the
 * shared `isValidEmail` from @edforge/auth, so `a@b` or `name@school` is
 * caught here instead of surfacing as "Incorrect email or password".
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useReducedMotion } from 'framer-motion'
import { AlertCircle } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@edforge/ui'
import { FormProvider, TextField, useForm, useWatch, zodResolver } from '@edforge/forms'
import { completeNewPassword, isValidEmail, normalizeEmail, SESSION_REVOKED_REASON, signInDirect } from '@edforge/auth'
import { useTranslation } from '@edforge/i18n'
import { toast } from 'sonner'
import { useAuthStore } from '../../stores/auth.store'
import { PASSWORD_RULES, passwordMeetsPolicy } from '../../lib/auth/password-policy'
import { isCognitoError, signInErrorMessage } from '../../lib/auth/sign-in-errors'
import { AuthLayout } from '../auth/AuthLayout'
import { BusyLabel, PasswordToggle } from '../auth/AuthControls'
import { CrayonLogo } from '../auth/sign-in/CrayonLogo'
import type { CrayonMode } from '../auth/sign-in/crayonLogoEngine'

type View = 'signin' | 'new-password' | 'done'

interface SignInValues {
  email: string
  password: string
}

interface NewPasswordValues {
  newPassword: string
  confirmPassword: string
}

const ACCESS_REQUEST_HREF = 'mailto:shoaib@edforge.app?subject=EdForge%20Access%20Request'

export function LoginPage() {
  const isStoreAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const navigate = useNavigate()
  const { t, i18n } = useTranslation('auth')
  const reducedMotion = Boolean(useReducedMotion())

  const [view, setView] = useState<View>('signin')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shakeSignal, setShakeSignal] = useState(0)
  const [showPassword, setShowPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('reason') === SESSION_REVOKED_REASON) {
      toast.info(t('session.revoked'), { id: 'session-revoked' })
    }
  }, [t])

  // Redirect if already authenticated (also completes a successful sign-in).
  useEffect(() => {
    if (isStoreAuthenticated) navigate({ to: '/home', replace: true })
  }, [isStoreAuthenticated, navigate])

  // ---------- forms ----------
  const signInSchema = useMemo(
    () =>
      z.object({
        email: z.string().superRefine((value, ctx) => {
          const email = normalizeEmail(value)
          if (!email) ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('emailRequired', 'Enter your email address.') })
          else if (!isValidEmail(email)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('invalidEmail', 'Enter a valid email address, like name@school.edu.') })
        }),
        password: z.string().min(1, t('passwordRequired', 'Enter your password.')),
      }),
    [t],
  )
  const newPasswordSchema = useMemo(
    () =>
      z
        .object({
          newPassword: z.string().refine(passwordMeetsPolicy, t('invalidPasswordPolicy', 'New password does not meet requirements.')),
          confirmPassword: z.string(),
        })
        .refine((v) => v.newPassword === v.confirmPassword, {
          path: ['confirmPassword'],
          message: t('passwordsDoNotMatch', 'Passwords do not match.'),
        }),
    [t],
  )

  const signInForm = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  })
  const newPasswordForm = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    mode: 'onTouched',
    defaultValues: { newPassword: '', confirmPassword: '' },
  })

  const emailValue = useWatch({ control: signInForm.control, name: 'email' }) ?? ''
  const passwordValue = useWatch({ control: signInForm.control, name: 'password' }) ?? ''
  const newPasswordValue = useWatch({ control: newPasswordForm.control, name: 'newPassword' }) ?? ''
  const confirmValue = useWatch({ control: newPasswordForm.control, name: 'confirmPassword' }) ?? ''

  // Re-run validation on errored fields so their messages follow a language switch.
  useEffect(() => {
    const signInErrors = Object.keys(signInForm.formState.errors) as Array<keyof SignInValues>
    if (signInErrors.length) void signInForm.trigger(signInErrors)
    const newPasswordErrors = Object.keys(newPasswordForm.formState.errors) as Array<keyof NewPasswordValues>
    if (newPasswordErrors.length) void newPasswordForm.trigger(newPasswordErrors)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on language change
  }, [i18n.language])

  // ---------- flows ----------
  const fail = useCallback((message: string) => {
    setError(message)
    setSubmitting(false)
    setShakeSignal((n) => n + 1)
  }, [])

  const finishSignIn = useCallback(async () => {
    setView('done')
    try {
      await useAuthStore.getState().initializeAuth()
      navigate({ to: '/home', replace: true })
    } catch (err) {
      console.error('Sign-in succeeded but the session could not be loaded', err)
      setView('signin')
      fail(t('signInGenericError', 'We couldn’t sign you in. Please try again.'))
    }
  }, [fail, navigate, t])

  const handleSignIn = signInForm.handleSubmit(async ({ email, password }) => {
    setError(null)
    setSubmitting(true)
    // Clear the session-invalidation flag so auth can proceed.
    sessionStorage.removeItem('edforge-session-invalidated')

    try {
      const result = await signInDirect(normalizeEmail(email), password)
      if (result.isSignedIn) {
        await finishSignIn()
      } else if (result.nextStep?.signInStep === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') {
        setSubmitting(false)
        setView('new-password')
      } else {
        fail(t('authFailed', 'Authentication failed'))
      }
    } catch (err) {
      if (isCognitoError(err, 'UserAlreadyAuthenticatedException')) {
        await finishSignIn()
        return
      }
      fail(signInErrorMessage(err, t))
      signInForm.setValue('password', '')
      signInForm.setFocus('password')
    }
  })

  const handleSetNewPassword = newPasswordForm.handleSubmit(async ({ newPassword }) => {
    setError(null)
    setSubmitting(true)
    try {
      const result = await completeNewPassword(newPassword)
      if (result.isSignedIn) await finishSignIn()
      else fail(t('authFailed', 'Authentication failed'))
    } catch (err) {
      fail(
        isCognitoError(err, 'InvalidPasswordException')
          ? t('invalidPasswordPolicy', 'New password does not meet requirements.')
          : t('newPasswordError', 'Failed to set new password. Please try again.'),
      )
    }
  })

  const backToSignIn = () => {
    setView('signin')
    setError(null)
    setShowNewPassword(false)
    newPasswordForm.reset()
    signInForm.setValue('password', '')
  }

  // ---------- crayon logo state ----------
  const emailComplete = isValidEmail(emailValue)
  const passwordEntered = passwordValue.length > 0
  const pastSignIn = view !== 'signin'
  const parts = useMemo(
    () => ({
      base: pastSignIn || emailComplete,
      mid: pastSignIn || passwordEntered,
      stem: pastSignIn || submitting,
    }),
    [pastSignIn, emailComplete, passwordEntered, submitting],
  )
  const logoMode: CrayonMode = view === 'done' ? 'done' : submitting ? 'busy' : 'idle'
  const captionKey =
    view === 'done' ? 'done'
      : submitting ? 'working'
        : view === 'new-password' ? 'almost'
          : error ? 'oops'
            : emailComplete && passwordEntered ? 'two'
              : emailComplete || passwordEntered ? 'one'
                : 'empty'
  const captionFallback: Record<typeof captionKey, string> = {
    empty: 'Let’s color in your day',
    one: 'One color down',
    two: 'One more to go',
    working: 'Signing you in…',
    oops: 'Oops, let’s try that again',
    almost: 'Almost there',
    done: 'Have a great day!',
  }

  const ruleStates = [
    ...PASSWORD_RULES.map((rule) => ({ key: rule.key, label: t(rule.labelKey, rule.fallback), met: rule.test(newPasswordValue) })),
    { key: 'match', label: t('passwordRules.match', 'Passwords match'), met: newPasswordValue.length > 0 && newPasswordValue === confirmValue },
  ]

  const errorAlert = error ? (
    <div className="si-alert" role="alert">
      <AlertCircle aria-hidden="true" />
      <span>{error}</span>
    </div>
  ) : null

  return (
    <AuthLayout>
      <CrayonLogo
        parts={parts}
        mode={logoMode}
        shakeSignal={shakeSignal}
        reducedMotion={reducedMotion}
        caption={t(`crayonCaption.${captionKey}`, captionFallback[captionKey])}
      />

      {view === 'signin' && (
        <>
          <h1 className="si-heading">{t('signInHeading', 'Sign in')}</h1>
          <p className="si-lede">{t('signInSubheading', 'to continue to EdForge')}</p>
          {errorAlert}
          <FormProvider {...signInForm}>
            <form className="si-form" onSubmit={handleSignIn} noValidate>
              <TextField
                name="email"
                type="email"
                label={t('email', 'Email')}
                placeholder="you@school.edu"
                autoComplete="username"
                inputClassName="min-h-12 rounded-xl"
                disabled={submitting}
              />
              <TextField
                name="password"
                type={showPassword ? 'text' : 'password'}
                label={t('password', 'Password')}
                autoComplete="current-password"
                inputClassName="min-h-12 rounded-xl"
                disabled={submitting}
                suffix={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />}
              />
              <div className="si-row-end">
                <Link to="/forgot-password" className="si-link">
                  {t('forgotPassword', 'Forgot your password?')}
                </Link>
              </div>
              <Button type="submit" size="lg" className="si-submit" disabled={submitting} aria-busy={submitting || undefined}>
                {submitting ? <BusyLabel>{t('signingIn', 'Signing in...')}</BusyLabel> : t('signInHeading', 'Sign in')}
              </Button>
            </form>
          </FormProvider>
          <a href={ACCESS_REQUEST_HREF} className="si-secondary">
            {t('requestAccess', 'Request access')}
          </a>
        </>
      )}

      {view === 'new-password' && (
        <>
          <h1 className="si-heading">{t('setNewPasswordHeading', 'Set a new password')}</h1>
          <p className="si-lede">
            {t('setNewPasswordSubheading', 'Your administrator created your account with a temporary password. Please choose a new password to continue.')}
          </p>
          {errorAlert}
          <FormProvider {...newPasswordForm}>
            <form className="si-form" onSubmit={handleSetNewPassword} noValidate>
              <TextField
                name="newPassword"
                type={showNewPassword ? 'text' : 'password'}
                label={t('newPassword', 'New password')}
                autoComplete="new-password"
                autoFocus
                inputClassName="min-h-12 rounded-xl"
                disabled={submitting}
                suffix={<PasswordToggle shown={showNewPassword} onToggle={() => setShowNewPassword((s) => !s)} />}
              />
              <TextField
                name="confirmPassword"
                type={showNewPassword ? 'text' : 'password'}
                label={t('confirmPassword', 'Confirm password')}
                autoComplete="new-password"
                inputClassName="min-h-12 rounded-xl"
                disabled={submitting}
              />
              <ul className="si-rules" aria-label={t('passwordRules.listLabel', 'Password requirements')}>
                {ruleStates.map((rule) => (
                  <li key={rule.key} className="si-rule" data-rule={rule.key} data-met={rule.met}>
                    <i aria-hidden="true" />
                    <span>{rule.label}</span>
                    <span className="sr-only">
                      {rule.met ? t('passwordRules.met', 'met') : t('passwordRules.notMet', 'not met yet')}
                    </span>
                  </li>
                ))}
              </ul>
              <Button type="submit" size="lg" className="si-submit" disabled={submitting} aria-busy={submitting || undefined}>
                {submitting ? <BusyLabel>{t('settingPassword', 'Setting password...')}</BusyLabel> : t('setPassword', 'Set password')}
              </Button>
            </form>
          </FormProvider>
          <p className="si-back">
            <button type="button" className="si-link" onClick={backToSignIn}>
              {t('backToSignIn', 'Back to sign in')}
            </button>
          </p>
        </>
      )}

      {view === 'done' && (
        <div className="si-done" role="status">
          <h1 className="si-heading">{t('welcomeBackHeading', 'Welcome back')}</h1>
          <p>{t('openingSchool', 'Opening your school…')}</p>
        </div>
      )}
    </AuthLayout>
  )
}
