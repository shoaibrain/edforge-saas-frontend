/**
 * Forgot Password Page
 *
 * Two-step Cognito password reset (Amplify v6 resetPassword /
 * confirmResetPassword) in the same card, scene and crayon logo as sign-in: a valid
 * email colors the base bar, a sent code the middle bar, and a new password
 * that meets the policy the stem. Coexists with the NEW_PASSWORD_REQUIRED
 * first-login flow on LoginPage.
 *
 * UserNotFoundException is treated as success, so the form never reveals
 * which emails have accounts.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useReducedMotion } from 'framer-motion'
import { AlertCircle, Check } from 'lucide-react'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '@edforge/ui'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { confirmForgotPassword, forgotPassword, isValidEmail, normalizeEmail } from '@edforge/auth'
import { useTranslation } from '@edforge/i18n'
import { PASSWORD_RULES, passwordMeetsPolicy } from '../../lib/auth/password-policy'
import { isCognitoError, resetErrorMessage } from '../../lib/auth/sign-in-errors'
import { AuthLayout } from '../auth/AuthLayout'
import { AuthTextField } from '../auth/AuthTextField'
import { BusyLabel, PasswordToggle } from '../auth/AuthControls'
import { CrayonLogo } from '../auth/sign-in/CrayonLogo'
import type { CrayonMode } from '../auth/sign-in/crayonLogoEngine'

type Step = 'request-code' | 'confirm-reset' | 'done'

interface EmailValues {
  email: string
}

interface ResetValues {
  code: string
  newPassword: string
  confirmPassword: string
}

export const RESEND_COOLDOWN_SECONDS = 30
const DONE_HOLD_MS = 1400
function useCountdown(): [number, () => void] {
  const [remaining, setRemaining] = useState(0)
  useEffect(() => {
    if (remaining <= 0) return
    const id = window.setTimeout(() => setRemaining((s) => s - 1), 1000)
    return () => window.clearTimeout(id)
  }, [remaining])
  return [remaining, useCallback(() => setRemaining(RESEND_COOLDOWN_SECONDS), [])]
}

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation('auth')
  const reducedMotion = Boolean(useReducedMotion())

  const [step, setStep] = useState<Step>('request-code')
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [shakeSignal, setShakeSignal] = useState(0)
  const [showPassword, setShowPassword] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [cooldown, startCooldown] = useCountdown()

  const emailSchema = useMemo(
    () =>
      z.object({
        email: z.string().superRefine((value, ctx) => {
          const email = normalizeEmail(value)
          if (!email) ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('emailRequired', 'Enter your email address.') })
          else if (!isValidEmail(email)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('invalidEmail', 'Enter a valid email address, like name@school.edu.') })
        }),
      }),
    [t],
  )
  const resetSchema = useMemo(
    () =>
      z
        .object({
          code: z.string().trim().min(1, t('codeRequired', 'Enter the code from the email.')),
          newPassword: z.string().refine(passwordMeetsPolicy, t('invalidPasswordPolicy', 'New password does not meet requirements.')),
          confirmPassword: z.string(),
        })
        .refine((v) => v.newPassword === v.confirmPassword, {
          path: ['confirmPassword'],
          message: t('passwordsDoNotMatch', 'Passwords do not match.'),
        }),
    [t],
  )

  const emailForm = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
    mode: 'onTouched',
    defaultValues: { email: '' },
  })
  const resetForm = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    mode: 'onTouched',
    defaultValues: { code: '', newPassword: '', confirmPassword: '' },
  })

  const emailValue = useWatch({ control: emailForm.control, name: 'email' }) ?? ''
  const newPasswordValue = useWatch({ control: resetForm.control, name: 'newPassword' }) ?? ''
  const confirmValue = useWatch({ control: resetForm.control, name: 'confirmPassword' }) ?? ''

  // Re-run validation on errored fields so their messages follow a language switch.
  useEffect(() => {
    const emailErrors = Object.keys(emailForm.formState.errors) as Array<keyof EmailValues>
    if (emailErrors.length) void emailForm.trigger(emailErrors)
    const resetErrors = Object.keys(resetForm.formState.errors) as Array<keyof ResetValues>
    if (resetErrors.length) void resetForm.trigger(resetErrors)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on language change
  }, [i18n.language])

  useEffect(() => {
    if (step !== 'done') return
    const id = window.setTimeout(() => navigate({ to: '/login', replace: true }), reducedMotion ? 0 : DONE_HOLD_MS)
    return () => window.clearTimeout(id)
  }, [step, navigate, reducedMotion])

  const fail = useCallback((message: string) => {
    setError(message)
    setSubmitting(false)
    setShakeSignal((n) => n + 1)
  }, [])

  const requestCode = useCallback(async (email: string) => {
    try {
      await forgotPassword(email)
    } catch (err) {
      if (!isCognitoError(err, 'UserNotFoundException')) throw err
    }
  }, [])

  const handleRequestCode = emailForm.handleSubmit(async ({ email }) => {
    setError(null)
    setInfo(null)
    setSubmitting(true)
    const normalized = normalizeEmail(email)
    try {
      await requestCode(normalized)
      setSentTo(normalized)
      setSubmitting(false)
      startCooldown()
      setStep('confirm-reset')
    } catch (err) {
      fail(resetErrorMessage(err, t))
    }
  })

  const handleResend = async () => {
    if (cooldown > 0 || resending) return
    setResending(true)
    setError(null)
    setInfo(null)
    try {
      await requestCode(sentTo)
      setInfo(t('codeResent', 'A new verification code was sent.'))
      startCooldown()
    } catch (err) {
      fail(resetErrorMessage(err, t))
    } finally {
      setResending(false)
    }
  }

  const handleConfirmReset = resetForm.handleSubmit(async ({ code, newPassword }) => {
    setError(null)
    setInfo(null)
    setSubmitting(true)
    try {
      await confirmForgotPassword(sentTo, code.trim(), newPassword)
      setSubmitting(false)
      setStep('done')
      toast.success(t('passwordResetSuccess', 'Password reset successful. Please sign in with your new password.'))
    } catch (err) {
      fail(resetErrorMessage(err, t))
      if (isCognitoError(err, 'CodeMismatchException') || isCognitoError(err, 'ExpiredCodeException')) {
        resetForm.setFocus('code')
      }
    }
  })

  const changeEmail = () => {
    setStep('request-code')
    setError(null)
    setInfo(null)
    setShowPassword(false)
    resetForm.reset()
  }

  // ---------- crayon logo state ----------
  const emailComplete = isValidEmail(emailValue)
  const codeSent = step !== 'request-code'
  const passwordReady = passwordMeetsPolicy(newPasswordValue) && newPasswordValue === confirmValue
  const parts = useMemo(
    () => ({
      base: codeSent || emailComplete,
      mid: codeSent,
      stem: step === 'done' || (codeSent && (passwordReady || submitting)),
    }),
    [codeSent, emailComplete, passwordReady, submitting, step],
  )
  const logoMode: CrayonMode = step === 'done' ? 'done' : submitting ? 'busy' : 'idle'
  const captionKey =
    step === 'done' ? 'done'
      : submitting ? 'working'
        : error ? 'oops'
          : codeSent ? (passwordReady ? 'ready' : 'sent')
            : emailComplete ? 'found'
              : 'empty'
  const captionFallback: Record<typeof captionKey, string> = {
    empty: 'Let’s find your account',
    found: 'One color down',
    sent: 'Check your inbox',
    ready: 'Ready when you are',
    working: 'Coloring it in…',
    oops: 'Oops, let’s try that again',
    done: 'All set!',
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
  const infoNote = info ? (
    <div className="si-note" role="status">
      <Check aria-hidden="true" />
      <span>{info}</span>
    </div>
  ) : null

  return (
    <AuthLayout busy={submitting} step={step}>
      <CrayonLogo
        parts={parts}
        mode={logoMode}
        shakeSignal={shakeSignal}
        reducedMotion={reducedMotion}
        caption={t(`resetCaption.${captionKey}`, captionFallback[captionKey])}
        size={step === 'confirm-reset' ? 'compact' : 'regular'}
      />

      {step === 'request-code' && (
        <>
          <div className="si-head">
            <h1 className="si-heading">{t('forgotPasswordHeading', 'Reset your password')}</h1>
            <p className="si-lede">
              {t('forgotPasswordSubheading', "Enter the email address on your account and we'll send you a verification code.")}
            </p>
          </div>
          {errorAlert}
          <FormProvider {...emailForm}>
            <form className="si-form" onSubmit={handleRequestCode} noValidate>
              <AuthTextField
                name="email"
                type="email"
                label={t('email', 'Email')}
                placeholder="you@school.edu"
                autoComplete="username"
                inputClassName="si-input"
                disabled={submitting}
              />
              <Button type="submit" size="lg" className="si-submit" disabled={submitting} aria-busy={submitting || undefined}>
                {submitting ? <BusyLabel>{t('sendingCode', 'Sending code...')}</BusyLabel> : t('sendCode', 'Send code')}
              </Button>
            </form>
          </FormProvider>
          <p className="si-back">
            <Link to="/login" className="si-link">
              {t('backToSignIn', 'Back to sign in')}
            </Link>
          </p>
        </>
      )}

      {step === 'confirm-reset' && (
        <>
          <div className="si-head">
            <h1 className="si-heading">{t('verificationCodeHeading', 'Enter verification code')}</h1>
            <p className="si-lede">
              {t('verificationCodeSubheading', {
                defaultValue: "If an account exists for {{email}}, we've sent a 6-digit code. Enter it below along with your new password.",
                email: sentTo,
              })}
            </p>
          </div>
          {errorAlert}
          {infoNote}
          <FormProvider {...resetForm}>
            <form className="si-form" onSubmit={handleConfirmReset} noValidate>
              <AuthTextField
                name="code"
                label={t('verificationCode', 'Verification code')}
                autoComplete="one-time-code"
                autoFocus
                maxLength={12}
                inputClassName="si-input si-code"
                disabled={submitting}
              />
              <AuthTextField
                name="newPassword"
                type={showPassword ? 'text' : 'password'}
                label={t('newPassword', 'New password')}
                autoComplete="new-password"
                inputClassName="si-input"
                disabled={submitting}
                suffix={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />}
              />
              <AuthTextField
                name="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                label={t('confirmPassword', 'Confirm password')}
                autoComplete="new-password"
                inputClassName="si-input"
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
                {submitting ? <BusyLabel>{t('resettingPassword', 'Resetting password...')}</BusyLabel> : t('resetPasswordCta', 'Reset password')}
              </Button>
            </form>
          </FormProvider>
          <div className="si-row-split">
            <button type="button" className="si-link" onClick={handleResend} disabled={cooldown > 0 || resending}>
              {resending
                ? t('resendingCode', 'Resending...')
                : cooldown > 0
                  ? t('resendCodeIn', { defaultValue: 'Resend code in {{seconds}}s', seconds: cooldown })
                  : t('resendCode', 'Resend code')}
            </button>
            <button type="button" className="si-link" onClick={changeEmail}>
              {t('useDifferentEmail', 'Use a different email')}
            </button>
          </div>
        </>
      )}

      {step === 'done' && (
        <div className="si-done" role="status">
          <h1 className="si-heading">{t('passwordResetDoneHeading', 'Password updated')}</h1>
          <p>{t('passwordResetDoneBody', 'Taking you back to sign in…')}</p>
        </div>
      )}
    </AuthLayout>
  )
}
