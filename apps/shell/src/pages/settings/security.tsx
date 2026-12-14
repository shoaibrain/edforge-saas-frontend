/**
 * Sign-in & security (/settings/security), one page in the shape of a
 * personal security check: a status header (protected, one step to go, or
 * "we couldn't check"), how you sign in (password, two-step), where you're
 * signed in (grouped by browser and system), recent sign-ins, and a short
 * card on what EdForge does today.
 *
 * Honest copy: the password rule is the pool's (8+ with upper and lower case,
 * a digit and a symbol); changing the password does not sign out other
 * devices; sign-out takes effect within an hour because issued tokens live up
 * to 60 minutes; admins can read this sign-in list too. Two-step state comes
 * from Cognito only, and when Cognito can't be read the page says so. No
 * lost-phone or two-step reset promise until BA2.
 */

import { useState, useEffect, useMemo } from 'react'
import { useForm, FormProvider } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, Check, CheckCircle2, Clock, Eye, EyeOff, KeyRound, Laptop, Smartphone, X, XCircle } from 'lucide-react'
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { readApiError } from '@edforge/api-client/errors'
import { changePassword } from '@edforge/auth'
import { Button, InlineAlert, Modal, ModalFooter, Skeleton, StatusBadge } from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'
import { TextField } from '@/components/forms/fields'
import { TwoStepSetupModal } from '@/components/settings/TwoStepSetupModal'
import { SettingsCard, SettingsFrame } from '@/components/settings/SettingsShared'
import { useSetupBack } from './phone/shared'
import { DeviceList } from '@/components/settings/security/DeviceList'
import { useDeviceName } from '@/components/settings/security/useDeviceName'
import { IconTile, type IconTileTone } from '@/components/settings/security/IconTile'
import { ListSkeleton } from '@/components/settings/security/ListSkeleton'
import { SafetyCard } from '@/components/settings/security/SafetyCard'
import { SecurityRow } from '@/components/settings/security/SecurityRow'
import { SecurityStatusHeader } from '@/components/settings/security/SecurityStatusHeader'
import { useWhen } from '@/components/settings/security/useWhen'
import { isTotpOn, useDisableTotp, useMfaPreference } from '@/hooks/useMfa'
import { useAuthStore } from '@/stores/auth.store'
import { passwordChangeSchema, type PasswordChangeFormValues } from '@/schemas/person.schema'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { groupSessions, protectionStatus, signInFailureKey, type DeviceGroup } from '@/lib/settings/security'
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
      presentation="panel"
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
        className={cn('h-5 w-5 flex-none', ok ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--state-danger-fg))]')}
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

/** A card title with its coloured tile; the tile is hidden, so the region's name is the words. */
function TileTitle({ icon, tone, children }: { icon: typeof Clock; tone: IconTileTone; children: string }) {
  return (
    <>
      <IconTile icon={icon} tone={tone} />
      {children}
    </>
  )
}

const HISTORY_FIRST = 5
const HISTORY_MORE = 20

// ============================================================================
// PAGE
// ============================================================================

export default function SecurityPage() {
  const { t } = useTranslation('settings')
  const back = useSetupBack(t('root.back'), '/settings')
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const { format } = useSchoolDate()
  const deviceName = useDeviceName()
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const [groupToRevoke, setGroupToRevoke] = useState<DeviceGroup | null>(null)
  const [confirmSignOutOthers, setConfirmSignOutOthers] = useState(false)
  const [settingUpTwoStep, setSettingUpTwoStep] = useState(false)
  const [confirmTwoStepOff, setConfirmTwoStepOff] = useState(false)

  const mfa = useMfaPreference()
  const twoStepOn = mfa.isSuccess ? isTotpOn(mfa.data) : undefined
  const status = protectionStatus({ isPending: mfa.isPending, isError: mfa.isError, twoStepOn })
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
  const sessionList = useMemo(() => (Array.isArray(sessions.data) ? sessions.data : []), [sessions.data])
  const deviceGroups = useMemo(() => groupSessions(sessionList), [sessionList])
  const hasOthers = sessionList.some((s) => !s.isCurrent)

  const invalidateSessions = () => {
    void queryClient.invalidateQueries({ queryKey: ['security-sessions', user?.id] })
    void queryClient.invalidateQueries({ queryKey: ['security', user?.id] })
  }

  // A row can hold several sessions; each is ended with the one-session call. One failure
  // doesn't stop the rest (an expired session answers 404: it is already signed out).
  const revokeMutation = useMutation({
    mutationFn: async (sessionIds: string[]) => {
      const results = await Promise.allSettled(sessionIds.map((id) => usersService.revokeSession(user!.id, id)))
      const failed = results.filter((r) => r.status === 'rejected' && readApiError(r.reason).status !== 404)
      if (failed.length === results.length) throw (failed[0] as PromiseRejectedResult).reason
      return { done: results.length - failed.length, total: results.length }
    },
    onSuccess: ({ done, total }) => {
      if (done < total) toast.warning(t('security.v2.devices.signedOutSome', { count: done, total }))
      else toast.success(total > 1 ? t('security.v2.devices.signedOutGroup', { count: total }) : t('security.page.signedOutOne'))
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
    onSettled: invalidateSessions,
  })

  const signOutOthersMutation = useMutation({
    // exceptCurrent=true: this device stays signed in.
    mutationFn: () => usersService.revokeAllSessions(user!.id, true),
    onSuccess: (res) => {
      toast.success(t('security.page.signedOutOthers', { count: res.revokedCount }))
      invalidateSessions()
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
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
    <>
      <StatusBadge tone="warning">{t('security.page.off')}</StatusBadge>
      <Button variant="outline" size="sm" onClick={() => setSettingUpTwoStep(true)} disabled={!user?.email}>
        {t('security.twoStep.turnOn')}
      </Button>
    </>
  )

  const revokeCount = groupToRevoke?.sessions.length ?? 0

  return (
    <SettingsFrame title={t('security.page.title')} lead={t('security.page.lead')} width="narrow" back={back}>
      <SecurityStatusHeader
        status={status}
        isAdmin={user?.globalRole === 'TenantAdmin'}
        onTurnOn={() => setSettingUpTwoStep(true)}
        canTurnOn={!!user?.email}
        onRetry={() => void mfa.refetch()}
        retrying={mfa.isFetching}
      />

      <SettingsCard title={t('security.page.howTitle')} description={user?.email}>
        <div>
          <SecurityRow
            icon={KeyRound}
            tone="neutral"
            title={t('security.password')}
            description={
              overview.isPending && !!user?.id ? (
                <Skeleton className="mt-1.5 h-3.5 w-4/5" />
              ) : overview.isError ? (
                t('security.page.passwordRule')
              ) : (
                passwordLine(overview.data, t, format)
              )
            }
            action={
              <Button variant="outline" size="sm" onClick={() => setShowPasswordModal(true)}>
                {t('security.changePassword')}
              </Button>
            }
          />
          <SecurityRow
            icon={Smartphone}
            tone="neutral"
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
        title={
          <TileTitle icon={Laptop} tone="neutral">
            {t('security.page.whereTitle')}
          </TileTitle>
        }
        description={t('security.page.whereSub')}
        actions={
          hasOthers && (
            <Button variant="outline" size="sm" onClick={() => setConfirmSignOutOthers(true)} disabled={signOutOthersMutation.isPending}>
              {t('security.page.signOutEverywhereElse')}
            </Button>
          )
        }
      >
        {sessions.isPending ? (
          <ListSkeleton rows={2} label={t('security.v2.devices.loading')} />
        ) : sessions.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[rgb(var(--text-secondary))]">
            {t('security.sessionsError')}
            <Button variant="outline" size="sm" onClick={() => void sessions.refetch()}>
              {t('security.retry')}
            </Button>
          </div>
        ) : deviceGroups.length === 0 ? (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('security.noSessions')}</p>
        ) : (
          <DeviceList groups={deviceGroups} onSignOut={setGroupToRevoke} busy={revokeMutation.isPending} />
        )}
      </SettingsCard>

      <SettingsCard
        title={
          <TileTitle icon={Clock} tone="neutral">
            {t('security.page.recentTitle')}
          </TileTitle>
        }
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
        {history.isPending ? (
          <ListSkeleton rows={HISTORY_FIRST} label={t('security.v2.recent.loading')} />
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
          <>
            <ul className="m-0 list-none p-0">
              {historyEntries.map((entry) => (
                <SignInRow key={entry.id} entry={entry} />
              ))}
            </ul>
            {history.isFetchingNextPage && <ListSkeleton rows={2} label={t('security.v2.recent.loading')} />}
          </>
        )}
      </SettingsCard>

      <SafetyCard />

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
        open={groupToRevoke !== null}
        onClose={() => setGroupToRevoke(null)}
        title={revokeCount > 1 ? t('security.v2.devices.signOutGroupTitle', { device: groupToRevoke ? deviceName(groupToRevoke) : '' }) : t('security.signOutSessionConfirmTitle')}
        description={revokeCount > 1 ? t('security.v2.devices.signOutGroupBody', { count: revokeCount }) : t('security.page.signOutOneBody')}
        size="sm"
      >
        <ModalFooter>
          <Button variant="outline" onClick={() => setGroupToRevoke(null)} disabled={revokeMutation.isPending}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            isLoading={revokeMutation.isPending}
            onClick={() =>
              groupToRevoke &&
              revokeMutation.mutate(
                // Never this device, even if the server failed to mark it current.
                groupToRevoke.sessions.filter((s) => !s.isCurrent).map((s) => s.sessionId),
                { onSettled: () => setGroupToRevoke(null) },
              )
            }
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
