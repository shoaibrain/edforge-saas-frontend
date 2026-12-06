import { afterEach, describe, expect, it } from 'vitest'
import {
  activeSchoolKey,
  attendanceDraftKey,
  isUserScopedKey,
  markDraftKey,
  onboardingCompletedKey,
  onboardingSessionKey,
  paymentCallbackKey,
  purgeUserScopedStorage,
  SCHOOL_SESSION_KEY,
  wizardDraftKey,
} from '../user-storage'

// Device settings the purge must leave alone.
const DEVICE = { 'edforge-theme': 'dark', 'edforge-language': 'ne', 'edforge-language-choice': 'ne', 'edforge-debug': '1', 'edforge:chunk-reload': '1' }

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('user-scoped storage registry (H5, S1-09)', () => {
  it('builds the keys the modules have always used', () => {
    expect(attendanceDraftKey('sch-1', 'sec-1', '2026-12-06')).toBe('attendance:sch-1:sec-1:2026-12-06')
    expect(markDraftKey('ex-1', 'ec-1', '6')).toBe('exam-marks:ex-1:ec-1:6')
    expect(onboardingSessionKey('ten-1')).toBe('edforge-onboarding-ten-1')
    expect(onboardingCompletedKey('ten-1')).toBe('edforge-onboarding-completed-ten-1')
    expect(paymentCallbackKey('cs_1')).toBe('payment_verified_cs_1')
    expect(activeSchoolKey('u-1')).toBe('edforge-active-school-u-1')
    expect(wizardDraftKey('enrol')).toBe('edforge-wizard:enrol')
  })

  it('removes every family from both stores and keeps theme and language', () => {
    const local = [
      attendanceDraftKey('sch-1', 'sec-1', '2026-12-06'),
      markDraftKey('ex-1', 'ec-1', '6'),
      onboardingCompletedKey('ten-1'),
      wizardDraftKey('enrol'),
      activeSchoolKey('u-1'),
    ]
    const session = [onboardingSessionKey('ten-1'), paymentCallbackKey('cs_1'), SCHOOL_SESSION_KEY]
    for (const k of local) localStorage.setItem(k, 'x')
    for (const k of session) sessionStorage.setItem(k, 'x')
    for (const [k, v] of Object.entries(DEVICE)) localStorage.setItem(k, v)
    sessionStorage.setItem('edforge-language', 'ne')

    const removed = purgeUserScopedStorage()

    expect(removed.sort()).toEqual([...local, ...session].sort())
    for (const k of [...local, ...session]) {
      expect(localStorage.getItem(k)).toBeNull()
      expect(sessionStorage.getItem(k)).toBeNull()
    }
    for (const [k, v] of Object.entries(DEVICE)) expect(localStorage.getItem(k)).toBe(v)
    expect(sessionStorage.getItem('edforge-language')).toBe('ne')
  })

  it('tells user-scoped keys from device keys', () => {
    expect(isUserScopedKey('attendance:a:b:c')).toBe(true)
    expect(isUserScopedKey('edforge-theme')).toBe(false)
  })

  it('is a no-op on empty stores', () => {
    expect(purgeUserScopedStorage()).toEqual([])
  })
})
