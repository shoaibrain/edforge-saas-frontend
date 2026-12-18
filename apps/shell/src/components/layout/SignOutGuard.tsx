/**
 * Sign-out with saves still on this device (S1-10, FR-3): the menu already
 * tried to send them; whatever is left is named by its kind and, for
 * attendance, by its classroom ("Attendance for Grade 6 A is waiting to
 * send"), and signing out anyway removes it from the device. No silent data loss.
 */
import { Button, Modal, ModalFooter } from '@edforge/ui'
import { normalizePlatformLanguage, useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useWaitingSaves, type WaitingSave } from '@edforge/config/waiting-saves'
import { useAuthStore } from '../../stores/auth.store'

const ATTENDANCE = 'StudentSectionAttendanceEvent'

function listOf(names: readonly string[], language: string): string {
  try {
    return new Intl.ListFormat(language, { type: 'conjunction' }).format(names)
  } catch {
    return names.join(', ')
  }
}

/** The classrooms' names, when every waiting attendance save carries one. */
function classroomNames(saves: readonly WaitingSave[]): string[] {
  const names = saves.map((s) => s.label?.trim() ?? '')
  return names.every(Boolean) ? [...new Set(names)] : []
}

export function SignOutGuard() {
  const { t, i18n } = useTranslation('nav')
  const unsent = useAuthStore((s) => s.unsentOnSignOut)
  const cancel = useAuthStore((s) => s.cancelSignOut)
  const logout = useAuthStore((s) => s.logout)
  const waiting = useWaitingSaves()
  if (!unsent) return null

  const language = normalizePlatformLanguage(i18n.language)
  const saves = waiting.filter((s) => s.status !== 'sent')
  const attendance = saves.filter((s) => s.kind === ATTENDANCE)
  const total = Math.max(unsent, saves.length)
  const n = localDigits(total, language)
  const names = classroomNames(attendance)
  const onlyAttendance = attendance.length === total

  let title: string
  let named = ''
  if (onlyAttendance && total === 1 && names.length === 1) {
    title = t('unsentOnSignOut.attendanceNamed', { name: names[0] })
  } else if (onlyAttendance) {
    title = t('unsentOnSignOut.attendance', { count: total, n })
    if (names.length > 0) named = t('unsentOnSignOut.classes', { names: listOf(names, language) })
  } else {
    title = t('unsentOnSignOut.saves', { count: total, n })
    if (attendance.length > 0 && names.length > 0) named = t('unsentOnSignOut.attendanceFor', { names: listOf(names, language) })
  }
  const description = [named, t('unsentOnSignOut.body')].filter(Boolean).join(' ')

  return (
    <Modal open onClose={cancel} title={title} description={description} size="sm" presentation="auto">
      <ModalFooter>
        <Button variant="outline" onClick={cancel}>{t('unsentOnSignOut.cancel')}</Button>
        <Button variant="danger" onClick={() => void logout()}>{t('unsentOnSignOut.confirm')}</Button>
      </ModalFooter>
    </Modal>
  )
}
