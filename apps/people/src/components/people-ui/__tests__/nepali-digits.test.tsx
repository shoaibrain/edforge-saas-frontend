/**
 * Nepali reads Devanagari digits everywhere a count shows: To-do flags, the
 * Set-up column, "n days ago", "n more"; and the Latest feed names an
 * unknown person without a doubled possessive.
 */
import '@testing-library/jest-dom/vitest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type { PeopleAuditEventDto } from '@aibrains/shared-types'
import { Flag } from '@edforge/ui'
import { localDigits } from '@edforge/date-utils'
import { ReadyDots } from '../parts'
import { eventText } from '../audit'
import { daysAgo } from '../../staff-list/quick-action'

const i18n = initI18n()
const t = (k: string, o?: Record<string, unknown>) => i18n.getFixedT('ne', 'people')(k, o) as string

beforeAll(async () => {
  await i18n.changeLanguage('ne')
})
afterAll(async () => {
  await i18n.changeLanguage('en')
})

describe('Nepali digits', () => {
  it('writes "n days ago" in Devanagari', () => {
    expect(daysAgo(t, '2026-11-24', '2026-11-27', 'ne')).toBe('३ दिन अघि')
    expect(daysAgo(t, '2026-11-24', '2026-11-27', 'en')).toBe('3 दिन अघि')
  })

  it('writes "n more" in Devanagari', () => {
    expect(t('peopleOverview.waiting.cantMore', { names: 'क', n: localDigits(8, 'ne') })).toBe('क र थप ८')
  })

  it('writes the Set-up count in Devanagari', () => {
    render(<ReadyDots row={{ readiness: { record: true, job: true, login: false, classrooms: null }, ready: 2, readyOf: 3 }} />)
    expect(screen.getByText('३ मध्ये २')).toBeInTheDocument()
  })

  it('shows a flag count already in the reader digits', () => {
    render(<Flag tone="orange" count={localDigits(11, 'ne')} label="x" />)
    expect(screen.getByRole('button')).toHaveTextContent('११')
  })
})

describe('Latest feed in Nepali', () => {
  it('does not double the possessive for someone not on the roster', () => {
    const e = { action: 'USER_CREATED', actor: { kind: 'system' }, subject: { userId: 'gone' } } as unknown as PeopleAuditEventDto
    const text = eventText(e, [], t)
    expect(text).not.toContain('कसैको को')
    expect(text).toBe('EdForge ले कसै को लगइन बनाउनुभयो')
  })
})
