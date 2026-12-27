/**
 * The staff Today's words that today's live Today already shows in Nepali, by
 * the same translations. A text with none yet stays as it is written.
 */
import { useCallback } from 'react'
import { useTranslation } from '@edforge/i18n'

const KEYS: Record<string, string> = {
  'Today': 'dashboard:todayPage.title',
  'Attendance': 'dashboard:phone.live.label',
  'Take attendance': 'dashboard:phoneToday.teacher.takeAttendance',
  'Your day': 'dashboard:phoneToday.day.title',
  'Coming up': 'dashboard:phoneToday.deck.comingUp.label',
  'Staff away': 'dashboard:phoneToday.deck.staffAway.label',
  'Students to follow up': 'dashboard:todayPage.followUp.title',
  'No one is absent or late today.': 'dashboard:todayPage.followUp.none',
  'No school today': 'dashboard:phone.schools.noSchool',
  'Take a payment': 'dashboard:phoneToday.deck.takePayment.label',
  'Admit a student': 'nav:search.action.admit',
  'Enter scores': 'academics:classes.teacher.enterScores',
}

export function useSaid() {
  const { t, i18n } = useTranslation(['dashboard', 'nav', 'academics'])
  const said = useCallback((text: string) => (KEYS[text] ? t(KEYS[text], { defaultValue: text }) : text), [t])
  return { said, language: i18n.language }
}
