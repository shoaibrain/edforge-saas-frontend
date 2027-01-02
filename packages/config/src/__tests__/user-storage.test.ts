import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  activeSchoolKey,
  attendanceDraftKey,
  isUserScopedKey,
  markDraftKey,
  onboardingCompletedKey,
  onboardingSessionKey,
  paymentCallbackKey,
  isOwnDraft,
  noticeDraftKey,
  purgeForeignDrafts,
  purgeUserScopedStorage,
  registerDraftSender,
  sendUnsentDrafts,
  setStorageOwnerSource,
  unsentRollCallKeys,
  PAPER_RENEWALS_KEY,
  SCHOOL_SESSION_KEY,
  wizardDraftKey,
  searchRecentKey,
} from '../user-storage'

// Device settings the purge must leave alone.
const DEVICE = { 'edforge-theme': 'dark', 'edforge-language': 'ne', 'edforge-language-choice': 'ne', 'edforge-debug': '1', 'edforge:chunk-reload': '1' }

afterEach(() => {
  setStorageOwnerSource(() => null)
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
    expect(searchRecentKey('sch-1')).toBe('edforge-search-recent:sch-1')
  })

  it('removes every family from both stores and keeps theme and language', () => {
    const local = [
      attendanceDraftKey('sch-1', 'sec-1', '2026-12-06'),
      markDraftKey('ex-1', 'ec-1', '6'),
      onboardingCompletedKey('ten-1'),
      wizardDraftKey('enrol'),
      activeSchoolKey('u-1'),
      searchRecentKey('sch-1'),
      PAPER_RENEWALS_KEY,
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

describe('draft owners and unsent roll calls (S1-10)', () => {
  const me = { userId: 'u-1', tenantId: 't-1' }
  const roll = (owner: unknown, dirty = true) => JSON.stringify({ entries: [{ studentId: 's1', status: 'absent' }], lastSavedAt: null, dirty, owner })

  it('keeps the drafts on request and removes everything else', () => {
    localStorage.setItem(attendanceDraftKey('s', 'c', 'd'), roll(me))
    localStorage.setItem(markDraftKey('e', 'p', '6'), '{}')
    localStorage.setItem(activeSchoolKey('u-1'), 'sch')
    expect(purgeUserScopedStorage({ keepDrafts: true })).toEqual([activeSchoolKey('u-1')])
    expect(localStorage.getItem(attendanceDraftKey('s', 'c', 'd'))).not.toBeNull()
  })

  it('an unstamped draft is nobody\'s once someone is signed in', () => {
    expect(isOwnDraft({}, null)).toBe(true)
    expect(isOwnDraft({}, me)).toBe(false)
    expect(isOwnDraft({ owner: me }, me)).toBe(true)
    expect(isOwnDraft({ owner: { ...me, tenantId: 't-2' } }, me)).toBe(false)
  })

  it('removes the drafts another user or tenant wrote, and keeps this user\'s', () => {
    const mine = attendanceDraftKey('s', 'c', '1')
    const theirs = attendanceDraftKey('s', 'c', '2')
    const legacy = markDraftKey('e', 'p', '6')
    localStorage.setItem(mine, roll(me))
    localStorage.setItem(theirs, roll({ userId: 'u-2', tenantId: 't-1' }))
    localStorage.setItem(legacy, JSON.stringify({ edits: {}, at: 1 }))
    expect(purgeForeignDrafts(me).sort()).toEqual([theirs, legacy].sort())
    expect(localStorage.getItem(mine)).not.toBeNull()
  })

  it('counts only this user\'s roll calls that are not sent', () => {
    setStorageOwnerSource(() => me)
    localStorage.setItem(attendanceDraftKey('s', 'c', '1'), roll(me))
    localStorage.setItem(attendanceDraftKey('s', 'c', '2'), roll(me, false))
    localStorage.setItem(attendanceDraftKey('s', 'c', '3'), roll({ userId: 'u-2', tenantId: 't-1' }))
    expect(unsentRollCallKeys()).toEqual([attendanceDraftKey('s', 'c', '1')])
  })

  it('tries the registered senders before counting, and gives up after the timeout', async () => {
    setStorageOwnerSource(() => me)
    const key = attendanceDraftKey('s', 'c', '1')
    localStorage.setItem(key, roll(me))
    const off = registerDraftSender(() => new Promise<void>(() => undefined))
    vi.useFakeTimers()
    try {
      const left = sendUnsentDrafts(100)
      await vi.advanceTimersByTimeAsync(100)
      expect(await left).toBe(1)
    } finally {
      vi.useRealTimers()
      off()
    }
    const off2 = registerDraftSender(async () => localStorage.setItem(key, roll(me, false)))
    expect(await sendUnsentDrafts()).toBe(0)
    off2()
  })
})

describe('a notice being written', () => {
  it('is kept when a session expires, and removed on sign-out', () => {
    const key = noticeDraftKey('u-1', 'sch-1')
    localStorage.setItem(key, '{}')
    purgeUserScopedStorage({ keepDrafts: true })
    expect(localStorage.getItem(key)).toBe('{}')
    purgeUserScopedStorage()
    expect(localStorage.getItem(key)).toBeNull()
  })
})
