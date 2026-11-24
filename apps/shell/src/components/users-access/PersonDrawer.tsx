/**
 * One person beside the Users & Access list (`?person=<id>`): who they are and
 * their account, then Access, Invitations, Devices and the access timeline,
 * and Disable account… (or Enable account) at the foot. Esc closes it and
 * hands focus back to the row.
 */

import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { formatSchoolDate } from '@edforge/date-utils'
import { Avatar, Button, InlineAlert, Modal, ModalFooter, QuickLookPanel, isVersionConflict, onVersionConflict } from '@edforge/ui'
import { useUpdateUserStatus, useUser, useUsers, userKeys } from '@/hooks/useUsers'
import { accountRefusal, accountStatusOf } from '@/lib/person-access'
import { COUNT_PARAMS, PERSON_DRAWER_ID, personName, type SchoolNameOf, type Translate } from '@/lib/users-access'
import type { UserListItem, UserResponseDto } from '@/services/users.service'
import { PersonAccess } from './PersonAccess'
import { PersonDevices, PersonInvitations, PersonTimeline } from './PersonHistory'
import { AccountPill } from './PersonParts'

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

export function PersonDrawer({ userId, row, isSelf, schools, schoolName, t, language, sending, onResend, onClose, returnFocus }: PersonDrawerProps) {
  const detail = useUser(userId)
  const everyone = useUsers(COUNT_PARAMS)
  const nameOf = useMemo(() => {
    const names = new Map((everyone.data?.pages ?? []).flatMap((p) => p.items).map((u) => [u.userId, personName(u)]))
    return (id: string) => names.get(id)
  }, [everyone.data])
  const person: UserResponseDto | undefined = detail.data ?? row
  const panel = { label: t('usersAccess.drawer.label'), onClose, closeLabel: t('usersAccess.dialog.close'), returnFocus, className: PANEL }

  if (!person) {
    return (
      <div id={PERSON_DRAWER_ID}>
        <QuickLookPanel {...panel} title="…">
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
            <div className="h-40 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
          )}
        </QuickLookPanel>
      </div>
    )
  }

  const name = personName(person)
  const firstName = person.firstName || name
  const status = accountStatusOf(person)
  const lastIn = person.lastLoginAt
    ? t('usersAccess.drawer.lastIn', { date: formatSchoolDate(person.lastLoginAt, 'medium', { language, secondary: true }) })
    : t('usersAccess.lastSignIn.never')

  return (
    <div id={PERSON_DRAWER_ID}>
      <QuickLookPanel
        {...panel}
        title={person.email}
        status={<AccountPill status={status} t={t} />}
        top={
          <span className="flex items-center gap-3">
            <Avatar name={name} src={person.avatarUrl} size="md" aria-hidden />
            <span className="flex min-w-0 flex-col gap-0.5">
              <h2 className="truncate text-lg font-semibold text-[rgb(var(--text-primary))]">{name}</h2>
              <span className="text-sm text-[rgb(var(--text-secondary))]">{lastIn}</span>
            </span>
          </span>
        }
        footer={<AccountFooter person={person} name={name} disabled={status === 'disabled'} isSelf={isSelf} t={t} />}
      >
        <PersonAccess person={person} name={name} isSelf={isSelf} schools={schools} schoolName={schoolName} t={t} language={language} />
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

/** Disable account… (confirmed; the server may refuse) or, once disabled, Enable account. */
function AccountFooter({ person, name, disabled, isSelf, t }: { person: UserResponseDto; name: string; disabled: boolean; isSelf: boolean; t: Translate }) {
  const queryClient = useQueryClient()
  const mutation = useUpdateUserStatus()
  const [confirming, setConfirming] = useState(false)
  const [refusal, setRefusal] = useState<{ text: string; tone: 'danger' | 'info' | 'warning' } | null>(null)
  const reload = (message: string) => void onVersionConflict(queryClient, [userKeys.detail(person.userId), userKeys.lists()], message)

  const disable = () => {
    setRefusal(null)
    mutation.mutate(
      { userId: person.userId, status: 'inactive' },
      {
        onSuccess: () => {
          toast.success(t('usersAccess.drawer.account.disabled', { name }))
          setConfirming(false)
        },
        onError: (err) => {
          const known = accountRefusal(err)
          if (known?.tone === 'info') {
            reload(t(known.key))
            setConfirming(false)
            return
          }
          setRefusal(known ? { text: t(known.key, { name }), tone: known.tone } : { text: readApiError(err).message, tone: 'danger' })
        },
      },
    )
  }

  const enable = () =>
    mutation.mutate(
      { userId: person.userId, status: 'active' },
      {
        onSuccess: () => toast.success(t('usersAccess.drawer.account.enabled', { name })),
        onError: (err) => (isVersionConflict(err) ? reload(t('usersAccess.drawer.refusal.versionConflict')) : toast.error(readApiError(err).message)),
      },
    )

  return (
    <div className="flex items-center justify-between gap-3 border-t border-[rgb(var(--border-secondary))] pt-4">
      <p className="text-sm text-[rgb(var(--text-secondary))]">
        {disabled ? t('usersAccess.drawer.account.disabledNote') : isSelf ? t('usersAccess.drawer.refusal.self') : t('usersAccess.drawer.account.disableNote')}
      </p>
      {disabled ? (
        <Button variant="outline" className="flex-none" onClick={enable} isLoading={mutation.isPending}>{t('usersAccess.drawer.account.enable')}</Button>
      ) : (
        <Button variant="danger" className="flex-none" disabled={isSelf} onClick={() => setConfirming(true)}>{t('usersAccess.drawer.account.disable')}</Button>
      )}

      {confirming && (
        <Modal open onClose={() => setConfirming(false)} title={t('usersAccess.drawer.account.confirmTitle', { name })} description={t('usersAccess.drawer.account.confirmBody')} size="md">
          {refusal && <InlineAlert variant={refusal.tone}>{refusal.text}</InlineAlert>}
          <ModalFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>{t('usersAccess.dialog.cancel')}</Button>
            <Button variant="danger" onClick={disable} isLoading={mutation.isPending}>{t('usersAccess.drawer.account.confirmSubmit')}</Button>
          </ModalFooter>
        </Modal>
      )}
    </div>
  )
}
