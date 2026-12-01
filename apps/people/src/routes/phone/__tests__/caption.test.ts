import { describe, expect, it } from 'vitest'
import { oneLineCaption } from '../caption'

describe('the People caption (L-16)', () => {
  it('shortens the school name first and keeps the date whole', () => {
    expect(oneLineCaption('Scoggins Middle School', '16 Mangsir 2083')).toBe('Scoggins Middle Sch… · 16 Mangsir 2083')
    expect(oneLineCaption('Hillside School', '16 Mangsir 2083')).toBe('Hillside School · 16 Mangsir 2083')
  })

  it('drops the school when only the date fits, and shows the date alone without a school', () => {
    expect(oneLineCaption('Scoggins Middle School', 'Tuesday, 16 Mangsir 2083', 28)).toBe('Tuesday, 16 Mangsir 2083')
    expect(oneLineCaption(undefined, '16 Mangsir 2083')).toBe('16 Mangsir 2083')
  })
})
