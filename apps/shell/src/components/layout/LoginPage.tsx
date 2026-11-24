/**
 * Login Page
 *
 * Production authentication with embedded sign-in form.
 * Uses Cognito's direct signIn API (no hosted UI redirect).
 */

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate, Link } from '@tanstack/react-router'
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react'
import { LanguageSwitcher } from '@edforge/ui'
import { signInDirect, completeNewPassword, confirmTotpCode, mfaCodeErrorOf, SESSION_REVOKED_REASON } from '@edforge/auth'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useAuthStore } from '../../stores/auth.store'

type AuthView = 'signin' | 'force-new-password' | 'totp'

interface SignInStepResult {
  isSignedIn: boolean
  nextStep?: { signInStep: string }
}

// Shared input chrome — operator semantic tokens, green keyboard focus ring.
const AUTH_INPUT =
  'w-full px-3.5 py-2.5 text-sm rounded-xl outline-none transition-colors bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.35)] text-[rgb(var(--text-primary))] focus:border-[rgb(var(--border-focus))] focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.2)]'

export function LoginPage() {
  const isStoreAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const navigate = useNavigate()
  const { t } = useTranslation('auth')

  const [view, setView] = useState<AuthView>('signin')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  // Sign-in fields
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // Force new password fields
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)

  const [totpCode, setTotpCode] = useState('')
  const totpInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('reason') === SESSION_REVOKED_REASON) {
      toast.info(t('session.revoked'), { id: 'session-revoked' })
    }
  }, [t])

  // Redirect if already authenticated
  useEffect(() => {
    if (isStoreAuthenticated) {
      navigate({ to: '/home', replace: true })
    }
  }, [isStoreAuthenticated, navigate])

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) return

    setIsLoading(true)
    setError(null)

    // Clear session invalidation flag so auth can proceed
    sessionStorage.removeItem('edforge-session-invalidated')

    try {
      await continueSignIn(await signInDirect(email.trim(), password))
    } catch (err) {
      const message = err instanceof Error ? err.message : t('loginError')
      // Map Cognito error messages to user-friendly ones
      if (message.includes('NotAuthorizedException') || message.includes('Incorrect username or password')) {
        setError(t('invalidCredentials', 'Incorrect email or password.'))
      } else if (message.includes('UserNotFoundException')) {
        setError(t('invalidCredentials', 'Incorrect email or password.'))
      } else if (message.includes('UserNotConfirmedException')) {
        setError(t('userNotConfirmed', 'Your account has not been confirmed. Please contact your administrator.'))
      } else {
        setError(message)
      }
      setIsLoading(false)
    }
  }

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (newPassword.length < 8) {
      setError(t('passwordTooShort', 'Password must be at least 8 characters.'))
      return
    }
    if (newPassword !== confirmNewPassword) {
      setError(t('passwordsDoNotMatch', 'Passwords do not match.'))
      return
    }

    setIsLoading(true)

    try {
      await continueSignIn(await completeNewPassword(newPassword))
    } catch (err) {
      const message = err instanceof Error ? err.message : t('newPasswordError', 'Failed to set new password. Please try again.')
      setError(message)
      setIsLoading(false)
    }
  }

  const handleTotpCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (totpCode.length !== 6) return
    setIsLoading(true)
    setError(null)

    try {
      await continueSignIn(await confirmTotpCode(totpCode))
    } catch (err) {
      const kind = mfaCodeErrorOf(err)
      setIsLoading(false)
      if (kind === 'signInExpired') {
        switchView('signin')
        setPassword('')
        setError(t('twoStep.signInExpired'))
        return
      }
      setTotpCode('')
      setError(kind ? t(`twoStep.${kind}`) : t('twoStep.failed'))
      totpInput.current?.focus()
    }
  }

  /** Every sign-in call ends here: signed in, or the next step Cognito asks for. */
  const continueSignIn = async (result: SignInStepResult) => {
    if (result.isSignedIn) {
      await useAuthStore.getState().initializeAuth()
      navigate({ to: '/home', replace: true })
      return
    }
    setIsLoading(false)
    const step = result.nextStep?.signInStep
    if (step === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') {
      switchView('force-new-password')
    } else if (step === 'CONFIRM_SIGN_IN_WITH_TOTP_CODE') {
      switchView('totp')
    } else {
      // The pool offers TOTP as an optional second step only, so a setup step or another factor means its settings changed.
      switchView('signin')
      setError(step === 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP' ? t('twoStep.setupAtSignIn') : t('twoStep.unsupportedStep'))
    }
  }

  const switchView = (newView: AuthView) => {
    setView(newView)
    setError(null)
    setShowPassword(false)
    setNewPassword('')
    setConfirmNewPassword('')
    setShowNewPassword(false)
    setTotpCode('')
  }

  return (
    <div className="min-h-screen flex flex-col bg-[rgb(var(--background-primary))]">
      {/* Language switcher */}
      <div className="absolute top-4 right-4 z-10">
        <LanguageSwitcher variant="ghost" />
      </div>

      {/* Main content */}
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-96"
        >
          {/* Brand */}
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

          {/* Card */}
          <div className="rounded-2xl p-8 sm:p-10 bg-[rgb(var(--background-secondary))] border border-[rgb(var(--border-primary)/0.35)] shadow-card">
            <AnimatePresence mode="wait">
              {view === 'signin' && (
                <motion.div
                  key="signin"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.2 }}
                >
                  <h1 className="text-xl font-semibold mb-1 text-[rgb(var(--text-primary))]">
                    {t('signInHeading', 'Sign in')}
                  </h1>
                  <p className="text-sm mb-6 text-[rgb(var(--text-tertiary))]">
                    {t('signInSubheading', 'to continue to EdForge')}
                  </p>

                  {/* Error */}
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

                  <form onSubmit={handleSignIn} className="space-y-4">
                    {/* Email */}
                    <div>
                      <label htmlFor="email" className="block text-sm font-medium mb-1.5 text-[rgb(var(--text-secondary))]">
                        {t('email', 'Email')}
                      </label>
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@school.edu"
                        autoComplete="email"
                        required
                        className={AUTH_INPUT}
                      />
                    </div>

                    {/* Password */}
                    <div>
                      <label htmlFor="password" className="block text-sm font-medium mb-1.5 text-[rgb(var(--text-secondary))]">
                        {t('password', 'Password')}
                      </label>
                      <div className="relative">
                        <input
                          id="password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          autoComplete="current-password"
                          required
                          className={`${AUTH_INPUT} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-md transition-colors hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]"
                          tabIndex={-1}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Forgot password */}
                    <div className="text-right">
                      <Link
                        to="/forgot-password"
                        className="text-sm font-medium transition-colors hover:underline text-[rgb(var(--action-primary-bg))]"
                      >
                        {t('forgotPassword')}
                      </Link>
                    </div>

                    {/* Submit */}
                    <button
                      type="submit"
                      disabled={isLoading || !email.trim() || !password}
                      className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm hover:shadow-md bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {t('signingIn')}
                        </>
                      ) : (
                        t('signInHeading', 'Sign in')
                      )}
                    </button>
                  </form>

                  {/* Request access — for visitors without an account */}
                  <a
                    href="mailto:shoaib@edforge.app?subject=EdForge%20Access%20Request"
                    className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-xl transition-colors border border-[rgb(var(--border-primary)/0.5)] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]"
                  >
                    {t('requestAccess', 'Request access')}
                  </a>
                </motion.div>
              )}
              {view === 'force-new-password' && (
                <motion.div
                  key="force-new-password"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <h1 className="text-xl font-semibold mb-1 text-[rgb(var(--text-primary))]">
                    {t('setNewPasswordHeading', 'Set a new password')}
                  </h1>
                  <p className="text-sm mb-6 text-[rgb(var(--text-tertiary))]">
                    {t('setNewPasswordSubheading', 'Your administrator created your account with a temporary password. Please choose a new password to continue.')}
                  </p>

                  {/* Error */}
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

                  <form onSubmit={handleSetNewPassword} className="space-y-4">
                    {/* New password */}
                    <div>
                      <label htmlFor="newPassword" className="block text-sm font-medium mb-1.5 text-[rgb(var(--text-secondary))]">
                        {t('newPassword', 'New password')}
                      </label>
                      <div className="relative">
                        <input
                          id="newPassword"
                          type={showNewPassword ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          autoComplete="new-password"
                          required
                          className={`${AUTH_INPUT} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-md transition-colors hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]"
                          tabIndex={-1}
                          aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                        >
                          {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Confirm password */}
                    <div>
                      <label htmlFor="confirmNewPassword" className="block text-sm font-medium mb-1.5 text-[rgb(var(--text-secondary))]">
                        {t('confirmPassword', 'Confirm password')}
                      </label>
                      <div className="relative">
                        <input
                          id="confirmNewPassword"
                          type={showNewPassword ? 'text' : 'password'}
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          autoComplete="new-password"
                          required
                          className={`${AUTH_INPUT} pr-10`}
                        />
                      </div>
                    </div>

                    {/* Submit */}
                    <button
                      type="submit"
                      disabled={isLoading || !newPassword || !confirmNewPassword}
                      className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm hover:shadow-md bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {t('settingPassword', 'Setting password...')}
                        </>
                      ) : (
                        t('setPassword', 'Set password')
                      )}
                    </button>
                  </form>

                  {/* Back to sign in */}
                  <p className="text-center text-sm mt-6 text-[rgb(var(--text-tertiary))]">
                    <button
                      type="button"
                      onClick={() => switchView('signin')}
                      className="font-semibold transition-colors hover:underline text-[rgb(var(--action-primary-bg))]"
                    >
                      {t('backToSignIn', 'Back to sign in')}
                    </button>
                  </p>
                </motion.div>
              )}
              {view === 'totp' && (
                <motion.div
                  key="totp"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <h1 className="text-xl font-semibold mb-1 text-[rgb(var(--text-primary))]">
                    {t('twoStep.heading')}
                  </h1>
                  <p className="text-sm mb-6 text-[rgb(var(--text-tertiary))]">
                    {t('twoStep.subheading')}
                  </p>

                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      role="alert"
                      className="flex items-start gap-2.5 p-3 mb-5 rounded-xl bg-[rgb(var(--state-danger-bg))] border border-[rgb(var(--state-danger-border))]"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-[rgb(var(--state-danger-fg))]" />
                      <span className="text-sm text-[rgb(var(--state-danger-fg))]">{error}</span>
                    </motion.div>
                  )}

                  <form onSubmit={handleTotpCode} className="space-y-4">
                    <div>
                      <label htmlFor="totpCode" className="block text-sm font-medium mb-1.5 text-[rgb(var(--text-secondary))]">
                        {t('twoStep.code')}
                      </label>
                      <input
                        ref={totpInput}
                        id="totpCode"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        aria-describedby="totpCodeHint"
                        autoFocus
                        required
                        className={`${AUTH_INPUT} tracking-widest`}
                      />
                      <p id="totpCodeHint" className="mt-1.5 text-xs text-[rgb(var(--text-tertiary))]">
                        {t('twoStep.hint')}
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading || totpCode.length !== 6}
                      className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm hover:shadow-md bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {t('twoStep.verifying')}
                        </>
                      ) : (
                        t('twoStep.verify')
                      )}
                    </button>
                  </form>

                  <p className="text-center text-sm mt-6 text-[rgb(var(--text-tertiary))]">
                    <button
                      type="button"
                      onClick={() => switchView('signin')}
                      className="font-semibold transition-colors hover:underline text-[rgb(var(--action-primary-bg))]"
                    >
                      {t('backToSignIn', 'Back to sign in')}
                    </button>
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Footer */}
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
