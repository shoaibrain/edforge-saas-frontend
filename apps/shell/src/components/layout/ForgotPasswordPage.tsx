/**
 * Forgot Password Page
 *
 * In-app two-step password reset using Cognito's ForgotPassword API
 * via Amplify v6 resetPassword / confirmResetPassword. Coexists with the
 * NEW_PASSWORD_REQUIRED first-login flow (handled on LoginPage).
 */

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate, Link } from '@tanstack/react-router'
import { Eye, EyeOff, Loader2, AlertCircle, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { LanguageSwitcher } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import { forgotPassword, confirmForgotPassword, isValidEmail, normalizeEmail } from '@edforge/auth'
import { useTranslation } from '@edforge/i18n'
import { PASSWORD_RULES, passwordMeetsPolicy } from '../../lib/auth/password-policy'

type Step = 'request-code' | 'confirm-reset'

function PasswordChecklist({ password }: { password: string }) {
  const { t } = useTranslation('auth')
  if (!password) return null
  return (
    <div className="mt-2 space-y-1">
      {PASSWORD_RULES.map((r) => {
        const met = r.test(password)
        return (
          <div key={r.key} className="flex items-center gap-2 text-xs">
            {met ? (
              <Check className="w-3.5 h-3.5 text-[rgb(var(--state-success-fg))]" />
            ) : (
              <X className="w-3.5 h-3.5 text-[rgb(var(--text-disabled))]" />
            )}
            <span className={met ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-disabled))]'}>{t(r.labelKey, r.fallback)}</span>
          </div>
        )
      })}
    </div>
  )
}

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const { t } = useTranslation('auth')

  const [step, setStep] = useState<Step>('request-code')
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const mapAmplifyError = (err: unknown): string => {
    const message = err instanceof Error ? err.message : ''
    const name = (err as { name?: string })?.name ?? ''
    if (name === 'LimitExceededException' || message.includes('LimitExceededException')) {
      return t('tooManyAttempts', 'Too many attempts. Please try again later.')
    }
    if (name === 'CodeMismatchException' || message.includes('CodeMismatchException')) {
      return t('invalidCode', 'Invalid verification code. Please check and try again.')
    }
    if (name === 'ExpiredCodeException' || message.includes('ExpiredCodeException')) {
      return t('codeExpired', 'Verification code expired. Request a new one.')
    }
    if (name === 'InvalidPasswordException' || message.includes('InvalidPasswordException')) {
      return t('invalidPasswordPolicy', 'New password does not meet requirements.')
    }
    if (name === 'InvalidParameterException' || message.includes('InvalidParameterException')) {
      return t('forgotPasswordGenericError', 'Something went wrong. Please try again.')
    }
    return t('forgotPasswordGenericError', 'Something went wrong. Please try again.')
  }

  const emailProblem = (value: string): string | null => {
    const normalized = normalizeEmail(value)
    if (!normalized) return t('emailRequired', 'Enter your email address.')
    if (!isValidEmail(normalized)) return t('invalidEmail', 'Enter a valid email address, like name@school.edu.')
    return null
  }

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault()
    const problem = emailProblem(email)
    setEmailError(problem)
    if (problem) {
      document.getElementById('email')?.focus()
      return
    }

    setIsLoading(true)
    setError(null)
    setInfo(null)

    try {
      await forgotPassword(normalizeEmail(email))
      setStep('confirm-reset')
    } catch (err) {
      const name = (err as { name?: string })?.name ?? ''
      const message = err instanceof Error ? err.message : ''
      // Mask account existence: UserNotFoundException is silently treated as
      // success so we never reveal whether an email is registered.
      if (
        name === 'UserNotFoundException' ||
        message.includes('UserNotFoundException')
      ) {
        setStep('confirm-reset')
      } else if (
        name === 'LimitExceededException' ||
        message.includes('LimitExceededException')
      ) {
        setError(t('tooManyAttempts', 'Too many attempts. Please try again later.'))
      } else {
        setError(mapAmplifyError(err))
      }
    } finally {
      setIsLoading(false)
    }
  }

  const handleResendCode = async () => {
    if (!isValidEmail(email) || isResending) return
    setIsResending(true)
    setError(null)
    setInfo(null)
    try {
      await forgotPassword(normalizeEmail(email))
      setInfo(t('codeResent', 'A new verification code was sent.'))
    } catch (err) {
      const name = (err as { name?: string })?.name ?? ''
      const message = err instanceof Error ? err.message : ''
      if (
        name === 'UserNotFoundException' ||
        message.includes('UserNotFoundException')
      ) {
        // Same masking — pretend it succeeded.
        setInfo(t('codeResent', 'A new verification code was sent.'))
      } else {
        setError(mapAmplifyError(err))
      }
    } finally {
      setIsResending(false)
    }
  }

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)

    if (newPassword !== confirmPassword) {
      setError(t('passwordsDoNotMatch', 'Passwords do not match.'))
      return
    }
    if (!passwordMeetsPolicy(newPassword)) {
      setError(t('invalidPasswordPolicy', 'New password does not meet requirements.'))
      return
    }

    setIsLoading(true)
    try {
      await confirmForgotPassword(normalizeEmail(email), code.trim(), newPassword)
      toast.success(
        t(
          'passwordResetSuccess',
          'Password reset successful. Please sign in with your new password.',
        ),
      )
      navigate({ to: '/login', replace: true })
    } catch (err) {
      setError(mapAmplifyError(err))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[rgb(var(--background-primary))]">
      <div className="absolute top-4 right-4 z-10">
        <LanguageSwitcher variant="ghost" />
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-96"
        >
          <div className="text-center mb-8">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <img
                src="/logo.svg"
                alt="EdForge"
                className="w-9 h-9 object-contain transition-transform group-hover:scale-105"
              />
              <span
                className="text-2xl font-bold tracking-tight text-[rgb(var(--text-primary))]"
                style={{ fontFamily: "'Outfit', 'Inter', system-ui, sans-serif" }}
              >
                EdForge
              </span>
            </Link>
          </div>

          <div className="rounded-2xl p-8 sm:p-10 bg-[rgb(var(--background-secondary))] border border-[rgb(var(--border-primary)/0.35)] shadow-card">
            <AnimatePresence mode="wait">
              {step === 'request-code' && (
                <motion.div
                  key="request-code"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.2 }}
                >
                  <h1 className="text-xl font-semibold mb-1 text-[rgb(var(--text-primary))]">
                    {t('forgotPasswordHeading', 'Reset your password')}
                  </h1>
                  <p className="text-sm mb-6 text-[rgb(var(--text-tertiary))]">
                    {t(
                      'forgotPasswordSubheading',
                      "Enter the email address on your account and we'll send you a verification code.",
                    )}
                  </p>

                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-start gap-2.5 p-3 mb-5 rounded-xl bg-[rgb(var(--state-danger-bg))] border border-[rgb(var(--state-danger-border))]"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-[rgb(var(--state-danger-fg))]" />
                      <span className="text-sm text-[rgb(var(--state-danger-fg))]">{error}</span>
                    </motion.div>
                  )}

                  <form onSubmit={handleRequestCode} className="space-y-4" noValidate>
                    <Field
                      controlId="email"
                      label={t('email', 'Email')}
                      optionalText={null}
                      error={emailError ?? undefined}
                    >
                      <Input
                        name="email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value)
                          // Clear the message as soon as the address becomes valid; re-checked on blur/submit.
                          if (emailError && !emailProblem(e.target.value)) setEmailError(null)
                        }}
                        onBlur={() => {
                          if (normalizeEmail(email)) setEmailError(emailProblem(email))
                        }}
                        placeholder="you@school.edu"
                        autoComplete="username"
                        inputMode="email"
                        autoCapitalize="none"
                        spellCheck={false}
                      />
                    </Field>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm hover:shadow-md bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {t('sendingCode', 'Sending code...')}
                        </>
                      ) : (
                        t('sendCode', 'Send code')
                      )}
                    </button>
                  </form>

                  <p className="text-center text-sm mt-6 text-[rgb(var(--text-tertiary))]">
                    <Link
                      to="/login"
                      className="font-semibold transition-colors hover:underline text-[rgb(var(--action-primary-bg))]"
                    >
                      {t('backToSignIn', 'Back to sign in')}
                    </Link>
                  </p>
                </motion.div>
              )}

              {step === 'confirm-reset' && (
                <motion.div
                  key="confirm-reset"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <h1 className="text-xl font-semibold mb-1 text-[rgb(var(--text-primary))]">
                    {t('verificationCodeHeading', 'Enter verification code')}
                  </h1>
                  <p className="text-sm mb-6 text-[rgb(var(--text-tertiary))]">
                    {t('verificationCodeSubheading', {
                      defaultValue:
                        "If an account exists for {{email}}, we've sent a 6-digit code. Enter it below along with your new password.",
                      email: normalizeEmail(email),
                    })}
                  </p>

                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-start gap-2.5 p-3 mb-5 rounded-xl bg-[rgb(var(--state-danger-bg))] border border-[rgb(var(--state-danger-border))]"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-[rgb(var(--state-danger-fg))]" />
                      <span className="text-sm text-[rgb(var(--state-danger-fg))]">{error}</span>
                    </motion.div>
                  )}

                  {info && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-start gap-2.5 p-3 mb-5 rounded-xl bg-[rgb(var(--state-success-bg))] border border-[rgb(var(--state-success-border))]"
                    >
                      <Check className="w-4 h-4 mt-0.5 flex-shrink-0 text-[rgb(var(--state-success-fg))]" />
                      <span className="text-sm text-[rgb(var(--state-success-fg))]">{info}</span>
                    </motion.div>
                  )}

                  <form onSubmit={handleConfirmReset} className="space-y-4" noValidate>
                    <Field controlId="code" label={t('verificationCode', 'Verification code')} optionalText={null}>
                      <Input
                        name="code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        className="tracking-widest"
                      />
                    </Field>

                    <Field controlId="newPassword" label={t('newPassword', 'New password')} optionalText={null}>
                      <Input
                        name="newPassword"
                        type={showPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        autoComplete="new-password"
                        suffix={
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="p-0.5 rounded-md transition-colors hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]"
                            aria-label={showPassword ? t('hidePassword', 'Hide password') : t('showPassword', 'Show password')}
                            aria-pressed={showPassword}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        }
                      />
                    </Field>
                    <PasswordChecklist password={newPassword} />

                    <Field controlId="confirmPassword" label={t('confirmPassword', 'Confirm password')} optionalText={null}>
                      <Input
                        name="confirmPassword"
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                      />
                    </Field>

                    <button
                      type="submit"
                      disabled={
                        isLoading ||
                        !code.trim() ||
                        !passwordMeetsPolicy(newPassword) ||
                        newPassword !== confirmPassword
                      }
                      className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm hover:shadow-md bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {t('resettingPassword', 'Resetting password...')}
                        </>
                      ) : (
                        t('resetPasswordCta', 'Reset password')
                      )}
                    </button>
                  </form>

                  <div className="flex items-center justify-between mt-6 text-sm">
                    <button
                      type="button"
                      onClick={handleResendCode}
                      disabled={isResending}
                      className="font-semibold transition-colors hover:underline disabled:opacity-50 disabled:cursor-not-allowed text-[rgb(var(--action-primary-bg))]"
                    >
                      {isResending
                        ? t('resendingCode', 'Resending...')
                        : t('resendCode', 'Resend code')}
                    </button>
                    <Link
                      to="/login"
                      className="font-semibold transition-colors hover:underline text-[rgb(var(--action-primary-bg))]"
                    >
                      {t('backToSignIn', 'Back to sign in')}
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="text-center mt-6 space-y-2">
            <p className="text-xs text-[rgb(var(--text-disabled))]">
              {t('secureAuth')}
            </p>
            <div className="flex items-center justify-center gap-4">
              <Link to="/privacy" className="text-xs transition-colors hover:underline text-[rgb(var(--text-disabled))]">
                Privacy
              </Link>
              <Link to="/terms" className="text-xs transition-colors hover:underline text-[rgb(var(--text-disabled))]">
                Terms
              </Link>
              <Link to="/security" className="text-xs transition-colors hover:underline text-[rgb(var(--text-disabled))]">
                Security
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
