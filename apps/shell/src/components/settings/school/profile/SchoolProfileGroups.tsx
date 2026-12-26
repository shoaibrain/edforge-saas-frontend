/**
 * The School profile's read-first groups (C-04, C-12, D-3), the same on every
 * width: Identity, Address and contact, Contact on documents, Principal
 * signature, School day and Attendance rules. Each group reads as rows and
 * ends in an edit row that opens its panel, offered only to people the server
 * lets change it: organization admins for the school's record, its day and
 * its attendance rules; admins and the principal for the document branding.
 *
 * Reads: the school record and configuration the page already has, the
 * branding (only for people who may view it) and the current year from the
 * shell's cache (never fetched here). A value the school has not given reads
 * "Not added" or "Not set", never a made-up one.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { academicYearLabel, formatSchoolTime, localDigits } from '@edforge/date-utils'
import { GroupedList, ListRow, useIsPhone } from '@edforge/ui'
import type { BrandingResponse } from '@edforge/identity-services'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { currentAcademicYearKey, type getCurrentAcademicYear } from '@/services/home.service'
import { useIsPabson } from '@/lib/settings/archetype'
import { useLocaleDefaults } from '@/hooks/useLocaleDefaults'
import type { DayForm } from '@/lib/settings/school-profile'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { SchoolRecordPanel, type SchoolRecordPart } from './SchoolRecordPanel'
import { BrandingPanel, type BrandingPart } from './BrandingPanel'
import { AttendancePanel } from './AttendancePanel'
import { BacklogPanel } from './BacklogPanel'
import { backlogDaysOf } from '@/lib/settings/backlog'
import { rolesAt } from '@/lib/today-jobs'
import { useAuthStore } from '@/stores/auth.store'
import { useSchoolBrandingIfAllowed, type ProfileSection } from './profile-hooks'

type CurrentYear = Awaited<ReturnType<typeof getCurrentAcademicYear>>
type Editing = { kind: 'record'; part: SchoolRecordPart } | { kind: 'branding'; part: BrandingPart } | { kind: 'attendance' } | { kind: 'backlog' } | null

interface ConfigLike {
  schoolDays?: number[]
  startTime?: string
  endTime?: string
  periodDuration?: number
  attendancePolicy?: string
  attendanceBacklogDays?: number
  features?: { staffAttendance?: boolean }
}

function Section({ id, children }: { id: ProfileSection; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-20">
      {children}
    </div>
  )
}

function Thumb({ src }: { src: string }) {
  return <img src={src} alt="" className="h-9 w-9 flex-none rounded-lg border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] object-contain" />
}

function Swatch({ hex }: { hex: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-4 w-4 flex-none rounded border border-[rgb(var(--border-primary)/0.4)] align-[-2px]"
      // allow-presentation-style: the school's own document colour is data
      style={{ backgroundColor: hex }}
    />
  )
}

export function SchoolProfileGroups({ school, schoolId, isAdmin }: { school: SchoolRecord; schoolId: string; isAdmin: boolean }) {
  const { t, i18n } = useTranslation('settings')
  const isPhone = useIsPhone()
  const isPabson = useIsPabson()
  const language = i18n.language === 'ne' ? 'ne' : 'en'
  const n = (v: string) => localDigits(v, language)
  const localeDefaults = useLocaleDefaults()
  const canConfigureBranding = usePermission('configure', 'branding', schoolId)
  const { canView: canViewBranding, branding } = useSchoolBrandingIfAllowed(schoolId)
  const config = useQuery({
    queryKey: schoolConfigurationKey(schoolId),
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: SCHOOL_READ_STALE_MS,
  })
  const year = useQuery<CurrentYear>({ queryKey: currentAcademicYearKey(schoolId), enabled: false }).data
  const [editing, setEditing] = useState<Editing>(null)
  // Needs your attention links here with ?edit=tax: open the PAN and VAT once the branding is in (#1068).
  const [openPanel] = useState(() => (new URLSearchParams(window.location.search).get('edit') === 'tax' ? 'tax' : null))
  const openedTax = useRef(false)
  useEffect(() => {
    if (openPanel !== 'tax' || openedTax.current || !canConfigureBranding || !branding.data) return
    openedTax.current = true
    setEditing({ kind: 'branding', part: 'identity' })
  }, [openPanel, canConfigureBranding, branding.data])
  // The backlog window is the one setting a principal may change (#1628 R4B-4).
  const user = useAuthStore((s) => s.user)
  const mayEditBacklog = isAdmin || rolesAt(user, schoolId).includes('Principal')

  const c = (config.data ?? {}) as ConfigLike
  const defaultDays = localeDefaults.schoolDayIndices.join(',')
  const day = useMemo<DayForm>(
    () => ({
      schoolDays: c.schoolDays?.length ? [...c.schoolDays].sort() : defaultDays.split(',').filter(Boolean).map(Number),
      startTime: c.startTime || '10:00',
      endTime: c.endTime || '16:00',
      periodDuration: c.periodDuration || 45,
    }),
    [c.schoolDays, c.startTime, c.endTime, c.periodDuration, defaultDays],
  )
  const dayLocked = (year as { status?: string } | null | undefined)?.status === 'active'
  const yearName = year ? academicYearLabel(year, school.calendarSystem === 'gregorian' ? 'gregorian' : 'bikram_sambat') || year.name : ''

  const notAdded = t('schoolPages.profile.values.notAdded')
  const notSet = t('schoolPages.overview.chip.notSet')
  // A value from the configuration is "Not set" or "Off" only once it was read.
  const fromConfig = (value: () => string) => (config.data ? value() : undefined)
  const or = (v: string | undefined | null, fallback = notAdded) => (v && v.trim() ? v : fallback)
  // "HH:mm" wall-clock times, read in UTC so no zone shifts them.
  const clock = (hhmm?: string) => (hhmm ? formatSchoolTime(`1970-01-01T${hhmm}:00Z`, { timeZone: 'UTC', language: i18n.language }) || hhmm : notSet)

  const a = school.address
  const addressLine = (
    isPabson
      ? [a?.street1, [a?.municipality, a?.wardNumber && t('schoolPages.phone.ward', { n: n(String(a.wardNumber)) })].filter(Boolean).join(' '), a?.district, a?.province]
      : [a?.street1, a?.city, a?.state, a?.postalCode]
  )
    .filter((p): p is string => !!p && p.trim() !== '')
    .join(', ')

  const b = branding.data?.branding ?? null
  const urls = branding.data?.urls
  const colour = b?.colorPalette?.primary
  const policy = c.attendancePolicy

  const edit = (title: string, next: Editing) => <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{title}</span>} onPress={() => setEditing(next)} />
  const configUnread = config.isError && !config.data && (
    <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{t('schoolPages.profile.unread')}</span>} onPress={() => void config.refetch()} />
  )

  const identity = (
    <Section id="identity">
      <GroupedList header={t('schoolPages.profile.groups.identity')} footer={canViewBranding ? t('schoolPages.profile.foot.colour') : undefined}>
        <ListRow title={t('schoolPages.profile.rows.name')} value={school.name} />
        {school.shortName && <ListRow title={t('schoolProfile.fields.shortName')} value={school.shortName} />}
        <ListRow title={t('schoolProfile.fields.code')} value={or(school.code, notSet)} />
        {(isPabson || school.emisSchoolCode) && <ListRow title={t('schoolProfile.fields.governmentId')} value={or(school.emisSchoolCode, notSet)} />}
        <ListRow title={t('schoolProfile.fields.type')} value={(school.type && t(`schoolProfile.types.${school.type}`, { defaultValue: '' })) || notSet} />
        {canViewBranding && branding.data && (
          <>
            <ListRow title={t('schoolPages.profile.rows.nameOnDocuments')} subtitle={or(b?.formalName, t('schoolPages.profile.values.sameAsName'))} />
            <ListRow title={t('schoolPages.profile.rows.tagline')} value={or(b?.tagline)} />
            <ListRow title={t('schoolPages.profile.rows.pan')} value={or(b?.panNumber)} />
            <ListRow title={t('schoolPages.profile.rows.vat')} value={or(b?.vatNumber)} />
            <ListRow title={t('schoolPages.profile.rows.logo')} value={urls?.logo ? <Thumb src={urls.logo} /> : notAdded} />
            <ListRow
              title={t('schoolPages.profile.rows.colour')}
              value={
                colour ? (
                  <span className="inline-flex items-center gap-2 font-mono">
                    <Swatch hex={colour} />
                    {colour.toUpperCase()}
                  </span>
                ) : (
                  notSet
                )
              }
            />
          </>
        )}
        {isAdmin && edit(t('schoolPages.profile.edit.details'), { kind: 'record', part: 'details' })}
        {canConfigureBranding && branding.data && edit(t('schoolPages.profile.edit.identity'), { kind: 'branding', part: 'identity' })}
      </GroupedList>
    </Section>
  )

  const contact = (
    <Section id="contact">
      <GroupedList header={t('schoolPages.profile.groups.contact')} footer={isAdmin ? undefined : t('schoolPages.profile.foot.adminOnly')}>
        <ListRow title={t('schoolPages.profile.rows.address')} subtitle={or(addressLine)} />
        <ListRow title={t('schoolProfile.fields.phone')} value={or(school.phone)} />
        <ListRow title={t('schoolProfile.fields.email')} value={or(school.email)} />
        {school.website && <ListRow title={t('schoolProfile.fields.website')} value={school.website} />}
        {isAdmin && edit(t('schoolPages.profile.edit.contact'), { kind: 'record', part: 'contact' })}
      </GroupedList>
    </Section>
  )

  const documents = canViewBranding && branding.data && (
    <Section id="documents">
      <GroupedList header={t('schoolPages.profile.groups.documents')} footer={t('schoolPages.profile.foot.branding')}>
        <ListRow title={t('schoolPages.profile.rows.addressLines')} subtitle={b?.addressLines?.length ? b.addressLines.join(', ') : notAdded} />
        <ListRow title={t('schoolProfile.fields.phone')} value={or(b?.phone)} />
        <ListRow title={t('schoolProfile.fields.email')} value={or(b?.email)} />
        {canConfigureBranding && edit(t('schoolPages.profile.edit.documents'), { kind: 'branding', part: 'documents' })}
      </GroupedList>
    </Section>
  )

  const signature = canViewBranding && branding.data && (
    <Section id="signature">
      <GroupedList header={t('schoolPages.profile.groups.signature')}>
        <ListRow title={t('schoolPages.profile.rows.signature')} value={urls?.principalSignature ? <Thumb src={urls.principalSignature} /> : notAdded} />
        {canConfigureBranding && edit(t('schoolPages.profile.edit.signature'), { kind: 'branding', part: 'signature' })}
      </GroupedList>
    </Section>
  )

  const schoolDay = (
    <Section id="day">
      <GroupedList
        header={t('schoolPages.profile.groups.day')}
        footer={dayLocked ? (yearName ? t('schoolPages.profile.foot.locked', { year: n(yearName) }) : t('schoolPages.profile.foot.lockedNoName')) : undefined}
      >
        <ListRow title={t('schoolProfile.fields.start')} value={fromConfig(() => clock(c.startTime))} />
        <ListRow title={t('schoolProfile.fields.end')} value={fromConfig(() => clock(c.endTime))} />
        <ListRow title={t('schoolProfile.fields.period')} value={fromConfig(() => (c.periodDuration ? t('schoolProfile.minutes', { count: c.periodDuration }) : notSet))} />
        {configUnread}
        {isAdmin && !dayLocked && config.data && edit(t('schoolPages.profile.edit.day'), { kind: 'record', part: 'day' })}
      </GroupedList>
    </Section>
  )

  const attendance = (
    <Section id="attendance">
      <GroupedList header={t('schoolPages.profile.groups.attendance')} footer={isAdmin || mayEditBacklog ? undefined : t('schoolPages.attendance.adminOnly')}>
        <ListRow
          title={t('schoolPages.attendance.cardTitle')}
          value={fromConfig(() => (policy ? t(`schoolPages.overview.policy.${policy}`, { defaultValue: t('schoolPages.overview.chip.set') }) : notSet))}
        />
        <ListRow
          title={t('schoolPages.profile.rows.staffAttendance')}
          value={fromConfig(() => (c.features?.staffAttendance ? t('schoolPages.profile.values.on') : t('schoolPages.profile.values.off')))}
        />
        {config.data && <ListRow title={t('schoolPages.backlog.row')} value={t('schoolPages.backlog.value', { count: backlogDaysOf(c), n: n(String(backlogDaysOf(c))) })} />}
        {configUnread}
        {isAdmin && config.data && edit(t('schoolPages.profile.edit.attendance'), { kind: 'attendance' })}
        {mayEditBacklog && config.data && edit(t('schoolPages.backlog.edit'), { kind: 'backlog' })}
      </GroupedList>
    </Section>
  )

  return (
    <>
      {isPhone ? (
        <div className="flex flex-col gap-5">
          {identity}
          {contact}
          {documents}
          {signature}
          {schoolDay}
          {attendance}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            {identity}
            {signature}
          </div>
          <div className="flex flex-col gap-5">
            {contact}
            {documents}
            {schoolDay}
            {attendance}
          </div>
        </div>
      )}
      {editing?.kind === 'record' && <SchoolRecordPanel part={editing.part} schoolId={schoolId} school={school} day={day} onClose={() => setEditing(null)} />}
      {editing?.kind === 'branding' && branding.data && (
        <BrandingPanel part={editing.part} schoolId={schoolId} data={branding.data as BrandingResponse} focusTax={openPanel === 'tax'} onClose={() => setEditing(null)} />
      )}
      {editing?.kind === 'attendance' && <AttendancePanel schoolId={schoolId} onClose={() => setEditing(null)} />}
      {editing?.kind === 'backlog' && <BacklogPanel schoolId={schoolId} days={backlogDaysOf(c)} onClose={() => setEditing(null)} />}
    </>
  )
}
