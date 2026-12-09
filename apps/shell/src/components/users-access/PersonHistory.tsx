/**
 * The drawer's history blocks: the invitations sent (with Resend, disabled
 * and explained once the person has signed in), the devices signed in now
 * (with Sign out everywhere…), and the access timeline with Show older.
 */

import { useEffect, useMemo, useState } from 'react'
import { Monitor, Smartphone, Tablet } from 'lucide-react'
import { toast } from 'sonner'
import type { AccountStatus } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import { formatSchoolDate } from '@edforge/date-utils'
import { ActivityTimeline, Button, InlineAlert, Modal, ModalFooter, QuickLookBlock } from '@edforge/ui'
import { useRevokeUserSessions, useUserInvitations, useUserSessions, useUserTimeline } from '@/hooks/useUsers'
import { activeSessions, deviceName, timelineItems } from '@/lib/person-access'
import { inviteActionOf, type SchoolNameOf, type Translate } from '@/lib/users-access'
import { DateStack } from './PersonParts'

const QUIET = 'text-sm text-[rgb(var(--text-secondary))]'

function LoadFailed({ text, retry, t }: { text: string; retry: () => void; t: Translate }) {
  return (
    <p className={QUIET}>
      {text}{' '}
      <Button variant="link" size="sm" className="h-auto px-0" onClick={retry}>{t('usersAccess.error.retry')}</Button>
    </p>
  )
}

const Loading = () => <div className="h-10 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" aria-busy="true" />

// ============================================================================
// INVITATIONS
// ============================================================================

export function PersonInvitations({
  userId,
  name,
  firstName,
  status,
  sending,
  onResend,
  nameOf,
  t,
  language,
}: {
  userId: string
  name: string
  firstName: string
  status: AccountStatus
  sending: boolean
  onResend: () => void
  nameOf: (userId: string) => string | undefined
  t: Translate
  language: string
}) {
  const invites = useUserInvitations(userId)
  const action = inviteActionOf(status)
  const items = invites.data?.items ?? []
  const why = status === 'active' ? t('usersAccess.refusal.alreadyActive', { name: firstName }) : status === 'disabled' ? t('usersAccess.refusal.disabled', { name: firstName }) : null

  return (
    <QuickLookBlock
      title={t('usersAccess.drawer.invite.title')}
      aside={
        <Button variant="outline" size="sm" disabled={!action} isLoading={sending} onClick={onResend} aria-label={t(`usersAccess.drawer.invite.${action ?? 'resend'}For`, { name })}>
          {t(`usersAccess.drawer.invite.${action ?? 'resend'}`)}
        </Button>
      }
    >
      {why && <p className={QUIET}>{why}</p>}
      {invites.isPending ? (
        <Loading />
      ) : invites.isError ? (
        <LoadFailed text={t('usersAccess.drawer.invite.loadFailed')} retry={() => void invites.refetch()} t={t} />
      ) : items.length === 0 ? (
        <p className={QUIET}>{t('usersAccess.drawer.invite.none')}</p>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {items.map((invite, i) => {
            const sender = nameOf(invite.sentBy)
            const what = t(`usersAccess.drawer.invite.kind.${invite.kind}`)
            const lapse = i === 0 && (status === 'invited' || status === 'expired') ? formatSchoolDate(invite.expiresAt, 'monthDay', { language }) : null
            return (
              <li key={invite.invitationId} className="flex items-start justify-between gap-3 text-sm">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[rgb(var(--text-primary))]">{sender ? t('usersAccess.drawer.timeline.by', { what, name: sender }) : what}</span>
                  {lapse && <span className="text-xs text-[rgb(var(--text-secondary))]">{t(`usersAccess.drawer.invite.${status === 'invited' ? 'lasts' : 'lapsed'}`, { date: lapse })}</span>}
                </span>
                <DateStack at={invite.sentAt} language={language} className="items-end text-right" />
              </li>
            )
          })}
        </ol>
      )}
    </QuickLookBlock>
  )
}

// ============================================================================
// DEVICES
// ============================================================================

const DEVICE_ICON = { mobile: Smartphone, tablet: Tablet } as const

export function PersonDevices({ userId, name, status, t, language }: { userId: string; name: string; status: AccountStatus; t: Translate; language: string }) {
  const sessions = useUserSessions(userId)
  const revoke = useRevokeUserSessions()
  const [confirming, setConfirming] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const live = useMemo(() => activeSessions(sessions.data?.sessions), [sessions.data])

  const signOut = () => {
    setFailure(null)
    revoke.mutate(userId, {
      onSuccess: ({ revokedCount }) => {
        toast.success(revokedCount > 0 ? t('usersAccess.drawer.devices.signedOut', { name, count: revokedCount }) : t('usersAccess.drawer.devices.signedOutNone', { name }))
        setConfirming(false)
      },
      onError: (err) => setFailure(readApiError(err).message),
    })
  }

  return (
    <QuickLookBlock
      title={t('usersAccess.drawer.devices.title')}
      aside={
        <Button variant="outline" size="sm" className="text-[rgb(var(--state-danger-fg))]" disabled={status !== 'active'} onClick={() => setConfirming(true)}>
          {t('usersAccess.drawer.devices.signOutAll')}
        </Button>
      }
    >
      {sessions.isPending ? (
        <Loading />
      ) : sessions.isError ? (
        <LoadFailed text={t('usersAccess.drawer.devices.loadFailed')} retry={() => void sessions.refetch()} t={t} />
      ) : (
        <>
          <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
            {live.length > 0 ? t('usersAccess.drawer.devices.count', { count: live.length }) : t('usersAccess.drawer.devices.noneNow')}
          </p>
          {live.length > 0 && (
            <ul className="flex flex-col gap-2.5">
              {live.map((s) => {
                const Icon = DEVICE_ICON[s.deviceInfo?.deviceType as keyof typeof DEVICE_ICON] ?? Monitor
                const seen = s.lastActiveAt
                  ? t('usersAccess.drawer.devices.active', { date: formatSchoolDate(s.lastActiveAt, 'medium', { language, secondary: true }) })
                  : t('usersAccess.drawer.devices.since', { date: formatSchoolDate(s.createdAt, 'medium', { language, secondary: true }) })
                return (
                  <li key={s.sessionId} className="flex items-center gap-3 text-sm">
                    <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]" aria-hidden="true">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium text-[rgb(var(--text-primary))]">{deviceName(s.deviceInfo, t)}</span>
                      <span className="text-xs text-[rgb(var(--text-secondary))]">{seen}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {confirming && (
        <Modal presentation="auto" open onClose={() => setConfirming(false)} title={t('usersAccess.drawer.devices.confirmTitle', { name })} description={t('usersAccess.drawer.devices.confirmBody')} size="md">
          {failure && <InlineAlert variant="danger">{failure}</InlineAlert>}
          <ModalFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>{t('usersAccess.dialog.cancel')}</Button>
            <Button variant="danger" onClick={signOut} isLoading={revoke.isPending}>{t('usersAccess.drawer.devices.confirmSubmit')}</Button>
          </ModalFooter>
        </Modal>
      )}
    </QuickLookBlock>
  )
}

// ============================================================================
// ACCESS TIMELINE
// ============================================================================

export function PersonTimeline({ userId, t, language, schoolName }: { userId: string; t: Translate; language: string; schoolName: SchoolNameOf }) {
  const timeline = useUserTimeline(userId)
  const { data, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = timeline
  const pages = data?.pages
  const items = useMemo(() => timelineItems(pages?.flatMap((p) => p.items) ?? [], { t, language, schoolName }), [pages, t, language, schoolName])
  const incomplete = pages?.some((p) => (p.incomplete?.length ?? 0) > 0) ?? false

  // A page may come back empty while the server still has older entries: follow it on.
  const last = pages?.[pages.length - 1]
  useEffect(() => {
    if (last && last.items.length === 0 && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage()
  }, [last, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])

  return (
    <QuickLookBlock title={t('usersAccess.drawer.timeline.title')}>
      {timeline.isPending ? (
        <Loading />
      ) : timeline.isError && !pages ? (
        <LoadFailed text={t('usersAccess.drawer.timeline.loadFailed')} retry={() => void timeline.refetch()} t={t} />
      ) : (
        <ActivityTimeline
          label={t('usersAccess.drawer.timeline.title')}
          items={items}
          empty={t('usersAccess.drawer.timeline.empty')}
          hasMore={hasNextPage}
          onShowOlder={() => void fetchNextPage()}
          loadingOlder={isFetchingNextPage}
          showOlderLabel={t('usersAccess.drawer.timeline.showOlder')}
          notice={
            <>
              {incomplete && <p className="text-xs text-[rgb(var(--text-secondary))]">{t('usersAccess.drawer.timeline.incomplete')}</p>}
              {isFetchNextPageError && <p className="text-xs text-[rgb(var(--state-danger-fg))]">{t('usersAccess.drawer.timeline.olderFailed')}</p>}
            </>
          }
        />
      )}
    </QuickLookBlock>
  )
}
