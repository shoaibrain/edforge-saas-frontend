/**
 * One person beside the Users & Access list (`?person=<id>`): who they are and
 * their account, then Access, Invitations, Devices and the access timeline,
 * and Disable account… (or Enable account) at the foot. Esc closes it and
 * hands focus back to the row.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { readApiError } from '@edforge/api-client/errors'
import { formatSchoolDate } from '@edforge/date-utils'
import { Button, InlineAlert, PresenceDot, QuickLookPanel, Skeleton, SkeletonStatus, isPresenceOnline } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { PhotoAvatar } from '@/components/people/PhotoAvatar'
import { useUser, useUsers } from '@/hooks/useUsers'
import { accountStatusOf } from '@/lib/person-access'
import {
  COUNT_PARAMS,
  PERSON_DRAWER_ID,
  accountCensus,
  firstNameOf,
  isLastActiveAdmin,
  neverSignedIn,
  personName,
  type SchoolNameOf,
  type Translate,
} from '@/lib/users-access'
import type { UserListItem, UserResponseDto } from '@/services/users.service'
import { PersonAccess } from './PersonAccess'
import { PersonDevices, PersonInvitations, PersonTimeline } from './PersonHistory'
import { AccountPill } from './PersonParts'
import { DeleteAccountDialog, DisableAccountDialog } from './UserAccountDialogs'
import { useEnableAccount } from './useAccountWrites'

export interface PersonDrawerProps {
  userId: string
  /** The person's list row, shown while their full record loads. */
  row?: UserListItem
  isSelf: boolean
  schools: readonly { id: string; name: string }[]
  schoolName: SchoolNameOf
  t: Translate
  language: string
  sending: boolean
  onResend: (person: UserResponseDto) => void
  onClose: () => void
  returnFocus: () => void
}

const PANEL = 'xl:max-h-[calc(100vh-var(--shell-topbar-h,4rem)-3rem)] xl:overflow-y-auto'
/** Tailwind's `xl`: from here the panel sits beside the list; below it, above the list. */
const SIDE_BY_SIDE = '(min-width: 1280px)'

export function PersonDrawer({ userId, row, isSelf, schools, schoolName, t, language, sending, onResend, onClose, returnFocus }: PersonDrawerProps) {
  const detail = useUser(userId)
  const anchor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Above the list, the panel is off screen when the row clicked is further down.
    if (!window.matchMedia(SIDE_BY_SIDE).matches) anchor.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [])
  const everyone = useUsers(COUNT_PARAMS)
  const nameOf = useMemo(() => {
    const names = new Map((everyone.data?.pages ?? []).flatMap((p) => p.items).map((u) => [u.userId, personName(u)]))
    return (id: string) => names.get(id)
  }, [everyone.data])
  const census = useMemo(() => accountCensus(everyone.data?.pages), [everyone.data])
  const person: UserResponseDto | undefined = detail.data ?? row
  const panel = { label: t('usersAccess.drawer.label'), onClose, closeLabel: t('usersAccess.dialog.close'), returnFocus, className: PANEL }

  if (!person) {
    return (
      <div id={PERSON_DRAWER_ID} ref={anchor} className="scroll-mt-4">
        <QuickLookPanel {...panel} title={detail.isError ? t('usersAccess.drawer.label') : '…'}>
          {detail.isError ? (
            <InlineAlert variant="danger">
              <span className="flex flex-wrap items-center justify-between gap-3">
                {readApiError(detail.error).status === 404 ? t('usersAccess.drawer.notFound') : t('usersAccess.drawer.loadFailed')}
                {readApiError(detail.error).status !== 404 && (
                  <Button variant="outline" size="sm" onClick={() => void detail.refetch()}>{t('usersAccess.error.retry')}</Button>
                )}
              </span>
            </InlineAlert>
          ) : (
            <SkeletonStatus>
              <Skeleton className="h-40 rounded-xl" />
            </SkeletonStatus>
          )}
        </QuickLookPanel>
      </div>
    )
  }

  const name = personName(person)
  const firstName = firstNameOf(person)
  const status = accountStatusOf(person)
  const lastAdmin = isLastActiveAdmin({ globalRole: person.globalRole, accountStatus: status }, census)
  const lastIn = person.lastLoginAt
    ? t('usersAccess.drawer.lastIn', { date: formatSchoolDate(person.lastLoginAt, 'medium', { language, secondary: true }) })
    : t('usersAccess.lastSignIn.never')

  return (
    <div id={PERSON_DRAWER_ID} ref={anchor} className="scroll-mt-4">
      <QuickLookPanel
        {...panel}
        top={
          <>
            <span className="flex items-center gap-3">
              <PhotoAvatar name={name} photoUrl={person.photoUrl} src={personPicture('user', person.userId, person.avatarUrl)} size="md" aria-hidden />
              <span className="flex min-w-0 flex-col gap-0.5">
                <h2 className="truncate text-lg font-semibold text-[rgb(var(--text-primary))]">{name}</h2>
                <span className="truncate text-sm text-[rgb(var(--text-secondary))]">{person.email}</span>
              </span>
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <AccountPill status={status} t={t} />
              <PresenceDot
                online={isPresenceOnline((person as UserResponseDto & { lastSeenAt?: string }).lastSeenAt ?? person.lastLoginAt)}
                label={lastIn}
              />
            </span>
          </>
        }
        footer={
          <AccountFooter
            person={person}
            disabled={status === 'disabled'}
            waiting={neverSignedIn({ accountStatus: status, lastLoginAt: person.lastLoginAt })}
            isSelf={isSelf}
            isLastAdmin={lastAdmin}
            onRemoved={onClose}
            t={t}
          />
        }
      >
        <PersonAccess
          person={person}
          name={name}
          isSelf={isSelf}
          isLastAdmin={lastAdmin}
          disabled={status === 'disabled'}
          schools={schools}
          schoolName={schoolName}
          t={t}
          language={language}
        />
        <PersonInvitations
          userId={userId}
          name={name}
          firstName={firstName}
          status={status}
          sending={sending}
          onResend={() => onResend(person)}
          nameOf={nameOf}
          t={t}
          language={language}
        />
        <PersonDevices userId={userId} name={name} status={status} t={t} language={language} />
        <PersonTimeline userId={userId} t={t} language={language} schoolName={schoolName} />
      </QuickLookPanel>
    </div>
  )
}

/**
 * The account's foot (N3): Cancel invitation for someone who never signed in,
 * Disable account (confirmed; the server may refuse) for an active account,
 * Enable account once disabled. Not for your own account, nor for the last
 * active organization admin.
 */
function AccountFooter({
  person,
  disabled,
  waiting,
  isSelf,
  isLastAdmin,
  onRemoved,
  t,
}: {
  person: UserResponseDto
  disabled: boolean
  waiting: boolean
  isSelf: boolean
  isLastAdmin: boolean
  onRemoved: () => void
  t: Translate
}) {
  const [confirming, setConfirming] = useState<'disable' | 'cancel' | 'remove' | null>(null)
  const { enable, enablingId } = useEnableAccount(t)
  const name = personName(person)
  const note = disabled
    ? t('usersAccess.drawer.account.disabledNote')
    : isSelf
      ? t('usersAccess.refusal.self')
      : isLastAdmin
        ? t('usersAccess.refusal.lastTenantAdmin', { name })
        : waiting
          ? t('usersAccess.drawer.account.cancelNote')
          : t('usersAccess.drawer.account.disableNote')

  const canPurgeUnused = !person.lastLoginAt && !person.staffId && !isSelf && !isLastAdmin

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgb(var(--border-secondary))] pt-4">
      <p className="min-w-[12rem] flex-1 text-sm text-[rgb(var(--text-secondary))]">{note}</p>
      {disabled ? (
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {canPurgeUnused && (
            <Button variant="danger" onClick={() => setConfirming('remove')}>{t('usersAccess.remove.action')}</Button>
          )}
          <Button variant="outline" onClick={() => enable(person)} isLoading={enablingId === person.userId}>{t('usersAccess.drawer.account.enable')}</Button>
        </div>
      ) : waiting ? (
        <Button variant="danger" className="flex-none" disabled={isSelf} onClick={() => setConfirming('cancel')}>{t('usersAccess.actions.cancelInvite')}</Button>
      ) : (
        <Button variant="danger" className="flex-none" disabled={isSelf || isLastAdmin} onClick={() => setConfirming('disable')}>{t('usersAccess.drawer.account.disable')}</Button>
      )}
      {confirming === 'disable' && <DisableAccountDialog person={person} t={t} onClose={() => setConfirming(null)} />}
      {confirming === 'cancel' && <DeleteAccountDialog person={person} t={t} onClose={() => setConfirming(null)} />}
      {confirming === 'remove' && <DeleteAccountDialog person={person} purge onRemoved={onRemoved} t={t} onClose={() => setConfirming(null)} />}
    </div>
  )
}
