/**
 * Your profile (/settings/account): name, contact and address on the left;
 * how others see you, your roles, last sign-in and two-step on the right.
 *
 * The address follows the archetype. PABSON maps Province → state,
 * Municipality → city and Street or tole → street; District and Ward wait
 * for BA4 and nothing is packed into street2. GENERIC keeps street, city,
 * state, postal code and country.
 */

import { useEffect, useId, useMemo } from 'react'
import { useForm, FormProvider, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Link } from '@tanstack/react-router'
import { Copy } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, Input, StatusBadge, isVersionConflict, onVersionConflict } from '@edforge/ui'
import { formatSchoolTime, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { TextField, SelectField } from '@/components/forms/fields'
import { useAuthStore } from '@/stores/auth.store'
import { useCurrentUserProfile, userAvatarSrc } from '@/hooks/useCurrentUserAvatar'
import { isTotpOn, useMfaPreference } from '@/hooks/useMfa'
import { useShell } from '@/lib/shell-context'
import { useArchetype } from '@/lib/settings/archetype'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import type { UserProfileFormValues } from '@/schemas/person.schema'
import { COUNTRIES, PROVINCES, displayNameOf, formValuesOf, profileFormSchema, profilePatch } from '@/lib/settings/profile'
import { rolesAt } from '@/lib/shell-people'
import {
  SettingsCard,
  SettingsEyebrow,
  SettingsFrame,
  SettingsFrameSkeleton,
  SettingsLine,
  SettingsSplit,
  UnsavedChangesBar,
  WaitingOnBackend,
} from '@/components/settings/SettingsShared'
import { useSetupBack } from './phone/shared'
import { usersService, type UpdateUserDto, type UserResponseDto } from '@/services/users.service'

function ProfileRail({ profile, shownName }: { profile: UserResponseDto; shownName: string }) {
  const { t, i18n } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const { availableSchools } = useShell()
  const settings = useSchoolSettings()
  const { format } = useSchoolDate()
  const mfa = useMfaPreference()
  const schoolName = (id: string) => availableSchools.find((s) => s.id === id)?.name ?? t('root.unknownSchool')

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

  return (
    <SettingsCard as="aside" title={t('account.page.railTitle')} description={t('account.page.railSub')}>
      <div className="flex items-center gap-3.5">
        <Avatar decorative size="xl" shape="circle" src={userAvatarSrc(profile)} name={shownName} alt="" />
        <span className="min-w-0">
          <b className="block truncate text-base font-semibold">{shownName}</b>
          <span className="block truncate text-sm text-[rgb(var(--text-secondary))]">{profile.email}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="button" variant="outline" size="sm" disabled>
          {t('account.page.changePhoto')}
        </Button>
        <WaitingOnBackend item="BA5" />
      </div>

      <div className="flex flex-col gap-2.5 border-t border-[rgb(var(--border-secondary))] pt-3.5">
        <SettingsEyebrow>{t('account.page.yourRoles')}</SettingsEyebrow>
        {profile.globalRole === 'TenantAdmin' ? (
          <SettingsLine label={t('usersAccess.globalRole.TenantAdmin')}>{t('account.page.everySchool')}</SettingsLine>
        ) : (
          Object.keys(user?.assignments ?? {}).map((schoolId) => (
            <SettingsLine key={schoolId} label={rolesAt(user!, schoolId).map((role) => t(`usersAccess.schoolRole.${role}`)).join(', ')}>
              {schoolName(schoolId)}
            </SettingsLine>
          ))
        )}
      </div>

      <div className="flex flex-col gap-2.5 border-t border-[rgb(var(--border-secondary))] pt-3.5">
        <SettingsEyebrow>{t('account.page.yourAccount')}</SettingsEyebrow>
        <SettingsLine label={t('account.page.lastSignIn')}>{lastSignIn}</SettingsLine>
        <SettingsLine label={t('account.page.twoStep')}>
          {mfa.isSuccess ? (
            isTotpOn(mfa.data) ? (
              t('account.page.twoStepOn')
            ) : (
              <Link to="/settings/security" className="font-semibold text-[rgb(var(--tint-ink))]">
                {t('account.page.twoStepOff')}
              </Link>
            )
          ) : (
            '—'
          )}
        </SettingsLine>
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={copyAccountId}>
          <Copy className="h-4 w-4" aria-hidden="true" />
          {t('account.page.copyAccountId')}
        </Button>
      </div>
    </SettingsCard>
  )
}

/** A field that can't be filled in yet: labelled, disabled, with the waiting note. */
function WaitingField({ label }: { label: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-[rgb(var(--text-secondary))]">
        {label}
      </label>
      <Input id={id} disabled value="" readOnly />
      <WaitingOnBackend item="BA4" />
    </div>
  )
}

function AddressFields() {
  const { t } = useTranslation('settings')
  const archetype = useArchetype()
  const state = useWatch<UserProfileFormValues, 'address.state'>({ name: 'address.state' })

  if (archetype === 'PABSON') {
    const provinceOptions = [
      { value: '', label: t('account.page.chooseProvince') },
      ...PROVINCES.map((p) => ({ value: p, label: t(`account.page.provinces.${p}`) })),
      // A value saved before this list existed stays selectable, so it is never lost.
      ...(state && !(PROVINCES as readonly string[]).includes(state) ? [{ value: state, label: state }] : []),
    ]
    return (
      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 2xl:grid-cols-2">
        <SelectField name="address.state" label={t('account.page.province')} options={provinceOptions} />
        <WaitingField label={t('account.page.district')} />
        <TextField name="address.city" label={t('account.page.municipality')} />
        <WaitingField label={t('account.page.ward')} />
        <TextField name="address.street" label={t('account.page.streetOrTole')} className="2xl:col-span-2" />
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
    </div>
  )
}

export default function AccountPage() {
  const { t } = useTranslation('settings')
  const back = useSetupBack(t('root.back'), '/settings')
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const { data: profile, isLoading, isError, refetch } = useCurrentUserProfile()
  const { format } = useSchoolDate()
  const isAdmin = (profile?.globalRole ?? user?.globalRole) === 'TenantAdmin'

  const loaded = useMemo(() => formValuesOf(profile), [profile])
  const schema = useMemo(() => profileFormSchema(t), [t])
  const methods = useForm<UserProfileFormValues>({ resolver: zodResolver(schema), defaultValues: loaded })
  const { handleSubmit, reset, formState, control } = methods
  useEffect(() => reset(loaded), [loaded, reset])
  const watched = useWatch({ control })
  const shownName = displayNameOf({ ...loaded, ...watched } as UserProfileFormValues)

  const save = useMutation({
    mutationFn: (patch: UpdateUserDto) => usersService.updateUser(user!.id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['user', user?.id] })
      toast.success(t('account.profileUpdated'))
    },
    onError: (err: unknown) => {
      if (isVersionConflict(err)) {
        void onVersionConflict(queryClient, [['user', user?.id]], t('serverErrors.conflict'))
        return
      }
      toast.error(serverErrorMessage(err, t))
    },
  })

  const onSubmit = (values: UserProfileFormValues) => {
    const patch = profilePatch(loaded, values)
    if (Object.keys(patch).length > 0) save.mutate(patch)
  }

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
      <FormProvider {...methods}>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4.5">
          <SettingsSplit rail={<ProfileRail profile={profile} shownName={shownName} />}>
            <SettingsCard
              label={t('account.page.detailsLabel')}
              title={
                <>
                  {displayNameOf(loaded)}
                  <StatusBadge tone="info">{t(`usersAccess.globalRole.${profile.globalRole}`)}</StatusBadge>
                </>
              }
              description={t('account.page.memberSince', { date: format(profile.createdAt, 'long', { secondary: true }) })}
            >
              <section className="flex flex-col gap-3">
                <SettingsEyebrow>{t('account.page.name')}</SettingsEyebrow>
                <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 2xl:grid-cols-2">
                  <TextField name="firstName" label={t('account.firstName')} required autoComplete="given-name" />
                  <TextField name="lastName" label={t('account.lastName')} required autoComplete="family-name" />
                  <TextField
                    name="displayName"
                    label={t('account.displayName')}
                    helperText={t('account.page.displayNameHelp')}
                    className="2xl:col-span-2"
                  />
                </div>
              </section>
              <section className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] pt-4">
                <SettingsEyebrow>{t('account.page.contact')}</SettingsEyebrow>
                <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 2xl:grid-cols-2">
                  <TextField
                    name="email"
                    type="email"
                    label={t('account.email')}
                    readOnly
                    helperText={isAdmin ? t('account.page.emailHelpAdmin') : t('account.page.emailHelp')}
                  />
                  <TextField name="phone" type="tel" label={t('account.page.mobile')} autoComplete="tel" />
                </div>
              </section>
              <section className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] pt-4">
                <SettingsEyebrow>{t('account.address')}</SettingsEyebrow>
                <AddressFields />
              </section>
            </SettingsCard>
          </SettingsSplit>

          <UnsavedChangesBar
            isDirty={formState.isDirty}
            onReset={() => reset(loaded)}
            onSave={() => void handleSubmit(onSubmit)()}
            isSaving={save.isPending}
            message={t('account.page.saveMessage', { name: shownName })}
          />
        </form>
      </FormProvider>
    </SettingsFrame>
  )
}
