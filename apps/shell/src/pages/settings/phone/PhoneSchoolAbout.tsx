/**
 * About the school on a phone (G4, #717 plan §4 A1): the school's details as
 * grouped rows (name, codes, place, contact, school day). Organization admins
 * tap the name to open the School name sheet: Cancel and Save in its bar, the
 * full name (as registered, wraps), an optional short name with its count,
 * and where each name shows. The municipality row moves the school (the
 * QuickSchoolReassign sheet, §11.2). The other details are changed on a
 * larger screen (the full form, `ConfigurationTab`).
 *
 * While `calendarHomes` is on the school days live on the school year planner
 * (SY-05), so the school day group shows only the hours and period length.
 *
 * Reads the school record (shared with every school page), its configuration
 * for the school day and the hierarchy for its municipality: no more than
 * desktop. Saves PATCH /schools/:id with only the changed names.
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits } from '@edforge/date-utils'
import { useCalendarFlag } from '@edforge/abac'
import { GroupedList, Input, ListRow, Sheet, Textarea } from '@edforge/ui'
import { useAuthStore } from '@/stores/auth.store'
import { QuickSchoolReassign } from '@/components/settings/QuickSchoolReassign'
import { useOrganizationHierarchy } from '@/hooks/useEducationOrgs'
import { useIsPabson } from '@/lib/settings/archetype'
import { orgLabelKeys } from '@/lib/settings/org-labels'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { schoolProfilePatch, validateProfile, type ProfileForm } from '@/lib/settings/school-profile'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { useSchoolPage } from '../school/useSchoolPage'
import { PhoneSchoolPageFrame, SchoolMonogram, useBack } from './shared'

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const
const SHORT_MAX = 22

const BAR_BUTTON = 'flex h-11 min-w-11 items-center rounded-lg border-0 bg-transparent px-2 text-base font-medium text-[rgb(var(--tint))] disabled:opacity-50'
const HEADER = 'ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]'
const FOOT = 'm-0 px-4 pt-1.5 text-xs leading-snug text-[rgb(var(--text-tertiary))]'

interface ConfigLike {
  schoolDays?: number[]
  startTime?: string
  endTime?: string
  periodDuration?: number
}

function nameForm(school: SchoolRecord): ProfileForm {
  return {
    name: school.name ?? '',
    shortName: school.shortName ?? '',
    schoolType: '',
    website: '',
    phone: '',
    email: '',
    street1: '',
    city: '',
    state: '',
    zipCode: '',
    wardNumber: '',
    municipality: '',
    district: '',
    province: '',
  }
}

function placeOf(school: SchoolRecord): string {
  const a = school.address
  return [a?.municipality || a?.city, a?.district || a?.state].filter(Boolean).join(', ')
}

export function SchoolNameSheet({ school, open, onClose }: { school: SchoolRecord; open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation('settings')
  const queryClient = useQueryClient()
  const isPabson = useIsPabson()
  const before = nameForm(school)
  const [name, setName] = useState(before.name)
  const [shortName, setShortName] = useState(before.shortName)
  const [tried, setTried] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setName(before.name)
      setShortName(before.shortName)
      setTried(false)
    }
  }
  const after = { ...before, name, shortName }
  const errors = validateProfile(before, after, isPabson ? 'NPL' : 'USA')
  const patch = schoolProfilePatch(before, after, school.rawAddress ?? null, isPabson ? 'NPL' : 'USA')
  const dirty = Object.keys(patch).length > 0

  const save = useMutation({
    mutationFn: () => tenantService.updateSchool(school.id, patch),
    onSuccess: () => {
      toast.success(t('schoolProfile.saved'))
      onClose()
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['school', school.id] })
      void queryClient.invalidateQueries({ queryKey: ['schools'] })
    },
  })
  const trySave = () => {
    if (errors.name) {
      setTried(true)
      return
    }
    if (dirty) save.mutate()
    else onClose()
  }
  const shown = shortName.trim() || name.trim()
  const count = (n: number) => localDigits(String(n), i18n.language)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      height="full"
      title={t('schoolPages.phone.nameSheet.title')}
      showCloseButton={false}
      closeDisabled={save.isPending}
      closeOnBack
      icon={
        <button type="button" className={BAR_BUTTON} onClick={onClose} disabled={save.isPending}>
          {t('common.cancel')}
        </button>
      }
      headerActions={
        <button type="button" className={`${BAR_BUTTON} font-semibold`} onClick={trySave} disabled={save.isPending}>
          {t('common.save')}
        </button>
      }
    >
      <div className="flex flex-col gap-5">
        <section className="flex flex-col">
          <label htmlFor="school-full-name" className={HEADER}>
            {t('schoolPages.phone.nameSheet.full')}
          </label>
          <Textarea
            id="school-full-name"
            size="lg"
            resize="none"
            rows={2}
            maxLength={100}
            value={name}
            invalid={tried && !!errors.name}
            aria-describedby="school-full-name-foot"
            onChange={(e) => setName(e.target.value.replace(/\n/g, ' '))}
          />
          <p id="school-full-name-foot" className={FOOT}>
            {tried && errors.name ? <span className="text-[rgb(var(--state-danger-fg))]">{t(errors.name)}</span> : t('schoolPages.phone.nameSheet.fullFoot')}
          </p>
        </section>

        <section className="flex flex-col">
          <label htmlFor="school-short-name" className={HEADER}>
            {t('schoolPages.phone.nameSheet.short')}
          </label>
          <Input
            id="school-short-name"
            size="lg"
            maxLength={SHORT_MAX}
            value={shortName}
            aria-describedby="school-short-name-foot"
            onChange={(e) => setShortName(e.target.value)}
            suffix={
              <span className="whitespace-nowrap text-sm tabular-nums text-[rgb(var(--text-tertiary))]">
                {t('schoolPages.phone.nameSheet.count', { n: count(shortName.length), max: count(SHORT_MAX) })}
              </span>
            }
          />
          <p id="school-short-name-foot" className={FOOT}>
            {t('schoolPages.phone.nameSheet.shortFoot')}
          </p>
        </section>

        <section className="flex flex-col" aria-labelledby="school-name-where">
          <h3 id="school-name-where" className={HEADER}>
            {t('schoolPages.phone.nameSheet.where')}
          </h3>
          <div className="flex flex-col gap-3 rounded-xl bg-[rgb(var(--background-secondary))] p-4">
            <div className="flex items-center gap-3">
              <SchoolMonogram name={shown} />
              <span className="min-w-0">
                <b className="block break-words text-base font-semibold text-[rgb(var(--text-primary))]">{shown}</b>
                <span className="block text-sm text-[rgb(var(--text-secondary))]">{t('schoolPages.phone.nameSheet.switcher')}</span>
              </span>
            </div>
            <div className="border-t border-[rgb(var(--border-primary)/0.15)] pt-3">
              <div className="rounded-lg border border-dashed border-[rgb(var(--border-primary))] px-3 py-3 text-center">
                <b className="block break-words text-base font-semibold text-[rgb(var(--text-primary))]">{name.trim()}</b>
                <span className="block text-sm text-[rgb(var(--text-secondary))]">
                  {[placeOf(school), t('schoolPages.phone.nameSheet.receipt')].filter(Boolean).join(' · ')}
                </span>
              </div>
              <span className="mt-2 block text-sm text-[rgb(var(--text-secondary))]">{t('schoolPages.phone.nameSheet.receiptFoot')}</span>
            </div>
          </div>
        </section>
      </div>
    </Sheet>
  )
}

function Details({ school, schoolId }: { school: SchoolRecord; schoolId: string }) {
  const { t, i18n } = useTranslation('settings')
  const canEdit = useAuthStore((s) => s.user?.globalRole === 'TenantAdmin')
  const showSchoolDays = !useCalendarFlag('calendarHomes')
  const isPabson = useIsPabson()
  const labels = orgLabelKeys(isPabson)
  const { data: hierarchy } = useOrganizationHierarchy()
  const config = useQuery({
    queryKey: ['schoolConfiguration', schoolId],
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
  const [naming, setNaming] = useState(false)
  const [moving, setMoving] = useState(false)

  const district = (() => {
    const id = school.localEducationAgencyId
    const find = (nodes: { id: string; name: string; children?: unknown[] }[] | undefined): string | null => {
      for (const n of nodes ?? []) {
        if (n.id === id) return n.name
        const inner = find(n.children as typeof nodes)
        if (inner) return inner
      }
      return null
    }
    return id ? find([...(hierarchy?.sea ? [hierarchy.sea] : []), ...(hierarchy?.educationServiceCenters ?? [])]) : null
  })()
  const a = school.address
  const address = [a?.street1, a?.wardNumber && t('schoolPages.phone.ward', { n: localDigits(String(a.wardNumber), i18n.language) }), a?.municipality || a?.city, a?.district || a?.state, a?.province]
    .filter(Boolean)
    .join(', ')
  const notSet = <span className="font-medium text-[rgb(var(--state-warning-fg))]">{t('schoolProfile.notSet')}</span>
  const c = (config.data ?? {}) as ConfigLike
  const clock = (hhmm: string) => formatSchoolTime(`1970-01-01T${hhmm}:00Z`, { timeZone: 'UTC', language: i18n.language }) || hhmm

  return (
    <>
      <GroupedList header={t('schoolProfile.identity')}>
        <ListRow
          title={school.name}
          subtitle={school.shortName ? t('schoolPages.phone.shortNameIs', { name: school.shortName }) : t('schoolProfile.fields.name')}
          onPress={canEdit ? () => setNaming(true) : undefined}
        />
        <ListRow title={t('schoolProfile.fields.code')} value={school.code} />
        {(isPabson || school.emisSchoolCode) && <ListRow title={t('schoolProfile.fields.governmentId')} value={school.emisSchoolCode || t('schoolProfile.notSet')} />}
        {school.type && <ListRow title={t('schoolProfile.fields.type')} value={t(`schoolProfile.types.${school.type}`, { defaultValue: '' })} />}
      </GroupedList>

      <GroupedList header={t('schoolProfile.location')}>
        <ListRow title={t(labels.local)} value={district ?? t(labels.noLocal)} onPress={canEdit ? () => setMoving(true) : undefined} />
        <ListRow title={t('schoolPages.phone.address')} subtitle={address || undefined} value={address ? undefined : notSet} />
      </GroupedList>

      <GroupedList header={t('account.page.contact')}>
        <ListRow title={t('schoolProfile.fields.phone')} value={school.phone || notSet} />
        <ListRow title={t('schoolProfile.fields.email')} value={school.email || notSet} />
        {school.website && <ListRow title={t('schoolProfile.fields.website')} value={school.website} />}
      </GroupedList>

      {config.data && (
        <GroupedList header={t('schoolProfile.schoolDay')} footer={canEdit ? t('schoolPages.phone.editElsewhere') : t('schoolProfile.readOnly')}>
          {showSchoolDays && !!c.schoolDays?.length && (
            <ListRow title={t('schoolProfile.fields.days')} subtitle={[...c.schoolDays].sort().map((d) => t(`schoolProfile.days.${DAYS[d]}`)).join(', ')} />
          )}
          {c.startTime && c.endTime && <ListRow title={t('schoolPages.phone.hours')} value={`${clock(c.startTime)} – ${clock(c.endTime)}`} />}
          {!!c.periodDuration && <ListRow title={t('schoolProfile.fields.period')} value={t('schoolProfile.minutes', { count: c.periodDuration })} />}
        </GroupedList>
      )}

      {canEdit && <SchoolNameSheet school={school} open={naming} onClose={() => setNaming(false)} />}
      {canEdit && moving && (
        <QuickSchoolReassign
          open
          onClose={() => setMoving(false)}
          schoolId={schoolId}
          schoolName={school.name}
          currentLeaId={school.localEducationAgencyId ?? null}
          currentLeaName={district}
        />
      )}
    </>
  )
}

export function PhoneSchoolAbout() {
  const { t } = useTranslation('settings')
  const page = useSchoolPage()
  const back = useBack(t('schoolPages.title'), '/settings/school')
  return (
    <PhoneSchoolPageFrame page={page} title={t('schoolPages.about.title')} frame={{ back, subtitle: t('schoolPages.about.lead') }}>
      {(school, schoolId) => <Details school={school} schoolId={schoolId} />}
    </PhoneSchoolPageFrame>
  )
}
