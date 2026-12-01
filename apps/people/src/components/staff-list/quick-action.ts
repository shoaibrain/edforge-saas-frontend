import { localDigits } from '@edforge/date-utils'
import type { PersonRow } from '../../lib/people'
import type { Tone } from '../people-ui/tones'

export type QuickAction = 'giveLogin' | 'resendLogin' | 'turnOffLogin' | 'assignClassroom' | 'addPhone' | 'backToWorking' | 'completeRecord'

export const ACTION_TONE: Record<QuickAction, Tone> = {
  giveLogin: 'action',
  resendLogin: 'action',
  turnOffLogin: 'danger',
  assignClassroom: 'action',
  addPhone: 'action',
  backToWorking: 'action',
  completeRecord: 'action',
}

/** The one thing to do for this person, or none. */
export function nextAction(row: PersonRow): QuickAction | undefined {
  if (row.flag === 'leftlogin') return 'turnOffLogin'
  if (row.today.kind === 'suspended') return 'backToWorking'
  if (row.today.kind === 'left') return undefined
  if (row.flag === 'nologin') return 'giveLogin'
  if (row.flag === 'invited') return 'resendLogin'
  if (row.flag === 'noroom') return 'assignClassroom'
  if (row.flag === 'nophone') return 'addPhone'
  if (!row.readiness.record) return 'completeRecord'
  return undefined
}


/** "today", "5 days ago", with the number in the language's digits. */
export function daysAgo(t: (k: string, o?: Record<string, unknown>) => string, iso: string | undefined, today: string, language: string | undefined): string | undefined {
  if (!iso) return undefined
  const d = Math.round((Date.parse(today) - Date.parse(iso.slice(0, 10))) / 86_400_000)
  return d <= 0 ? t('time.today') : t('time.daysAgo', { count: d, n: localDigits(d, language) })
}
