import { afterEach, describe, expect, it } from 'vitest'
import {
  DEVICE_LANGUAGE_KEY,
  captureDeviceLanguage,
  deviceLanguage,
  resolveSignInLanguage,
  savedLanguage,
  setDeviceLanguage,
} from '../language'

afterEach(() => {
  window.localStorage.clear()
  captureDeviceLanguage()
})

describe('resolveSignInLanguage', () => {
  it('keeps a Nepali device in Nepali while the server still holds its en-US default', () => {
    expect(resolveSignInLanguage({ saved: 'en-US', device: 'ne', workspace: 'en-US', browser: ['en-GB'] })).toBe('ne')
  })

  it('applies a saved choice over the device', () => {
    expect(resolveSignInLanguage({ saved: 'en', device: 'ne', workspace: 'ne-NP', browser: ['ne'] })).toBe('en')
    expect(resolveSignInLanguage({ saved: 'ne', device: 'en', workspace: 'en-US', browser: ['en'] })).toBe('ne')
  })

  it('uses the workspace language on a device with no choice', () => {
    expect(resolveSignInLanguage({ saved: 'en-US', device: null, workspace: 'ne-NP', browser: ['en-US'] })).toBe('ne')
  })

  it('falls back to the browser, then English', () => {
    expect(resolveSignInLanguage({ saved: undefined, device: null, workspace: undefined, browser: ['ne-NP', 'en'] })).toBe('ne')
    expect(resolveSignInLanguage({ saved: undefined, device: null, workspace: 'fr-FR', browser: ['de'] })).toBe('en')
  })
})

describe('savedLanguage', () => {
  it('counts only en and ne as chosen', () => {
    expect(savedLanguage('en')).toBe('en')
    expect(savedLanguage('ne')).toBe('ne')
    expect(savedLanguage('en-US')).toBeNull()
    expect(savedLanguage('ne-NP')).toBeNull()
    expect(savedLanguage(undefined)).toBeNull()
  })
})

describe('the device choice', () => {
  it('is read before i18n starts, not after it caches the browser language', () => {
    expect(deviceLanguage()).toBeNull()
    window.localStorage.setItem(DEVICE_LANGUAGE_KEY, 'en')
    expect(deviceLanguage()).toBeNull()
    captureDeviceLanguage()
    expect(deviceLanguage()).toBe('en')
  })

  it('is written when the person picks one', () => {
    setDeviceLanguage('ne')
    expect(deviceLanguage()).toBe('ne')
    expect(window.localStorage.getItem(DEVICE_LANGUAGE_KEY)).toBe('ne')
  })
})
