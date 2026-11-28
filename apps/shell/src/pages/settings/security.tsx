/**
 * Sign-in & security (/settings/security), one page: how you sign in
 * (password, two-step), where you're signed in, and recent sign-ins.
 *
 * Honest copy: the password rule is the pool's (8+ with upper and lower case,
 * a digit and a symbol); changing the password does not sign out other
 * devices; sign-out takes effect within an hour because issued tokens live up
 * to 60 minutes; admins can read this sign-in list too. No lost-phone promise
 * until BA2.
 */

import { useState, useEffect, useMemo } from 'react'
import { useForm, FormProvider } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Laptop,
  Smartphone,
  Tablet,
  X,
  XCircle,
} from 'lucide-react'
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { toast } from 'sonner'
import { changePassword } from '@edforge/auth'
import { Button, InlineAlert, Modal, ModalFooter, StatusBadge } from '@edforge/ui'
import { formatSchoolTime, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { TextField } from '@/components/forms/fields'
import { TwoStepSetupModal } from '@/components/settings/TwoStepSetupModal'
import { isTotpOn, useDisableTotp, useMfaPreference } from '@/hooks/useMfa'
import { useAuthStore } from '@/stores/auth.store'
import { passwordChangeSchema, type PasswordChangeFormValues } from '@/schemas/person.schema'
import { SettingsCard, SettingsFrame, SettingsRow, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { signInFailureKey } from '@/lib/settings/security'
import { cn } from '@/lib/utils'
import { usersService, type LoginHistoryEntry, type SecurityOverview, type UserSession } from '@/services/users.service'

// ============================================================================
// PASSWORD REQUIREMENTS CHECKLIST
// ============================================================================

const PASSWORD_REQUIREMENTS = [
  { labelKey: 'security.passwordRequirements.minLength', test: (p: string) => p.length >= 8 },
  { labelKey: 'security.passwordRequirements.uppercase', test: (p: string) => /[A-Z]/.test(p) },
  { labelKey: 'security.passwordRequirements.lowercase', test: (p: string) => /[a-z]/.test(p) },
  { labelKey: 'security.passwordRequirements.number', test: (p: string) => /[0-9]/.test(p) },
  { labelKey: 'security.passwordRequirements.special', test: (p: string) => /[^A-Za-z0-9]/.test(p) },
] as const

function PasswordRequirements({ password }: { password: string }) {
  const { t } = useTranslation('settings')
  if (!password) return null

  return (
    <div className="mt-3 space-y-1.5">
      {PASSWORD_REQUIREMENTS.map((req) => {
        const met = req.test(password)
        return (
          <div key={req.labelKey} className="flex items-center gap-2 text-xs">
            {met ? (
              <Check className="w-3.5 h-3.5 text-[rgb(var(--state-success-fg))]" />
            ) : (
              <X className="w-3.5 h-3.5 text-[rgb(var(--text-tertiary))]" />
            )}
            <span
              className={
                met
                  ? 'text-[rgb(var(--state-success-fg))] '
                  : 'text-[rgb(var(--text-tertiary))]'
              }
            >
              {t(req.labelKey)}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ============================================================================
// PASSWORD STRENGTH INDICATOR
// ============================================================================

function PasswordStrengthIndicator({ password }: { password: string }) {
  const { t } = useTranslation('settings')
  const getStrength = (pwd: string): { score: number; labelKey: string; color: string } => {
    let score = 0
    if (pwd.length >= 8) score++
    if (pwd.length >= 12) score++
    if (/[A-Z]/.test(pwd)) score++
    if (/[a-z]/.test(pwd)) score++
    if (/[0-9]/.test(pwd)) score++
    if (/[^A-Za-z0-9]/.test(pwd)) score++

    if (score <= 2) return { score: 1, labelKey: 'security.passwordStrength.weak', color: 'bg-[rgb(var(--state-danger-fg))]' }
    if (score <= 4) return { score: 2, labelKey: 'security.passwordStrength.fair', color: 'bg-[rgb(var(--state-warning-fg))]' }
    if (score <= 5) return { score: 3, labelKey: 'security.passwordStrength.good', color: 'bg-[rgb(var(--state-success-fg))]' }
    return { score: 4, labelKey: 'security.passwordStrength.strong', color: 'bg-[rgb(var(--action-primary-bg))]' }
  }

  const strength = getStrength(password)

  if (!password) return null

  return (
    <div className="mt-2">
      <div className="flex gap-1 mb-1">
        {[1, 2, 3, 4].map((level) => (
          <div
            key={level}
            className={`h-1 flex-1 rounded-full transition-colors ${
              level <= strength.score ? strength.color : 'bg-[rgb(var(--background-tertiary))]'
            }`}
          />
        ))}
      </div>
      <p
        className={`text-xs ${
          strength.score <= 1 ? 'text-[rgb(var(--state-danger-fg))]' : strength.score <= 2 ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--state-success-fg))]'
        }`}
      >
        {t(strength.labelKey)}
      </p>
    </div>
  )
}

// ============================================================================
// PASSWORD CHANGE MODAL
// ============================================================================

interface PasswordChangeModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
}

function PasswordVisibilityToggle({
  visible,
  onToggle,
}: {
  visible: boolean
  onToggle: () => void
}) {
  const { t } = useTranslation('settings')
  const Icon = visible ? EyeOff : Eye
  return (
    <button
      type="button"
      onClick={onToggle}
      className="p-0.5 text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))] transition-colors"
      aria-label={visible ? t('security.hidePassword') : t('security.showPassword')}
    >
      <Icon className="w-4 h-4" />
    </button>
  )
}

function PasswordChangeModal({ isOpen, onClose, onSuccess }: PasswordChangeModalProps) {
  const { t } = useTranslation('settings')
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
  })
  const [formError, setFormError] = useState<string | null>(null)

  const methods = useForm<PasswordChangeFormValues>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  })

  const {
    handleSubmit,
    watch,
    reset,
    formState: { isSubmitting },
  } = methods
  const newPassword = watch('newPassword')

  // Clear inline error when the user edits any field
  const allFields = watch()
  useEffect(() => {
    if (formError) setFormError(null)
  }, [allFields.currentPassword, allFields.newPassword, allFields.confirmPassword]) // eslint-disable-line react-hooks/exhaustive-deps

  const changeMutation = useMutation({
    mutationFn: (data: PasswordChangeFormValues) => changePassword(data.currentPassword, data.newPassword),
    onSuccess: () => {
      setFormError(null)
      reset()
      onSuccess()
      onClose()
    },
    onError: (err) => {
      const name = (err as { name?: string } | null)?.name
      if (name === 'NotAuthorizedException') setFormError(t('security.passwordErrors.wrongCurrent'))
      else if (name === 'InvalidPasswordException') setFormError(t('security.passwordErrors.policy'))
      else if (name === 'LimitExceededException') setFormError(t('security.passwordErrors.limit'))
      else setFormError(t('security.passwordChangeFailed'))
    },
  })

  const onSubmit = async (data: PasswordChangeFormValues) => {
    setFormError(null)
    try {
      await changeMutation.mutateAsync(data)
    } catch {
      // Error handled in onError callback
    }
  }

  const handleClose = () => {
    if (isSubmitting) return
    setFormError(null)
    reset()
    setShowPasswords({ current: false, new: false, confirm: false })
    onClose()
  }

  return (
    <Modal
      open={isOpen}
      onClose={handleClose}
      title={t('security.changePassword')}
      description={t('security.changePasswordDescription')}
      size="md"
    >
      {formError && (
        <InlineAlert variant="danger" className="mb-5">
          {formError}
        </InlineAlert>
      )}

      <FormProvider {...methods}>
        <form id="password-change-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <TextField
            name="currentPassword"
            label={t('security.currentPassword')}
            type={showPasswords.current ? 'text' : 'password'}
            placeholder={t('security.currentPasswordPlaceholder')}
            suffix={
              <PasswordVisibilityToggle
                visible={showPasswords.current}
                onToggle={() => setShowPasswords((p) => ({ ...p, current: !p.current }))}
              />
            }
          />

          <div>
            <TextField
              name="newPassword"
              label={t('security.newPassword')}
              type={showPasswords.new ? 'text' : 'password'}
              placeholder={t('security.newPasswordPlaceholder')}
              suffix={
                <PasswordVisibilityToggle
                  visible={showPasswords.new}
                  onToggle={() => setShowPasswords((p) => ({ ...p, new: !p.new }))}
                />
              }
            />
            <PasswordStrengthIndicator password={newPassword || ''} />
            <PasswordRequirements password={newPassword || ''} />
          </div>

          <TextField
            name="confirmPassword"
            label={t('security.confirmPassword')}
            type={showPasswords.confirm ? 'text' : 'password'}
            placeholder={t('security.confirmPasswordPlaceholder')}
            suffix={
              <PasswordVisibilityToggle
                visible={showPasswords.confirm}
                onToggle={() => setShowPasswords((p) => ({ ...p, confirm: !p.confirm }))}
              />
            }
          />
        </form>
      </FormProvider>

      <ModalFooter>
        <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
          {t('common.cancel')}
        </Button>
        <Button
          type="submit"
          form="password-change-form"
          isLoading={isSubmitting}
          disabled={isSubmitting}
        >
          {t('security.changePassword')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}


// ============================================================================
// ROWS
// ============================================================================

const DEVICE_ICON = { desktop: Laptop, mobile: Smartphone, tablet: Tablet, unknown: Laptop } as const

function useWhen() {
  const { i18n } = useTranslation()
  const settings = useSchoolSettings()
  const { format } = useSchoolDate()
  return (iso: string) => `${format(iso, 'medium')}, ${formatSchoolTime(iso, { timeZone: settings?.timezone, language: i18n.language })}`
}

function DeviceRow({ session, onSignOut, busy }: { session: UserSession; onSignOut: (id: string) => void; busy: boolean }) {
  const { t } = useTranslation('settings')
  const when = useWhen()
  const Icon = DEVICE_ICON[session.deviceType] ?? Laptop
  const name = t('security.page.deviceName', { browser: session.browser || t('security.page.unknownBrowser'), os: session.os || t('security.page.unknownOs') })
  return (
    <li className="flex min-h-15 items-center gap-3.5 border-t border-[rgb(var(--border-secondary))] py-2.5 first:border-t-0">
      <Icon className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <b className="block text-sm font-semibold">{name}</b>
        <span className="block text-sm text-[rgb(var(--text-secondary))]">
          {[session.location, t('security.page.lastActive', { when: when(session.lastActivityAt) })].filter(Boolean).join(' · ')}
        </span>
      </span>
      {session.isCurrent ? (
        <StatusBadge tone="success">{t('security.page.thisDevice')}</StatusBadge>
      ) : (
        <Button variant="outline" size="sm" onClick={() => onSignOut(session.sessionId)} disabled={busy} aria-label={t('security.page.signOutDevice', { device: name })}>
          {t('security.signOutConfirm')}
        </Button>
      )}
    </li>
  )
}

function SignInRow({ entry }: { entry: LoginHistoryEntry }) {
  const { t } = useTranslation('settings')
  const when = useWhen()
  const ok = entry.status === 'success'
  const device =
    entry.browser || entry.os
      ? t('security.page.deviceName', { browser: entry.browser || t('security.page.unknownBrowser'), os: entry.os || t('security.page.unknownOs') })
      : null
  const Icon = ok ? CheckCircle2 : entry.status === 'blocked' ? AlertTriangle : XCircle
  return (
    <li className="flex min-h-12 items-center gap-3.5 border-t border-[rgb(var(--border-secondary))] py-1.5 first:border-t-0">
      <Icon
        className={cn('h-5 w-5 flex-none', ok ? 'text-[rgb(var(--crayon-teal-ink))]' : 'text-[rgb(var(--state-danger-fg))]')}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <b className="block text-sm font-semibold">
          {ok ? t('security.page.signedIn') : t(`security.page.failure.${signInFailureKey(entry)}`)}
        </b>
        <span className="block text-sm text-[rgb(var(--text-secondary))]">
          {[when(entry.timestamp), device, entry.location].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{entry.ipAddress}</span>
    </li>
  )
}

function passwordLine(overview: SecurityOverview | undefined, t: (k: string, o?: Record<string, unknown>) => string, format: (iso: string, style: 'medium') => string): string {
  const base = t('security.page.passwordRule')
  if (!overview?.passwordLastChangedAt) return `${base} ${t('security.page.passwordDateUnknown')}`
  return `${base} ${t('security.page.passwordSet', { date: format(overview.passwordLastChangedAt, 'medium') })}`
}

const HISTORY_FIRST = 5
const HISTORY_MORE = 20

// ============================================================================
// PAGE
// ============================================================================

export default function SecurityPage() {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const { format } = useSchoolDate()
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const [sessionToRevoke, setSessionToRevoke] = useState<string | null>(null)
  const [confirmSignOutOthers, setConfirmSignOutOthers] = useState(false)
  const [settingUpTwoStep, setSettingUpTwoStep] = useState(false)
  const [confirmTwoStepOff, setConfirmTwoStepOff] = useState(false)

  const mfa = useMfaPreference()
  const twoStepOn = mfa.isSuccess ? isTotpOn(mfa.data) : undefined
  const disableTwoStep = useDisableTotp()
  const turnOffTwoStep = () =>
    disableTwoStep.mutate(undefined, {
      onSuccess: () => {
        setConfirmTwoStepOff(false)
        toast.success(t('security.twoStep.turnedOff'))
      },
    })
  const closeTwoStepOff = () => {
    setConfirmTwoStepOff(false)
    disableTwoStep.reset()
  }

  const overview = useQuery<SecurityOverview>({
    queryKey: ['security', user?.id],
    queryFn: () => usersService.getSecurityOverview(user!.id),
    enabled: !!user?.id,
    staleTime: 60 * 1000,
  })

  const sessions = useQuery<UserSession[]>({
    queryKey: ['security-sessions', user?.id],
    queryFn: () => usersService.getActiveSessions(user!.id),
    enabled: !!user?.id,
    staleTime: 30 * 1000,
  })
  // Never let an unexpected shape take the page down.
  const sessionList = Array.isArray(sessions.data) ? sessions.data : []
  const others = sessionList.filter((s) => !s.isCurrent)

  const invalidateSessions = () => {
    void queryClient.invalidateQueries({ queryKey: ['security-sessions', user?.id] })
    void queryClient.invalidateQueries({ queryKey: ['security', user?.id] })
  }

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => usersService.revokeSession(user!.id, sessionId),
    onSuccess: () => {
      toast.success(t('security.page.signedOutOne'))
      invalidateSessions()
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
  })

  const signOutOthersMutation = useMutation({
    // exceptCurrent=true: this device stays signed in.
    mutationFn: () => usersService.revokeAllSessions(user!.id, true),
    onSuccess: (res) => {
      toast.success(t('security.page.signedOutOthers', { count: res.revokedCount }))
      invalidateSessions()
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
  })

  const history = useInfiniteQuery({
    queryKey: ['login-history', user?.id],
    queryFn: ({ pageParam }) =>
      usersService.getLoginHistory(user!.id, { limit: pageParam ? HISTORY_MORE : HISTORY_FIRST, cursor: pageParam as string | undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: !!user?.id,
    staleTime: 30 * 1000,
  })
  const historyEntries = useMemo(() => history.data?.pages.flatMap((p) => p.entries) ?? [], [history.data?.pages])

  const handlePasswordSuccess = () => {
    toast.success(t('security.page.passwordChanged'))
    void overview.refetch()
  }

  if (overview.isLoading) return <SettingsSkeleton rows={4} className="mx-auto max-w-4xl px-7 py-6" />

  const twoStepAction = mfa.isPending ? null : mfa.isError ? (
    <Button variant="outline" size="sm" onClick={() => void mfa.refetch()}>
      {t('security.retry')}
    </Button>
  ) : twoStepOn ? (
    <>
      <StatusBadge tone="success">{t('security.page.on')}</StatusBadge>
      <Button variant="outline" size="sm" onClick={() => setConfirmTwoStepOff(true)}>
        {t('security.twoStep.turnOff')}
      </Button>
    </>
  ) : (
    <StatusBadge tone="warning">{t('security.page.off')}</StatusBadge>
  )

  return (
    <SettingsFrame title={t('security.page.title')} lead={t('security.page.lead')} width="narrow">
      {twoStepOn === false && (
        <InlineAlert variant="warning" title={t('security.page.offStripTitle')}>
          <span className="flex flex-wrap items-center justify-between gap-3">
            {user?.globalRole === 'TenantAdmin' ? t('security.page.offStripAdmin') : t('security.page.offStrip')}
            <Button size="sm" onClick={() => setSettingUpTwoStep(true)} disabled={!user?.email}>
              {t('security.twoStep.turnOn')}
            </Button>
          </span>
        </InlineAlert>
      )}
      {twoStepOn === true && (
        <InlineAlert variant="success" title={t('security.page.onStripTitle')}>
          {t('security.page.onStrip')}
        </InlineAlert>
      )}

      <SettingsCard title={t('security.page.howTitle')} description={user?.email}>
        <div>
          <SettingsRow
            title={t('security.password')}
            description={overview.isError ? t('security.page.passwordRule') : passwordLine(overview.data, t, format)}
            action={
              <Button variant="outline" size="sm" onClick={() => setShowPasswordModal(true)}>
                {t('security.changePassword')}
              </Button>
            }
          />
          <SettingsRow
            title={t('security.twoStep.title')}
            description={
              mfa.isPending
                ? t('security.twoStep.checking')
                : mfa.isError
                  ? t('security.twoStep.loadFailed')
                  : twoStepOn
                    ? t('security.twoStep.onDescription')
                    : t('security.twoStep.offDescription')
            }
            action={twoStepAction}
          />
        </div>
      </SettingsCard>

      <SettingsCard
        title={t('security.page.whereTitle')}
        description={t('security.page.whereSub')}
        actions={
          others.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => setConfirmSignOutOthers(true)} disabled={signOutOthersMutation.isPending}>
              {t('security.page.signOutEverywhereElse')}
            </Button>
          )
        }
      >
        {sessions.isLoading ? (
          <SettingsSkeleton rows={2} showHeader={false} />
        ) : sessions.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[rgb(var(--text-secondary))]">
            {t('security.sessionsError')}
            <Button variant="outline" size="sm" onClick={() => void sessions.refetch()}>
              {t('security.retry')}
            </Button>
          </div>
        ) : sessionList.length === 0 ? (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('security.noSessions')}</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {sessionList.map((s) => (
              <DeviceRow key={s.sessionId} session={s} onSignOut={setSessionToRevoke} busy={revokeMutation.isPending} />
            ))}
          </ul>
        )}
      </SettingsCard>

      <SettingsCard
        title={t('security.page.recentTitle')}
        description={t('security.page.recentSub')}
        footer={
          <>
            <span className="flex-1">{t('security.page.recentFoot')}</span>
            {history.hasNextPage && (
              <Button variant="ghost" size="sm" onClick={() => void history.fetchNextPage()} disabled={history.isFetchingNextPage}>
                {t('security.page.showMore', { count: HISTORY_MORE })}
              </Button>
            )}
          </>
        }
      >
        {history.isLoading ? (
          <SettingsSkeleton rows={3} showHeader={false} />
        ) : history.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[rgb(var(--text-secondary))]">
            {t('security.loginHistoryError')}
            <Button variant="outline" size="sm" onClick={() => void history.refetch()}>
              {t('security.retry')}
            </Button>
          </div>
        ) : historyEntries.length === 0 ? (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('security.noLoginHistory')}</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {historyEntries.map((entry) => (
              <SignInRow key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
      </SettingsCard>

      <PasswordChangeModal isOpen={showPasswordModal} onClose={() => setShowPasswordModal(false)} onSuccess={handlePasswordSuccess} />

      {settingUpTwoStep && user?.email && <TwoStepSetupModal accountName={user.email} onClose={() => setSettingUpTwoStep(false)} />}

      <Modal open={confirmTwoStepOff} onClose={closeTwoStepOff} title={t('security.twoStep.offConfirmTitle')} description={t('security.twoStep.offConfirmBody')} size="sm">
        {disableTwoStep.isError && <InlineAlert variant="danger">{t('security.twoStep.turnOffFailed')}</InlineAlert>}
        <ModalFooter>
          <Button variant="outline" onClick={closeTwoStepOff} disabled={disableTwoStep.isPending}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" isLoading={disableTwoStep.isPending} onClick={turnOffTwoStep}>
            {t('security.twoStep.turnOff')}
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        open={sessionToRevoke !== null}
        onClose={() => setSessionToRevoke(null)}
        title={t('security.signOutSessionConfirmTitle')}
        description={t('security.page.signOutOneBody')}
        size="sm"
      >
        <ModalFooter>
          <Button variant="outline" onClick={() => setSessionToRevoke(null)} disabled={revokeMutation.isPending}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            isLoading={revokeMutation.isPending}
            onClick={() => sessionToRevoke && revokeMutation.mutate(sessionToRevoke, { onSettled: () => setSessionToRevoke(null) })}
          >
            {t('security.signOutConfirm')}
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        open={confirmSignOutOthers}
        onClose={() => setConfirmSignOutOthers(false)}
        title={t('security.page.signOutEverywhereElse')}
        description={t('security.page.signOutOthersBody')}
        size="sm"
      >
        <ModalFooter>
          <Button variant="outline" onClick={() => setConfirmSignOutOthers(false)} disabled={signOutOthersMutation.isPending}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            isLoading={signOutOthersMutation.isPending}
            onClick={() => signOutOthersMutation.mutate(undefined, { onSettled: () => setConfirmSignOutOthers(false) })}
          >
            {t('security.signOutConfirm')}
          </Button>
        </ModalFooter>
      </Modal>
    </SettingsFrame>
  )
}
