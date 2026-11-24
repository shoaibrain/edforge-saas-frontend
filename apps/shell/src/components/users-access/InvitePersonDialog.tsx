/**
 * Invite a person from the Users & Access header: their email and name,
 * Standard user or Tenant admin, and an optional school role. `POST /users`
 * creates the account and the server emails the invite; the school role is a
 * second call, so when only that fails the person still exists and their
 * drawer opens to add it there.
 */

import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { Controller, FormProvider, TextField, useForm, zodResolver } from '@edforge/forms'
import { formatSchoolDate } from '@edforge/date-utils'
import { Button, InlineAlert, Modal, ModalFooter, RadioGroupField, Select } from '@edforge/ui'
import type { IdempotencyKeys } from '@edforge/api-client/idempotency'
import type { AbacSchoolRole } from '@aibrains/shared-types'
import type { GlobalRole } from '@edforge/types'
import { useInvitePerson, useUsers } from '@/hooks/useUsers'
import { STAFF_SCHOOL_ROLES } from '@/lib/person-access'
import { COUNT_PARAMS, inviteExpiresAt, inviteFailure, personName, type InviteFailure, type Translate } from '@/lib/users-access'

const K = 'usersAccess.invitePerson.'
const FORM_ID = 'invite-person-form'
const ACCESS_ID = 'invite-access'

const ACCESS: readonly { role: GlobalRole; help: string }[] = [
  { role: 'StandardUser', help: 'standardHelp' },
  { role: 'TenantAdmin', help: 'adminHelp' },
]

function inviteSchema(t: Translate) {
  const name = z.string().trim().min(2, t(`${K}nameLength`)).max(50, t(`${K}nameLength`))
  return z
    .object({
      email: z.string().trim().min(1, t(`${K}emailRequired`)).email(t(`${K}emailInvalid`)),
      firstName: name,
      lastName: name,
      globalRole: z.enum(['StandardUser', 'TenantAdmin']),
      schoolId: z.string(),
      role: z.string(),
    })
    .refine((v) => !v.schoolId || v.role !== '', { path: ['role'], message: t(`${K}roleRequired`) })
}

type InviteValues = z.infer<ReturnType<typeof inviteSchema>>

type Alert = Exclude<InviteFailure['kind'], 'emailInUse'> | 'failed'

const ALERT_TONE: Record<Alert, 'danger' | 'warning'> = { keyInvalid: 'danger', keyReused: 'warning', invalid: 'danger', failed: 'danger' }

export interface InvitePersonDialogProps {
  schools: readonly { id: string; name: string }[]
  /** Held by the page, so a retry after a lost answer reuses its key even from a reopened dialog. */
  keys: IdempotencyKeys
  t: Translate
  language: string
  onClose: () => void
  /** The account exists: open the person's drawer. */
  onInvited: (userId: string) => void
  /** The email already has an account: show the list filtered to it. */
  onFind: (email: string) => void
}

export function InvitePersonDialog({ schools, keys, t, language, onClose, onInvited, onFind }: InvitePersonDialogProps) {
  const schema = useMemo(() => inviteSchema(t), [t])
  const methods = useForm<InviteValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', firstName: '', lastName: '', globalRole: 'StandardUser', schoolId: '', role: '' },
  })
  const { clearErrors, control, handleSubmit, setError, setValue, watch } = methods
  const invite = useInvitePerson(keys)
  const everyone = useUsers(COUNT_PARAMS)
  const [alert, setAlert] = useState<Alert | null>(null)
  const [taken, setTaken] = useState<string | null>(null)
  const schoolId = watch('schoolId')
  const findEmail = taken === watch('email').trim().toLowerCase() ? taken : null

  /** The server never names who holds an email; the list already read may. */
  const holderOf = (email: string) => {
    const holder = everyone.data?.pages.flatMap((p) => p.items).find((u) => u.email.toLowerCase() === email)
    return holder && personName(holder)
  }

  const submit = handleSubmit((values) => {
    setAlert(null)
    setTaken(null)
    const person = { email: values.email.toLowerCase(), firstName: values.firstName, lastName: values.lastName, globalRole: values.globalRole }
    const schoolRole = values.schoolId && values.role ? { schoolId: values.schoolId, role: values.role as AbacSchoolRole } : undefined
    invite.mutate(
      { person, schoolRole },
      {
        onSuccess: ({ user, roleError }) => {
          const sent = t('usersAccess.invite.sent', { name: personName(user), date: formatSchoolDate(inviteExpiresAt(user), 'medium', { language }) })
          if (roleError) toast.warning(sent, { description: t(`${K}roleNotAdded`) })
          else toast.success(sent)
          onInvited(user.userId)
        },
        onError: (err) => {
          const failure = inviteFailure(err)
          if (failure?.kind === 'emailInUse') {
            const holder = holderOf(person.email)
            setTaken(person.email)
            setError('email', { type: 'server', message: holder ? t(`${K}emailInUse`, { name: holder }) : t(`${K}emailInUseUnknown`) }, { shouldFocus: true })
          } else if (failure?.kind === 'invalid' && failure.fields.length > 0) {
            for (const field of failure.fields) setError(field, { type: 'server', message: t(field === 'email' ? `${K}emailInvalid` : `${K}nameLength`) })
          } else {
            setAlert(failure?.kind ?? 'failed')
          }
        },
      },
    )
  })

  const close = () => {
    if (!invite.isPending) onClose()
  }

  return (
    <Modal open onClose={close} title={t(`${K}title`)} description={t(`${K}intro`)} size="lg">
      <FormProvider {...methods}>
        <form id={FORM_ID} onSubmit={submit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col items-start gap-1">
            <TextField name="email" type="email" label={t(`${K}email`)} required autoFocus autoComplete="off" className="w-full" />
            {findEmail && (
              <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => onFind(findEmail)}>
                {t(`${K}showInList`)}
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField name="firstName" label={t(`${K}firstName`)} required autoComplete="off" />
            <TextField name="lastName" label={t(`${K}lastName`)} required autoComplete="off" />
          </div>
          <Controller
            name="globalRole"
            control={control}
            render={({ field }) => (
              <RadioGroupField
                controlId={ACCESS_ID}
                label={t(`${K}access`)}
                optionalText={null}
                radioGroupProps={{
                  name: field.name,
                  value: field.value,
                  onChange: field.onChange,
                  variant: 'card',
                  'aria-labelledby': `${ACCESS_ID}-label`,
                  options: ACCESS.map((a) => ({ value: a.role, label: t(`usersAccess.globalRole.${a.role}`), description: t(`${K}${a.help}`) })),
                }}
              />
            )}
          />
          {schools.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Controller
                name="schoolId"
                control={control}
                render={({ field }) => (
                  <Select
                    label={t(`${K}school`)}
                    optionalText={t(`${K}optional`)}
                    helperText={t(`${K}schoolHelp`)}
                    clearable
                    value={field.value || null}
                    onChange={(v) => {
                      field.onChange(v ?? '')
                      setValue('role', '')
                      clearErrors('role')
                    }}
                    placeholder={t('usersAccess.drawer.roles.pickSchool')}
                    options={schools.map((s) => ({ value: s.id, label: s.name }))}
                  />
                )}
              />
              <Controller
                name="role"
                control={control}
                render={({ field, fieldState }) => (
                  <Select
                    label={t(`${K}role`)}
                    required={!!schoolId}
                    optionalText={null}
                    disabled={!schoolId}
                    helperText={schoolId ? undefined : t(`${K}roleAfterSchool`)}
                    error={fieldState.error?.message}
                    value={field.value || null}
                    onChange={(v) => field.onChange(v ?? '')}
                    placeholder={t('usersAccess.drawer.roles.pickRole')}
                    options={STAFF_SCHOOL_ROLES.map((r) => ({ value: r, label: t(`usersAccess.schoolRole.${r}`) }))}
                  />
                )}
              />
            </div>
          )}
          {alert && <InlineAlert variant={ALERT_TONE[alert]}>{t(`${K}${alert}`)}</InlineAlert>}
        </form>
      </FormProvider>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={invite.isPending}>{t('usersAccess.dialog.cancel')}</Button>
        <Button type="submit" form={FORM_ID} isLoading={invite.isPending}>{t(`${K}submit`)}</Button>
      </ModalFooter>
    </Modal>
  )
}
