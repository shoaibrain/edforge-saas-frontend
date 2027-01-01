/**
 * Rebind a staff member's login to an existing unlinked user account
 * (e.g. an Organization Admin / TenantAdmin who also teaches at a school,
 * or replacing an unused/expired invite without losing staff class assignments).
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { Button, Drawer, InlineAlert } from '@edforge/ui'
import { Field, Input, Switch } from '@edforge/ui/forms'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { listUnlinkedActiveUsers, rebindStaffLogin } from '../../services/staff.service'

export interface RebindLoginDialogProps {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'email' | 'userId' | 'accessStatus'>
  onClose: () => void
}

export function RebindLoginDialog({ staff, onClose }: RebindLoginDialogProps) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [selectedUserId, setSelectedUserId] = useState('')
  const [confirmUnlinkActive, setConfirmUnlinkActive] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  // The server also asks for the confirmation when a disabled login signed in before.
  const [serverAsksConfirm, setServerAsksConfirm] = useState(false)

  const usersQuery = useQuery({
    queryKey: ['staff-rebind-users', search],
    queryFn: () => listUnlinkedActiveUsers(search),
  })

  const mutation = useMutation({
    mutationFn: () =>
      rebindStaffLogin(staff.staffId, {
        targetUserId: selectedUserId,
        confirmUnlinkActive: confirmUnlinkActive || undefined,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['staff'] })
      void queryClient.invalidateQueries({ queryKey: ['users'] })
      toast.success(`Linked ${staff.firstName} ${staff.lastSurname} to ${res.email}`)
      onClose()
    },
    onError: (err) => {
      const parsed = readApiError(err)
      if (parsed.code === 'OLD_LOGIN_ACTIVE') {
        setServerAsksConfirm(true)
        setErrorMessage('The current login has already signed in. Check the confirmation box below to unlink it and switch.')
      } else {
        setErrorMessage(parsed.message ?? 'Could not switch login')
      }
    },
  })

  const name = `${staff.firstName} ${staff.lastSurname}`.trim()
  const users = usersQuery.data ?? []

  return (
    <Drawer
      open
      presentation="auto"
      sheetHeight="auto"
      onClose={() => { if (!mutation.isPending) onClose() }}
      title={`Switch login for ${name}`}
      description={`Link ${name}'s staff record (keeping all school and class assignments) to an existing account in People & Access.`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
          <Button
            onClick={() => { setErrorMessage(null); mutation.mutate() }}
            disabled={!selectedUserId || mutation.isPending}
            isLoading={mutation.isPending}
          >
            Link account
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {errorMessage && <InlineAlert variant="danger" title="Could not switch login">{errorMessage}</InlineAlert>}

        <Field label="Find unlinked user account" controlId="rebind-user-search">
          <Input
            id="rebind-user-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
          />
        </Field>

        <div className="max-h-64 overflow-y-auto rounded-lg border border-[rgb(var(--border-secondary))] divide-y divide-[rgb(var(--border-secondary))]">
          {usersQuery.isLoading ? (
            <p className="p-3 text-sm text-[rgb(var(--text-tertiary))]">Loading unlinked accounts…</p>
          ) : usersQuery.isError ? (
            <div className="p-3">
              <InlineAlert variant="danger" title="Could not load accounts">
                {readApiError(usersQuery.error).message ?? 'Failed to load unlinked accounts'}
              </InlineAlert>
            </div>
          ) : users.length === 0 ? (
            <p className="p-3 text-sm text-[rgb(var(--text-tertiary))]">No unlinked active user accounts found.</p>
          ) : (
            users.map((u) => {
              const label = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email
              const active = selectedUserId === u.userId
              return (
                <button
                  key={u.userId}
                  type="button"
                  onClick={() => setSelectedUserId(u.userId)}
                  className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-sm transition ${
                    active ? 'bg-[rgb(var(--tint-subtle))] font-medium' : 'hover:bg-[rgb(var(--surface-secondary))]'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[rgb(var(--text-primary))]">{label}</span>
                    <span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">{u.email}</span>
                  </span>
                  <span className="ml-2 shrink-0 text-xs text-[rgb(var(--text-secondary))]">
                    {u.globalRole === 'TenantAdmin' ? 'Organization admin' : u.accountStatus ?? u.status}
                  </span>
                </button>
              )
            })
          )}
        </div>

        {(staff.accessStatus === 'active' || serverAsksConfirm) && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[rgb(var(--border-secondary))] px-3 py-2.5">
            <span className="text-xs text-[rgb(var(--text-secondary))]">
              Confirm unlinking the current login ({staff.email}) from this staff record.
            </span>
            <Switch
              checked={confirmUnlinkActive}
              onChange={setConfirmUnlinkActive}
              aria-label="Confirm unlinking the current login"
            />
          </div>
        )}
      </div>
    </Drawer>
  )
}
