import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useReportCardLetterhead } from '../useReportCardLetterhead'

const useSchoolBranding = vi.fn((schoolId?: string) =>
  schoolId ? { data: { branding: { formalName: 'Test Valley School', addressLines: ['Ridge Town'] }, urls: { logo: 'https://example.test/logo.png' } } } : { data: undefined }
)
vi.mock('@edforge/identity-services', () => ({ useSchoolBranding: (id?: string) => useSchoolBranding(id) }))
vi.mock('../../lib/i18n', () => ({ useAcademicsI18n: () => ({ t: (key: string) => key }) }))
const warning = vi.fn()
vi.mock('sonner', () => ({ toast: { warning: (...args: unknown[]) => warning(...args) } }))

describe('useReportCardLetterhead', () => {
  // No permission provider on purpose: whoever may print the card gets the letterhead.
  it('gives the school logo and address without a branding permission', () => {
    const { result } = renderHook(() => useReportCardLetterhead('school-1', true))
    expect(result.current).toMatchObject({ name: 'Test Valley School', logoUrl: 'https://example.test/logo.png', addressLines: ['Ridge Town'] })
  })

  it('reads nothing until asked', () => {
    const { result } = renderHook(() => useReportCardLetterhead('school-1', false))
    expect(result.current).toBeUndefined()
  })

  it('says so when the letterhead cannot be read, and the card still prints', () => {
    useSchoolBranding.mockReturnValueOnce({ data: undefined, isError: true } as never)
    const { result } = renderHook(() => useReportCardLetterhead('school-1', true))
    expect(result.current).toBeUndefined()
    expect(warning).toHaveBeenCalledWith('studentRecord.letterheadFailed', { id: 'report-card-letterhead' })
  })
})
