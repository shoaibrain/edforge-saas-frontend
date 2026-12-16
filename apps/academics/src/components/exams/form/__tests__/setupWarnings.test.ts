import { describe, expect, it } from 'vitest'
import { setupWarningText } from '../setupWarnings'

const translate = (key: string, options: { defaultValue: string }) =>
  key === 'saved.setupWarnings.EXAM_NAME_DUPLICATE' ? 'Same name.' : key === 'saved.setupWarnings.EXAM_DATES_OVERLAP' ? 'Dates overlap.' : options.defaultValue

describe('setupWarningText', () => {
  it('is null when the save returned no warnings', () => {
    expect(setupWarningText(undefined, translate)).toBeNull()
    expect(setupWarningText([], translate)).toBeNull()
  })

  it('joins every notice into one line, translated by code', () => {
    const text = setupWarningText(
      [
        { code: 'EXAM_NAME_DUPLICATE', message: 'server a' },
        { code: 'EXAM_DATES_OVERLAP', message: 'server b' },
      ],
      translate,
    )
    expect(text).toBe('Same name. Dates overlap.')
  })

  it('falls back to the server text for a code with no string', () => {
    expect(setupWarningText([{ code: 'EXAM_FINAL_NOT_LAST_TERM', message: 'Server words.' }], translate)).toBe('Server words.')
  })
})
