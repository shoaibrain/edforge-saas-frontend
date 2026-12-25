import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { initI18n } from '@edforge/i18n'
import { reportNotSaved } from './not-saved'

vi.mock('sonner', () => ({ toast: { warning: vi.fn(), success: vi.fn(), error: vi.fn() } }))

initI18n()

describe('reportNotSaved', () => {
  beforeEach(() => vi.mocked(toast.warning).mockClear())

  it('says nothing when everything was saved', () => {
    expect(reportNotSaved({})).toBe(false)
    expect(reportNotSaved({ notSavedFields: [] })).toBe(false)
    expect(toast.warning).not.toHaveBeenCalled()
  })

  it('names each left-out detail once, and unknown ones as other details', () => {
    expect(reportNotSaved({ notSavedFields: ['primaryLanguage', 'languageDescriptor', 'somethingNew'] })).toBe(true)
    expect(toast.warning).toHaveBeenCalledWith("Some details weren't saved", {
      description: 'Primary language, Other details',
      duration: 15000,
    })
  })
})
