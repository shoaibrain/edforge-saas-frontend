import { describe, expect, it } from 'vitest'
import { privateAddress, withoutPaperChecks } from '../private-addresses'

describe('withoutPaperChecks', () => {
  it.each([
    'https://app.example.com/verify/abc123',
    'https://app.example.com/verify/abc123?lang=ne',
    'https://app.example.com/login?redirect=%2Fverify%2Fabc123',
  ])('drops %s', (url) => {
    expect(withoutPaperChecks({ url })).toBeNull()
  })

  it.each(['https://app.example.com/home', 'https://app.example.com/academics/verify-marks', 'https://app.example.com/verify'])('keeps %s', (url) => {
    expect(withoutPaperChecks({ url })).toEqual({ url })
  })
})

describe('privateAddress', () => {
  it('drops a paper check and cuts the token from an inquiry link', () => {
    expect(privateAddress({ url: 'https://x.test/verify/abc_123' })).toBeNull()
    expect(privateAddress({ url: 'https://x.test/inquire/abc_123' })).toEqual({ url: 'https://x.test/inquire/[token]' })
  })
})
