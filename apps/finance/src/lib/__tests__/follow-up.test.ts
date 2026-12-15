import { describe, expect, it } from 'vitest'
import type { FollowUp, FollowUpReasonCode } from '@edforge/types'
import en from '../../../../../packages/i18n/src/locales/en/payments.json'
import ne from '../../../../../packages/i18n/src/locales/ne/payments.json'
import { promiseChipState, promiseDateRange, promiseDateValid, reasonWords, reminderDraft, topReasons, whatsappLink } from '../follow-up'

type Bag = Record<string, unknown>
const lookup = (bag: Bag, key: string): unknown => key.split('.').reduce<unknown>((o, p) => (o as Bag | undefined)?.[p], bag)
/** A small i18next stand-in: nested keys, `{{x}}` and the _one/_other plural of `count`. */
const translator =
  (defaultLng: 'en' | 'ne' = 'en') =>
  (key: string, o: Record<string, unknown> = {}) => {
    const bag = ((o.lng ?? defaultLng) === 'ne' ? ne : en) as Bag
    const plural = typeof o.count === 'number' ? `${key}_${o.count === 1 ? 'one' : 'other'}` : key
    const raw = lookup(bag, plural) ?? lookup(bag, key)
    if (typeof raw !== 'string') throw new Error(`missing key ${key}`)
    return raw.replace(/\{\{(\w+)\}\}/g, (_, n) => String(o[n] ?? ''))
  }

const CODES: FollowUpReasonCode[] = ['DAYS_LATE', 'NEVER_PAID', 'NO_RECENT_PAYMENT', 'PREVIOUS_DUES', 'HIGH_BALANCE', 'ON_AGREEMENT', 'PROMISE_BROKEN', 'PROMISE_PENDING', 'REMINDED_RECENTLY']

describe('reason words', () => {
  it.each(CODES)('%s has words in English and Nepali, never the score', (code) => {
    for (const lng of ['en', 'ne'] as const) {
      const t = translator(lng)
      const words = reasonWords(t, { code, points: 40, value: 78 }, { promisedDate: '2083-09-05', dateLabel: '5 Poush' })
      expect(words.length).toBeGreaterThan(0)
      expect(words).not.toMatch(/\{\{|score|points/)
    }
  })

  it('reads the examples in plain words', () => {
    const t = translator()
    expect(reasonWords(t, { code: 'DAYS_LATE', points: 1, value: 78 })).toBe('78 days late')
    expect(reasonWords(t, { code: 'DAYS_LATE', points: 1, value: 1 })).toBe('1 day late')
    expect(reasonWords(t, { code: 'NEVER_PAID', points: 1 })).toBe('Has never paid')
    expect(reasonWords(t, { code: 'PROMISE_BROKEN', points: 1, value: 4 }, { promisedDate: 'x', dateLabel: '5 Poush' })).toBe('Promised 5 Poush, not paid')
    expect(reasonWords(t, { code: 'REMINDED_RECENTLY', points: 1, value: 2 })).toBe('Reminded 2 days ago')
  })

  it('keeps the two most telling reasons and drops codes it does not know', () => {
    const followUp = {
      priority: 'high',
      score: 90,
      reasons: [
        { code: 'HIGH_BALANCE', points: 10 },
        { code: 'DAYS_LATE', points: 40, value: 78 },
        { code: 'PROMISE_BROKEN', points: 30, value: 4 },
        { code: 'SOMETHING_NEW', points: 99 },
      ],
    } as unknown as FollowUp
    expect(topReasons(followUp).map((r) => r.code)).toEqual(['PROMISE_BROKEN', 'DAYS_LATE'])
    expect(topReasons(undefined)).toEqual([])
  })
})

describe('reminder draft', () => {
  const facts = { family: 'Thapa', amount: 'Rs 12,000', oldestDue: '5 Poush', school: 'Hill School' }
  it('names the family, the amount, the oldest due date and the school, in English', () => {
    const text = reminderDraft(translator(), 'en', facts)
    for (const part of ['Thapa', 'Rs 12,000', '5 Poush', 'Hill School']) expect(text).toContain(part)
  })
  it('does the same in Nepali, whatever the page language', () => {
    const text = reminderDraft(translator('en'), 'ne', facts)
    for (const part of ['Thapa', 'Rs 12,000', '5 Poush', 'Hill School']) expect(text).toContain(part)
    expect(text).toMatch(/[ऀ-ॿ]/)
  })
  it('adds the broken-promise line and the payment link only when there are any', () => {
    expect(reminderDraft(translator(), 'en', facts)).not.toContain('http')
    const text = reminderDraft(translator(), 'en', { ...facts, brokenPromise: true, paymentLink: 'https://pay.example/x' })
    expect(text).toContain('payment date that has passed')
    expect(text).toContain('https://pay.example/x')
  })
  it('opens WhatsApp with the text on the payer phone, and nothing without one', () => {
    expect(whatsappLink('+977 980-000 0001', 'a b')).toBe('https://wa.me/9779800000001?text=a%20b')
    expect(whatsappLink(undefined, 'a')).toBeNull()
  })
})

describe('promise date and state', () => {
  it('runs from today to 90 days ahead', () => {
    expect(promiseDateRange('2026-12-15')).toEqual({ min: '2026-12-15', max: '2027-03-15' })
    expect(promiseDateValid('2026-12-15', '2026-12-15')).toBe(true)
    expect(promiseDateValid('2027-03-15', '2026-12-15')).toBe(true)
    expect(promiseDateValid('2026-12-14', '2026-12-15')).toBe(false)
    expect(promiseDateValid('2027-03-16', '2026-12-15')).toBe(false)
    expect(promiseDateValid('', '2026-12-15')).toBe(false)
  })
  it('shows pending, kept and broken only', () => {
    expect(promiseChipState({ id: '1', amount: 1, promisedDate: '2026-12-20', state: 'pending' })).toBe('pending')
    expect(promiseChipState({ id: '1', amount: 1, promisedDate: '2026-12-20', state: 'cancelled' })).toBeNull()
    expect(promiseChipState(undefined)).toBeNull()
  })
})
