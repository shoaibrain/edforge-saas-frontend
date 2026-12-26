/**
 * Boarders marked Missing at night attendance, above a warden's Today, and a
 * leader's where the v2 page isn't drawn (LeaderPage lists them itself). A row
 * stays until that night is saved again with the child In. Both today's and last
 * night's sheets are read, so midnight drops no one.
 */
import { useCallback, useEffect } from 'react'
import { useAssigned } from '../../config/place-assignments'
import { v2FrameOn, v2Role } from '../../config/nav-v2'
import { v2PageFor } from '../../config/nav-v2-pages'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useNightAttendanceAlerts } from '@edforge/api-client/hooks'
import { useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { GroupedList, InlineAlert, ListRow, useOnlineStatus } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { useAuthStore } from '../../stores/auth.store'

const READERS = ['admin', 'principal', 'vice-principal']
const EVERY = 60_000

export default function MissingBoarders() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const assigned = useAssigned()
  const warden = assigned.schoolId === schoolId && assigned.held.includes('warden')
  const role = v2Role(user, schoolId)
  const leader = !!role && READERS.includes(role)
  if (!schoolId || !(warden || leader)) return null
  if (leader && v2FrameOn() && v2PageFor('today', role)) return null
  return <Switched schoolId={schoolId} />
}

function Switched({ schoolId }: { schoolId: string }) {
  const { isOn } = useFeatureSwitches()
  if (!isOn('acadResidential') || !isOn('acadRollCall')) return null
  return <Missing schoolId={schoolId} />
}

const dayBefore = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

function Missing({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const today = useSchoolToday()
  const yesterday = dayBefore(today)
  const tonight = useNightAttendanceAlerts(schoolId, { date: today, session: 'night' })
  const last = useNightAttendanceAlerts(schoolId, { date: yesterday, session: 'night' })

  const { refetch: askTonight } = tonight
  const { refetch: askLast } = last
  const again = useCallback(() => {
    askTonight()
    askLast()
  }, [askTonight, askLast])
  // Today is left open all evening: ask again each minute.
  useEffect(() => {
    const timer = window.setInterval(again, EVERY)
    return () => window.clearInterval(timer)
  }, [again])

  // A sheet saved tonight that no longer lists a child has them In: last night's row goes.
  const inSinceThen = (child: { residenceId: string; studentId: string }) =>
    !!tonight.data && !tonight.data.notTaken.some((r) => r.residenceId === child.residenceId) && !tonight.data.absent.some((a) => a.studentId === child.studentId)
  const rows = [
    ...(tonight.data?.absent ?? []).map((child) => ({ ...child, night: today, when: t('todayPage.missingBoarders.tonight') })),
    ...(last.data?.absent ?? [])
      .filter((child) => !inSinceThen(child) && !tonight.data?.absent.some((a) => a.studentId === child.studentId))
      .map((child) => ({ ...child, night: yesterday, when: t('todayPage.missingBoarders.lastNight') })),
  ]
  const online = useOnlineStatus()
  const unchecked = !online || [tonight, last].some((read) => read.state === 'failed' || read.stale)
  // Silence means everyone is in, so a read still on its way says so.
  const checking = !unchecked && [tonight, last].some((read) => read.state === 'loading')

  if (rows.length === 0 && !unchecked && !checking) return null
  return (
    <section aria-label={t('todayPage.missingBoarders.title')} className="flex flex-col gap-2 px-4 pt-3 md:px-6">
      {rows.length > 0 && (
        <>
          <h2 role="alert" className="m-0 text-base font-semibold text-[rgb(var(--state-danger-fg))]">
            {t('todayPage.missingBoarders.title')}
          </h2>
          <GroupedList>
            {rows.map((child) => (
              <ListRow
                key={`${child.night}:${child.studentId}`}
                title={child.studentName ?? t('todayPage.missingBoarders.unnamed')}
                subtitle={`${child.residenceName} · ${child.when}`}
                status={{ tone: 'danger', label: t('todayPage.missingBoarders.missing') }}
                href={`/people/residence/night-attendance?residence=${encodeURIComponent(child.residenceId)}&night=${child.night}`}
              />
            ))}
          </GroupedList>
        </>
      )}
      {checking && (
        <p role="status" className="m-0 text-sm text-[rgb(var(--text-secondary))]">
          {t('todayPage.missingBoarders.checking')}
        </p>
      )}
      {unchecked && (
        <InlineAlert variant="warning">
          <span>{t('todayPage.missingBoarders.unchecked')} </span>
          <button type="button" className="ef-btn plain" onClick={again}>
            {t('todayPage.missingBoarders.retry')}
          </button>
        </InlineAlert>
      )}
    </section>
  )
}
