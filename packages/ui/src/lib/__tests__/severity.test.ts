import { beforeAll, describe, expect, it } from 'vitest'
import { i18n, initI18n } from '@edforge/i18n'
import { lateLabel, lateSeverity } from '../severity'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  await i18n.loadNamespaces('payments')
})

describe('lateSeverity', () => {
  it('is a warning under 60 days and danger from 60', () => {
    expect(lateSeverity(1)).toBe('warning')
    expect(lateSeverity(59)).toBe('warning')
    expect(lateSeverity(60)).toBe('danger')
    expect(lateSeverity(400)).toBe('danger')
  })
})

describe('lateLabel', () => {
  it('reads the existing plural key through the caller t', () => {
    const t = i18n.getFixedT('en', 'common')
    expect(lateLabel(1, t)).toBe('1 day late')
    expect(lateLabel(12, t)).toBe('12 days late')
  })

  it('passes the count to a caller-supplied key', () => {
    const calls: [string, { count: number }][] = []
    const t = (key: string, options: { count: number }) => {
      calls.push([key, options])
      return 'x'
    }
    expect(lateLabel(5, t, 'owed.daysLate')).toBe('x')
    expect(calls).toEqual([['owed.daysLate', { count: 5 }]])
  })
})
