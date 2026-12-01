import { describe, expect, it } from 'vitest'
import en from '@edforge/i18n/locales/en/dashboard.json'
import { getGreeting, getTimeOfDay } from '../greeting'

// 16:05 UTC is 21:50 in Kathmandu (UTC+5:45) and 11:05 in New York.
const AT = new Date('2026-12-01T16:05:00Z')

describe('greeting at the school (L-07)', () => {
  it('reads the hour in the school time zone, not the device one', () => {
    expect(getTimeOfDay('Asia/Kathmandu', AT)).toBe('night')
    expect(getTimeOfDay('America/New_York', AT)).toBe('morning')
  })

  it('falls back to the device hour for a zone that does not exist', () => {
    expect(getTimeOfDay('Not/AZone', AT)).toBe(getTimeOfDay(undefined, AT))
  })

  it('greets with the evening line late at night, in sentence case', () => {
    const t = ((key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], en)) as never
    expect(getGreeting('Shoaib', t, 'Asia/Kathmandu', AT)).toBe('Good evening, Shoaib')
    expect(getGreeting('Shoaib', t, 'America/New_York', AT)).toBe('Good morning, Shoaib')
  })
})
