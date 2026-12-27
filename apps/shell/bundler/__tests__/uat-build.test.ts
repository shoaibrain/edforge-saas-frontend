import { describe, expect, it } from 'vitest'
import { uatPagesDefines } from '../uat-build'

const mark = (env: Record<string, string>, apiUrl = 'https://api.example.test') => uatPagesDefines(env, apiUrl)['import.meta.env.PUBLIC_UAT_PAGES']

describe('which builds draw the pages still on trial', () => {
  it('Vercel’s preview of uat does', () => {
    expect(mark({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'uat' })).toBe('"on"')
  })

  it('production never does, from main or from a promoted uat deployment', () => {
    expect(mark({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main' })).toBe('""')
    expect(mark({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'uat' })).toBe('""')
  })

  it('nor does any other branch, or a build that says nothing about itself', () => {
    expect(mark({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'release' })).toBe('""')
    expect(mark({})).toBe('""')
  })

  it('the mocked capture build does, so the pages can be scored', () => {
    expect(mark({}, 'http://localhost:9999')).toBe('"on"')
  })
})
