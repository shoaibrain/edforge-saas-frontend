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
import { useState } from 'react'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, Input, Modal, ModalFooter, NativeSelect } from '@edforge/ui'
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
import { weekdayName } from '@edforge/date-utils'
import { SaveConflictSheet } from '@/components/settings/SaveConflictSheet'
import { listChange } from '@/lib/settings/list-change'
import { sameValue, saveOverLatest } from '@/lib/settings/save-over-latest'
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

type Values = Partial<Record<keyof ProfileForm | keyof DayForm, unknown>>

const changedFrom = <T extends object>(from: T, to: T) =>
  Object.fromEntries((Object.keys(to) as (keyof T)[]).filter((key) => !sameValue(from[key], to[key])).map((key) => [key, to[key]])) as Partial<T>

export function SchoolRecordPanel({ part, schoolId, school, day: loadedDay, onClose }: SchoolRecordPanelProps) {
  const { t, i18n } = useTranslation('settings')
  const queryClient = useQueryClient()
  const isPabson = useIsPabson()
  // As it was when the panel opened; `school` and `day` follow later reads.
  const [base, setBase] = useState(() => ({ profile: profileOf(school), day: loadedDay }))
  const [profile, setProfile] = useState(base.profile)
  const [day, setDay] = useState(base.day)
  const [conflict, setConflict] = useState<{ saved: typeof base; changed: string[]; savedAt?: string } | null>(null)
  // Errors show once a save was tried, then follow the typing.
  const [showErrors, setShowErrors] = useState(false)

  const rawAddress = school.rawAddress ?? null
  const fallbackCountry = isPabson ? 'NPL' : 'USA'
  const country = (typeof rawAddress?.country === 'string' && rawAddress.country) || fallbackCountry
  const schoolPatch = part === 'day' ? {} : schoolProfilePatch(base.profile, profile, rawAddress, fallbackCountry)
  const dayPatch = part === 'day' ? schoolDayPatch(base.day, day) : {}
  const profileErrors = part === 'day' ? {} : validateProfile(base.profile, profile, country)
  const dayErrors = part === 'day' ? validateDay(day) : {}
  const hasErrors = Object.keys(profileErrors).length + Object.keys(dayErrors).length > 0
  const errorOf = (key?: string) => (showErrors && key ? t(key) : undefined)

  const save = useMutation({
    mutationFn: async ({ from, to }: { from: typeof base; to: { profile: ProfileForm; day: DayForm } }) => {
      if (part === 'day') {
        const mine = schoolDayPatch(from.day, to.day)
        const read = async () => {
          const config = await tenantService.getSchoolConfiguration(schoolId)
          return { ...from.day, ...config, version: (config as { version?: number }).version }
        }
        const outcome = await saveOverLatest({
          base: from.day as Values,
          mine: mine as Values,
          read,
          pick: (config): Values => ({ schoolDays: config.schoolDays, startTime: config.startTime, endTime: config.endTime, periodDuration: config.periodDuration }),
          write: (version) => tenantService.updateSchoolConfiguration(schoolId, { ...mine, expectedVersion: version } as never),
        })
        if (outcome.saved) return null
        const { schoolDays, startTime, endTime, periodDuration } = outcome.latest
        return { saved: { ...from, day: { schoolDays, startTime, endTime, periodDuration } as DayForm }, changed: outcome.changed as string[] }
      }
      const mine = changedFrom(from.profile, to.profile)
      let rawAddress = school.rawAddress ?? null
      const outcome = await saveOverLatest({
        base: from.profile as Values,
        mine: mine as Values,
        read: () => tenantService.getSchool(schoolId),
        pick: (record): Values => profileOf(record),
        write: async (version) => {
          // Built on the record just read, so fields left alone keep what is saved now.
          const latest = await tenantService.getSchool(schoolId)
          rawAddress = latest.rawAddress ?? null
          const saved = profileOf(latest)
          const patch = schoolProfilePatch(saved, { ...saved, ...mine }, rawAddress, fallbackCountry)
          if (Object.keys(patch).length) await tenantService.updateSchool(schoolId, { ...patch, expectedVersion: version } as never)
        },
      })
      return outcome.saved ? null : { saved: { ...from, profile: profileOf(outcome.latest) }, changed: outcome.changed as string[] }
    },
    onSuccess: (found) => {
      if (found) {
        setConflict(found)
        return
      }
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
    if (!conflict) save.mutate({ from: base, to: { profile, day } })
  }

  const resolve = (keepMine: boolean) => {
    if (!conflict) return
    const keep = <T extends object>(from: T, typed: T, saved: T) => {
      const mine = changedFrom(from, typed)
      if (!keepMine) for (const key of conflict.changed) delete mine[key as keyof T]
      return { ...saved, ...mine }
    }
    const to = { profile: keep(base.profile, profile, conflict.saved.profile), day: keep(base.day, day, conflict.saved.day) }
    setBase(conflict.saved)
    setProfile(to.profile)
    setDay(to.day)
    setConflict(null)
    if (keepMine) save.mutate({ from: conflict.saved, to })
  }

  const conflictLabels: Record<string, string> = {
    name: t('schoolPages.profile.rows.name'),
    shortName: t('schoolProfile.fields.shortName'),
    schoolType: t('schoolProfile.fields.type'),
    website: t('schoolProfile.fields.website'),
    phone: t('schoolProfile.fields.phone'),
    email: t('schoolProfile.fields.email'),
    street1: isPabson ? t('account.page.streetOrTole') : t('account.street'),
    city: t('account.city'),
    state: t('account.page.stateOrRegion'),
    zipCode: t('account.postalCode'),
    wardNumber: t('account.page.ward'),
    municipality: t('account.page.municipality'),
    district: t('account.page.district'),
    province: t('account.page.province'),
    startTime: t('schoolProfile.fields.start'),
    endTime: t('schoolProfile.fields.end'),
    periodDuration: t('schoolProfile.fields.periodMinutes'),
    schoolDays: t('saveConflict.schoolDays'),
  }
  const dayNames = (days: DayForm['schoolDays']) => days.map((d) => weekdayName(d, i18n.language))
  const daysChange = (days: DayForm['schoolDays']) => listChange(dayNames(base.day.schoolDays), dayNames(days), (key, options) => t(key, options), i18n.language)
  const conflictValue = (key: string, values: { profile: ProfileForm; day: DayForm }) => {
    if (key === 'schoolDays') return dayNames(values.day.schoolDays).join(', ')
    if (key === 'schoolType') return t(`schoolProfile.types.${values.profile.schoolType}`, { defaultValue: values.profile.schoolType })
    return String({ ...values.profile, ...values.day }[key as keyof ProfileForm] ?? '')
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
              <NativeSelect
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
      {conflict && (
        <SaveConflictSheet
          rows={conflict.changed.map((key) => ({
            label: conflictLabels[key] ?? key,
            latest: conflictValue(key, conflict.saved),
            mine: conflictValue(key, { profile, day }),
            ...(key === 'schoolDays' && { latestNote: daysChange(conflict.saved.day.schoolDays), mineNote: daysChange(day.schoolDays) }),
          }))}
          savedAt={conflict.savedAt}
          busy={save.isPending}
          onClose={() => setConflict(null)}
          onSaveMine={() => resolve(true)}
          onUseLatest={() => resolve(false)}
        />
      )}
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" form="school-record-edit" isLoading={save.isPending} disabled={!!conflict}>
          {t('common.save')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
