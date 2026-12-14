/**
 * Your profile (/settings/account, C-02): one screen of read-only inset
 * groups (Name, Contact, Address, Your roles, Your account). Name, Contact
 * and Address each edit in a side panel (a sheet on a phone); only the
 * fields that changed are sent.
 *
 * The address follows the archetype. PABSON writes Nepal's fields
 * (province, district, municipality, ward, street or tole, landmark; #1628
 * R4B-6) and mirrors province and municipality into state and city for
 * older readers; nothing is packed into street2. GENERIC keeps street,
 * city, state, postal code and country, plus a landmark. An address needs a
 * street, or a ward and a municipality. The photo uploads in place (R4B-6).
 */

import { useMemo, useState } from 'react'
import { useForm, FormProvider, useWatch, type FieldErrors } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, ListRow, Modal, ModalFooter, StatusBadge, isVersionConflict, onVersionConflict } from '@edforge/ui'
import { formatSchoolTime, localDigits, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { TextField, SelectField } from '@/components/forms/fields'
import { useAuthStore } from '@/stores/auth.store'
import { useCurrentUserProfile } from '@/hooks/useCurrentUserAvatar'
import { ProfilePhoto } from '@/components/settings/ProfilePhoto'
import { isTotpOn, useMfaPreference } from '@/hooks/useMfa'
import { useShell } from '@/lib/shell-context'
import { useArchetype } from '@/lib/settings/archetype'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import type { UserProfileFormValues } from '@/schemas/person.schema'
import { COUNTRIES, PROVINCES, displayNameOf, formValuesOf, profileFormSchema, profilePatch, withGeneralFields } from '@/lib/settings/profile'
import { rolesAt } from '@/lib/shell-people'
import { SettingsCard, SettingsFrame, SettingsFrameSkeleton } from '@/components/settings/SettingsShared'
import { useSetupBack } from './phone/shared'
import { usersService, type UpdateUserDto, type UserResponseDto } from '@/services/users.service'

type Group = 'name' | 'contact' | 'address'

function AddressFields() {
  const { t } = useTranslation('settings')
  const archetype = useArchetype()
  const province = useWatch<UserProfileFormValues, 'address.province'>({ name: 'address.province' })

  if (archetype === 'PABSON') {
    const provinceOptions = [
      { value: '', label: t('account.page.chooseProvince') },
      ...PROVINCES.map((p) => ({ value: p, label: t(`account.page.provinces.${p}`) })),
      // A value saved before this list existed stays selectable, so it is never lost.
      ...(province && !(PROVINCES as readonly string[]).includes(province) ? [{ value: province, label: province }] : []),
    ]
    return (
      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 2xl:grid-cols-2">
        <SelectField name="address.province" label={t('account.page.province')} options={provinceOptions} />
        <TextField name="address.district" label={t('account.page.district')} />
        <TextField name="address.municipality" label={t('account.page.municipality')} />
        <TextField name="address.wardNumber" label={t('account.page.ward')} />
        <TextField name="address.street" label={t('account.page.streetOrTole')} className="2xl:col-span-2" />
        <TextField name="address.landmark" label={t('account.page.landmark')} helperText={t('account.page.landmarkHelp')} className="2xl:col-span-2" />
      </div>
    )
  }

  if (archetype === 'GENERIC') {
    const countryOptions = [
      { value: '', label: t('account.form.selectCountry') },
      ...COUNTRIES.map((code) => ({ value: code, label: t(`account.page.countries.${code}`) })),
    ]
    return (
      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 2xl:grid-cols-2">
        <TextField name="address.street" label={t('account.street')} className="2xl:col-span-2" />
        <TextField name="address.city" label={t('account.city')} />
        <TextField name="address.state" label={t('account.page.stateOrRegion')} />
        <TextField name="address.postalCode" label={t('account.postalCode')} />
        <SelectField name="address.country" label={t('account.country')} options={countryOptions} />
        <TextField name="address.landmark" label={t('account.page.landmark')} helperText={t('account.page.landmarkHelp')} className="2xl:col-span-2" />
      </div>
    )
  }

  // The archetype can't be read (only organization admins may read the tenant):
  // labels true for both layouts, on the same three fields. Postal code and country
  // are kept as they are, since the whole address is sent.
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 2xl:grid-cols-2">
      <TextField name="address.street" label={t('account.page.street')} className="2xl:col-span-2" />
      <TextField name="address.city" label={t('account.page.cityOrMunicipality')} />
      <TextField name="address.state" label={t('account.page.stateOrProvince')} />
      <TextField name="address.landmark" label={t('account.page.landmark')} helperText={t('account.page.landmarkHelp')} className="2xl:col-span-2" />
    </div>
  )
}

/** The saved address as one line, in the archetype's own order; empty parts are left out. */
function useAddressLine(values: UserProfileFormValues): string {
  const { t, i18n } = useTranslation('settings')
  const archetype = useArchetype()
  const a = values.address ?? {}
  const provinceOf = (v?: string) => (v && (PROVINCES as readonly string[]).includes(v) ? t(`account.page.provinces.${v}`) : v)
  const province = provinceOf(a.province || a.state)
  const ward = a.wardNumber ? t('account.page.wardOf', { n: localDigits(a.wardNumber, i18n.language === 'ne' ? 'ne' : 'en') }) : ''
  const municipality = [a.municipality || a.city, ward].filter(Boolean).join(' ')
  const country = a.country && (COUNTRIES as readonly string[]).includes(a.country) ? t(`account.page.countries.${a.country}`) : a.country
  const parts =
    archetype === 'PABSON' ? [a.street, a.landmark, municipality, a.district, province]
    : archetype === 'GENERIC' ? [a.street, a.landmark, a.city, a.state, a.postalCode, country]
    : [a.street, a.landmark, a.city, a.state]
  return parts.filter((part): part is string => !!part && part.trim() !== '').join(', ')
}

function EditPanel({ group, loaded, onClose }: { group: Group; loaded: UserProfileFormValues; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const isAdmin = user?.globalRole === 'TenantAdmin'
  const nepal = useArchetype() === 'PABSON'
  const schema = useMemo(() => profileFormSchema(t), [t])
  const methods = useForm<UserProfileFormValues>({ resolver: zodResolver(schema), defaultValues: loaded })
  const watched = useWatch({ control: methods.control })
  const shownName = displayNameOf({ ...loaded, ...watched } as UserProfileFormValues)

  const save = useMutation({
    mutationFn: (patch: UpdateUserDto) => usersService.updateUser(user!.id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['user', user?.id] })
      toast.success(t('account.profileUpdated'))
      onClose()
    },
    onError: (err: unknown) => {
      if (isVersionConflict(err)) {
        void onVersionConflict(queryClient, [['user', user?.id]], t('serverErrors.conflict'))
        onClose()
        return
      }
      showErrorToast(serverErrorMessage(err, t), err)
    },
  })

  const onSubmit = (values: UserProfileFormValues) => {
    const patch = profilePatch(loaded, nepal ? withGeneralFields(values) : values)
    if (Object.keys(patch).length === 0) return onClose()
    save.mutate(patch)
  }
  // A field this panel doesn't show can still fail (a name saved before the
  // rules existed): say so rather than leave Save doing nothing.
  const onInvalid = (errors: FieldErrors<UserProfileFormValues>) => {
    const visible = group === 'name' ? ['firstName', 'lastName', 'displayName'] : group === 'contact' ? ['phone'] : ['address']
    const hidden = Object.entries(errors).find(([field]) => !visible.includes(field))
    if (hidden) toast.error(String((hidden[1] as { message?: string } | undefined)?.message ?? t('serverErrors.failed')))
  }

  const titles: Record<Group, string> = { name: t('account.page.editName'), contact: t('account.page.editContact'), address: t('account.page.editAddress') }
  return (
    <Modal
      presentation="panel"
      open
      onClose={() => !save.isPending && onClose()}
      title={titles[group]}
      description={group === 'name' ? t('account.page.saveMessage', { name: shownName }) : undefined}
      size="md"
    >
      <FormProvider {...methods}>
        <form id="profile-edit" onSubmit={methods.handleSubmit(onSubmit, onInvalid)} noValidate className="flex flex-col gap-3.5">
          {group === 'name' && (
            <>
              <TextField name="firstName" label={t('account.firstName')} required autoComplete="given-name" />
              <TextField name="lastName" label={t('account.lastName')} required autoComplete="family-name" />
              <TextField name="displayName" label={t('account.displayName')} helperText={t('account.page.displayNameHelp')} />
            </>
          )}
          {group === 'contact' && (
            <>
              <TextField name="email" type="email" label={t('account.email')} readOnly helperText={isAdmin ? t('account.page.emailHelpAdmin') : t('account.page.emailHelp')} />
              <TextField name="phone" type="tel" label={t('account.page.mobile')} autoComplete="tel" />
            </>
          )}
          {group === 'address' && <AddressFields />}
        </form>
      </FormProvider>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" form="profile-edit" isLoading={save.isPending}>
          {t('common.save')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

function ProfileGroups({ profile, loaded, onEdit }: { profile: UserResponseDto; loaded: UserProfileFormValues; onEdit: (group: Group) => void }) {
  const { t, i18n } = useTranslation('settings')
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const { availableSchools } = useShell()
  const settings = useSchoolSettings()
  const { format } = useSchoolDate()
  const mfa = useMfaPreference()
  const addressLine = useAddressLine(loaded)
  const shownName = displayNameOf(loaded)
  const fullName = [loaded.firstName, loaded.lastName].filter(Boolean).join(' ')
  const schoolName = (id: string) => availableSchools.find((s) => s.id === id)?.name ?? t('root.unknownSchool')
  const notAdded = t('account.page.notAdded')

  const lastSignIn = profile.lastLoginAt
    ? `${format(profile.lastLoginAt, 'medium')}, ${formatSchoolTime(profile.lastLoginAt, { timeZone: settings?.timezone, language: i18n.language })}`
    : t('account.page.neverSignedIn')

  const copyAccountId = async () => {
    try {
      await navigator.clipboard.writeText(profile.userId)
      toast.success(t('account.page.accountIdCopied'))
    } catch {
      toast.error(t('serverErrors.failed'))
    }
  }

  const twoStepOn = mfa.isSuccess && isTotpOn(mfa.data)
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <div className="flex flex-col gap-5">
        <SettingsCard label={t('account.page.detailsLabel')}>
          <div className="flex items-center gap-3.5">
            <ProfilePhoto profile={profile} name={shownName} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <b className="flex flex-wrap items-center gap-2 text-base font-semibold">
                {shownName}
                <StatusBadge tone="info">{t(`usersAccess.globalRole.${profile.globalRole}`)}</StatusBadge>
              </b>
              <span className="truncate text-sm text-[rgb(var(--text-secondary))]">{profile.email}</span>
              <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('account.page.memberSince', { date: format(profile.createdAt, 'long', { secondary: true }) })}</span>
            </span>
          </div>
        </SettingsCard>
        <GroupedList header={t('account.page.name')}>
          <ListRow title={t('account.page.fullName')} value={fullName || notAdded} />
          <ListRow title={t('account.displayName')} value={loaded.displayName || t('account.page.sameAsName')} />
          <ListRow title={t('account.page.editName')} onPress={() => onEdit('name')} />
        </GroupedList>
        <GroupedList header={t('account.page.contact')}>
          <ListRow title={t('account.email')} value={profile.email} />
          <ListRow title={t('account.page.mobile')} value={loaded.phone || notAdded} />
          <ListRow title={t('account.page.editContact')} onPress={() => onEdit('contact')} />
        </GroupedList>
      </div>
      <div className="flex flex-col gap-5">
        <GroupedList header={t('account.address')}>
          <ListRow title={addressLine || notAdded} />
          <ListRow title={t('account.page.editAddress')} onPress={() => onEdit('address')} />
        </GroupedList>
        <GroupedList header={t('account.page.yourRoles')}>
          {profile.globalRole === 'TenantAdmin' ? (
            <ListRow title={t('usersAccess.globalRole.TenantAdmin')} subtitle={t('account.page.everySchool')} />
          ) : (
            Object.keys(user?.assignments ?? {}).map((schoolId) => (
              <ListRow key={schoolId} title={schoolName(schoolId)} subtitle={rolesAt(user!, schoolId).map((role) => t(`usersAccess.schoolRole.${role}`)).join(', ')} />
            ))
          )}
        </GroupedList>
        <GroupedList header={t('account.page.yourAccount')}>
          <ListRow title={t('account.page.lastSignIn')} value={lastSignIn} />
          {mfa.isSuccess && (
            <ListRow
              title={t('account.page.twoStep')}
              value={twoStepOn ? t('account.page.twoStepOn') : t('account.page.twoStepOff')}
              href={twoStepOn ? undefined : '/settings/security'}
              onPress={twoStepOn ? undefined : () => void navigate({ to: '/settings/security' })}
            />
          )}
          <ListRow title={t('account.page.copyAccountId')} onPress={() => void copyAccountId()} accessory="none" />
        </GroupedList>
      </div>
    </div>
  )
}

export default function AccountPage() {
  const { t } = useTranslation('settings')
  const back = useSetupBack(t('root.back'), '/settings')
  const { data: profile, isLoading, isError, refetch } = useCurrentUserProfile()
  const nepal = useArchetype() === 'PABSON'
  const loaded = useMemo(() => formValuesOf(profile, { nepal }), [profile, nepal])
  const [editing, setEditing] = useState<Group | null>(null)

  if (isLoading) return <SettingsFrameSkeleton title={t('account.page.title')} back={back} />

  if (isError || !profile) {
    return (
      <SettingsFrame title={t('account.page.title')} back={back}>
        <SettingsCard title={t('account.error.loadTitle')} description={t('account.error.loadDescription')}>
          <Button variant="outline" className="self-start" onClick={() => void refetch()}>
            {t('common.tryAgain')}
          </Button>
        </SettingsCard>
      </SettingsFrame>
    )
  }

  return (
    <SettingsFrame title={t('account.page.title')} lead={t('account.page.lead')} back={back}>
      <ProfileGroups profile={profile} loaded={loaded} onEdit={setEditing} />
      {editing && <EditPanel group={editing} loaded={loaded} onClose={() => setEditing(null)} />}
    </SettingsFrame>
  )
}
