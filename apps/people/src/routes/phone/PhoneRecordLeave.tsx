/**
 * P6 Record or request leave on a phone (/people/leave?rec=true, #717 plan
 * §4 B1). Record creates and approves in one go (as the desktop form does);
 * Request leaves it waiting. Who and Type are picker sheets; Full day,
 * Morning (`half_day_am`) or Afternoon (`half_day_pm`), all three accepted by
 * the create-leave contract; BS dates; the school days it takes; a reason.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import type { LeaveDurationType, LeaveType } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { StaffAvatar } from '../../components/people-ui/StaffAvatar'
import { EmptyState, FormSection, GroupedList, ListRow, MobilePageFrame, PickerSheet, SegmentedControl, StickySaveBar, useOnlineStatus } from '@edforge/ui'
import { Textarea } from '@edforge/ui/forms'
import { useActiveSchoolId } from '../../stores/app.store'
import { usePeopleRoster, useSchoolDays } from '../../hooks/usePeopleData'
import { useRecordLeave } from '../../hooks/useLeaveDecisions'
import { useStaffRights } from '../../hooks/useStaffRights'
import { daysBetween, jobKey, leaveTypeKey, offeredLeaveTypes, weekdayOf, workingDaysOff, type LeaveSearch } from '../../lib/people'
import { SchoolDateField } from '../../components/people-ui/SchoolDateField'

type Mode = 'record' | 'request'
type When = 'full_day' | 'half_day_am' | 'half_day_pm'
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

export function PhoneRecordLeave() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as LeaveSearch
  const schoolId = useActiveSchoolId()
  const { canDecideLeave } = useStaffRights(schoolId)
  const archetype = useTenantContext().archetype ?? null
  const { today } = useSchoolDate()
  const schoolDays = useSchoolDays(schoolId)
  const roster = usePeopleRoster(schoolId, { classrooms: true })
  const recorder = useRecordLeave()
  const online = useOnlineStatus()
  const offered = offeredLeaveTypes(archetype)
  const [mode, setMode] = useState<Mode>('record')
  const [staffId, setStaffId] = useState<string | null>(search.who ?? null)
  const [type, setType] = useState<LeaveType>(offered.includes('sick') ? 'sick' : offered[0])
  const [when, setWhen] = useState<When>('full_day')
  const [from, setFrom] = useState(search.day ?? today)
  const [to, setTo] = useState(search.day ?? today)
  const [reason, setReason] = useState('')
  const [picker, setPicker] = useState<null | 'who' | 'type'>(null)
  const n = (v: number) => localDigits(v, i18n.language)

  const people = useMemo(() => roster.rows.filter((r) => r.onStaff && r.today.kind !== 'suspended'), [roster.rows])
  const person = people.find((p) => p.id === staffId)
  const end = when === 'full_day' ? to : from
  const valid = !!person && !!from && !!end && end >= from
  const days = valid ? workingDaysOff({ startDate: from, endDate: end, durationType: when }, schoolDays) : 0
  const closed = valid ? [...new Set(daysBetween(from, end).map(weekdayOf).filter((w) => !schoolDays.includes(w)))] : []
  const rooms = person?.teaching.classrooms.length ?? 0

  const close = () =>
    void navigate({ to: '/leave', search: (prev: Record<string, unknown>) => ({ ...prev, rec: undefined, who: undefined, day: undefined }), replace: true })

  const save = async () => {
    if (!online || !valid || !person || days <= 0) return
    const made = await recorder.submit({ staffId: person.id, leaveType: type, startDate: from, endDate: end, durationType: when as LeaveDurationType, reason }, mode === 'record')
    if (made) close()
  }

  const frame = (children: React.ReactNode, bottomBar?: React.ReactNode) => (
    <MobilePageFrame title={t('leaveBoard.title')} titleDisplay="hidden" chrome="pushed" hideTabBar back={{ label: t('actions.cancel'), onPress: () => close(), chevron: false }} bottomBar={bottomBar}>
      {children}
    </MobilePageFrame>
  )
  if (!canDecideLeave) return frame(<EmptyState size="card" title={t('leaveBoard.phone.adminsOnly')} />)

  const weekday = (w: number) => t(`leaveBoard.weekday.${WEEKDAYS[w]}`)
  return frame(
    <>
      <SegmentedControl
        aria-label={t('leaveBoard.phone.mode')}
        value={mode}
        onChange={(v) => setMode(v as Mode)}
        tabs={[{ id: 'record', label: t('leaveBoard.record.open') }, { id: 'request', label: t('leaveBoard.phone.request') }]}
      />
      <GroupedList aria-label={t('leaveBoard.phone.whoAndType')}>
        <ListRow
          title={t('leaveBoard.record.who')}
          value={
            person ? (
              <span className="inline-flex items-center gap-2 text-base text-[rgb(var(--text-primary))]">
                <StaffAvatar decorative name={person.name} size="sm" className="ring-0" staffId={person.id} photoUrl={person.staff.photoUrl} />
                {person.name}
              </span>
            ) : (
              t('leaveBoard.record.whoPh')
            )
          }
          onPress={() => setPicker('who')}
        />
        <ListRow title={t('leaveBoard.phone.type')} value={t(leaveTypeKey(type, archetype))} onPress={() => setPicker('type')} />
      </GroupedList>

      <FormSection title={t('leaveBoard.phone.when')} footer={valid ? [t('leaveBoard.phone.schoolDays', { count: days, n: n(days) }), ...closed.map((w) => t('leaveBoard.phone.dayOff', { day: weekday(w) }))].join(' · ') : undefined}>
        <SegmentedControl
          aria-label={t('leaveBoard.phone.when')}
          value={when}
          onChange={(v) => setWhen(v as When)}
          tabs={[
            { id: 'full_day', label: t('leaveBoard.phone.fullDay') },
            { id: 'half_day_am', label: t('leaveBoard.phone.morning') },
            { id: 'half_day_pm', label: t('leaveBoard.phone.afternoon') },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <SchoolDateField id="rec-from" label={when === 'full_day' ? t('leaveBoard.record.from') : t('leaveBoard.record.on')} value={from} onChange={(d) => { setFrom(d); if (d > to) setTo(d) }} required />
          {when === 'full_day' && <SchoolDateField id="rec-to" label={t('leaveBoard.record.to')} value={to} onChange={setTo} required error={to && from && to < from ? t('leaveBoard.record.order') : undefined} />}
        </div>
      </FormSection>

      <FormSection title={t('leaveBoard.record.why')} footer={[mode === 'record' ? t('leaveBoard.phone.recordNote') : t('leaveBoard.phone.requestNote'), rooms > 0 ? t('leaveBoard.phone.willNeedCover', { count: rooms, n: n(rooms) }) : ''].filter(Boolean).join(' ')}>
        <Textarea aria-label={t('leaveBoard.record.why')} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('leaveBoard.phone.reasonPh')} rows={3} maxLength={500} className="text-base" />
      </FormSection>

      <PickerSheet
        open={picker === 'who'}
        onClose={() => setPicker(null)}
        title={t('leaveBoard.record.who')}
        options={people.map((p) => ({ value: p.id, label: p.name, description: t(jobKey(p.staff.role), { defaultValue: p.staff.role }) }))}
        value={staffId}
        onSelect={setStaffId}
        searchPlaceholder={t('staffList.phone.search')}
      />
      <PickerSheet
        open={picker === 'type'}
        onClose={() => setPicker(null)}
        title={t('leaveBoard.phone.type')}
        options={offered.map((k) => ({ value: k, label: t(leaveTypeKey(k, archetype)) }))}
        value={type}
        onSelect={(v) => setType(v as LeaveType)}
      />
    </>,
    <StickySaveBar
      summary={online ? undefined : t(mode === 'record' ? 'leaveBoard.record.offline' : 'leaveBoard.phone.requestOffline')}
      primary={{
        label: mode === 'record' ? t('leaveBoard.phone.recordDays', { count: days, n: n(days) }) : t('leaveBoard.phone.requestDays', { count: days, n: n(days) }),
        onPress: () => void save(),
        disabled: !online || !valid || days <= 0,
        busy: recorder.busy,
      }}
    />,
  )
}
