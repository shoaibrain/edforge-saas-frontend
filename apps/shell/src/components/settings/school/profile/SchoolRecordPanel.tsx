/**
 * The School profile's editors for the school's own record (C-04): its
 * details, its address and contact, and its school day, each in a side panel
 * (a sheet on a phone). Organization admins only (server rule 7).
 *
 * Server rules it follows (proposal §5):
 * - The school code and the government school ID never change (rule 8): they
 *   are read on the page, never offered here.
 * - While a school year is open the school day is locked (rule 11): the page
 *   offers no editor then.
 * - Only changed fields are sent, per endpoint.
 */
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, Input, Modal, ModalFooter, Select } from '@edforge/ui'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { useIsPabson } from '@/lib/settings/archetype'
import { schoolTypesFor } from '@/lib/settings/archetype-options'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import {
  PERIOD_MAX,
  PERIOD_MIN,
  schoolDayPatch,
  schoolProfilePatch,
  validateDay,
  validateProfile,
  type DayForm,
  type ProfileForm,
} from '@/lib/settings/school-profile'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'

const SCHOOL_TYPES = ['elementary', 'middle', 'high', 'k12', 'charter', 'private', 'vocational', 'special_education'] as const

export type SchoolRecordPart = 'details' | 'contact' | 'day'

function profileOf(school: SchoolRecord): ProfileForm {
  const a = school.address
  return {
    name: school.name ?? '',
    shortName: school.shortName ?? '',
    schoolType: school.type ?? '',
    website: school.website ?? '',
    phone: school.phone ?? '',
    email: school.email ?? '',
    street1: a?.street1 ?? '',
    city: a?.city ?? '',
    state: a?.state ?? '',
    zipCode: a?.postalCode ?? '',
    wardNumber: a?.wardNumber ?? '',
    municipality: a?.municipality ?? '',
    district: a?.district ?? '',
    province: a?.province ?? '',
  }
}

interface SchoolRecordPanelProps {
  part: SchoolRecordPart
  schoolId: string
  school: SchoolRecord
  /** The school day as stored (with the defaults the page shows). */
  day: DayForm
  onClose: () => void
}

export function SchoolRecordPanel({ part, schoolId, school, day: loadedDay, onClose }: SchoolRecordPanelProps) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const isPabson = useIsPabson()
  const loadedProfile = useMemo(() => profileOf(school), [school])
  const [profile, setProfile] = useState(loadedProfile)
  const [day, setDay] = useState(loadedDay)
  // Errors show once a save was tried, then follow the typing.
  const [showErrors, setShowErrors] = useState(false)

  const rawAddress = school.rawAddress ?? null
  const fallbackCountry = isPabson ? 'NPL' : 'USA'
  const country = (typeof rawAddress?.country === 'string' && rawAddress.country) || fallbackCountry
  const schoolPatch = part === 'day' ? {} : schoolProfilePatch(loadedProfile, profile, rawAddress, fallbackCountry)
  const dayPatch = part === 'day' ? schoolDayPatch(loadedDay, day) : {}
  const profileErrors = part === 'day' ? {} : validateProfile(loadedProfile, profile, country)
  const dayErrors = part === 'day' ? validateDay(day) : {}
  const hasErrors = Object.keys(profileErrors).length + Object.keys(dayErrors).length > 0
  const errorOf = (key?: string) => (showErrors && key ? t(key) : undefined)

  const save = useMutation({
    mutationFn: async () => {
      if (Object.keys(schoolPatch).length) await tenantService.updateSchool(schoolId, schoolPatch)
      if (Object.keys(dayPatch).length) await tenantService.updateSchoolConfiguration(schoolId, dayPatch as never)
    },
    onSuccess: () => {
      toast.success(t('schoolProfile.saved'))
      onClose()
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['school', schoolId] })
      void queryClient.invalidateQueries({ queryKey: schoolConfigurationKey(schoolId) })
      void queryClient.invalidateQueries({ queryKey: ['schools'] })
    },
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (hasErrors) {
      setShowErrors(true)
      return
    }
    if (Object.keys(schoolPatch).length + Object.keys(dayPatch).length === 0) return onClose()
    save.mutate()
  }

  const text = (key: keyof ProfileForm, label: string, opts: { type?: string; required?: boolean; helperText?: string } = {}) => (
    <Field label={label} optionalText={null} required={opts.required} error={errorOf(profileErrors[key])} helperText={opts.helperText}>
      <Input value={profile[key]} onChange={(e) => setProfile((p) => ({ ...p, [key]: e.target.value }))} type={opts.type} />
    </Field>
  )

  const titles: Record<SchoolRecordPart, string> = {
    details: t('schoolPages.profile.edit.details'),
    contact: t('schoolPages.profile.edit.contact'),
    day: t('schoolPages.profile.edit.day'),
  }
  return (
    <Modal presentation="panel" open onClose={() => !save.isPending && onClose()} title={titles[part]} description={t('schoolPages.profile.foot.adminOnly')} size="md">
      <form id="school-record-edit" onSubmit={submit} noValidate className="flex flex-col gap-3.5">
        {part === 'details' && (
          <>
            {text('name', t('schoolPages.profile.rows.name'), { required: true, helperText: t('schoolPages.phone.nameSheet.fullFoot') })}
            {text('shortName', t('schoolProfile.fields.shortName'), { helperText: t('schoolPages.phone.nameSheet.shortFoot') })}
            <Field label={t('schoolProfile.fields.type')} optionalText={null}>
              <Select
                value={profile.schoolType || null}
                onChange={(v) => v && setProfile((p) => ({ ...p, schoolType: v }))}
                options={schoolTypesFor(SCHOOL_TYPES, isPabson ? 'PABSON' : null, profile.schoolType).map((v) => ({ value: v, label: t(`schoolProfile.types.${v}`) }))}
              />
            </Field>
          </>
        )}
        {part === 'contact' && (
          <>
            {isPabson ? (
              <>
                {text('province', t('account.page.province'))}
                {text('district', t('account.page.district'))}
                {text('municipality', t('account.page.municipality'))}
                {text('wardNumber', t('account.page.ward'))}
                {text('street1', t('account.page.streetOrTole'))}
              </>
            ) : (
              <>
                {text('street1', t('account.street'))}
                {text('city', t('account.city'))}
                {text('state', t('account.page.stateOrRegion'))}
                {text('zipCode', t('account.postalCode'))}
              </>
            )}
            {text('phone', t('schoolProfile.fields.phone'), { type: 'tel' })}
            {text('email', t('schoolProfile.fields.email'), { type: 'email' })}
            {text('website', t('schoolProfile.fields.website'), { type: 'url' })}
          </>
        )}
        {part === 'day' && (
          <>
            <Field label={t('schoolProfile.fields.start')} optionalText={null}>
              <Input type="time" value={day.startTime} onChange={(e) => setDay((d) => ({ ...d, startTime: e.target.value }))} />
            </Field>
            <Field label={t('schoolProfile.fields.end')} optionalText={null} error={errorOf(dayErrors.endTime)}>
              <Input type="time" value={day.endTime} onChange={(e) => setDay((d) => ({ ...d, endTime: e.target.value }))} />
            </Field>
            <Field label={t('schoolProfile.fields.periodMinutes')} optionalText={null} error={errorOf(dayErrors.periodDuration)}>
              <Input
                type="number"
                min={PERIOD_MIN}
                max={PERIOD_MAX}
                value={Number.isFinite(day.periodDuration) ? day.periodDuration : ''}
                onChange={(e) => setDay((d) => ({ ...d, periodDuration: e.target.value === '' ? Number.NaN : Number(e.target.value) }))}
              />
            </Field>
          </>
        )}
      </form>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" form="school-record-edit" isLoading={save.isPending}>
          {t('common.save')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
