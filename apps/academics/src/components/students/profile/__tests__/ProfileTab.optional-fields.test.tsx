/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
vi.mock('@edforge/i18n', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))

vi.mock('../StaffMustKnow', () => ({ StaffMustKnow: () => null }))

import { ProfileTab } from '../ProfileTab'

const base: any = { studentId: 's-1', firstName: 'Maya', lastName: 'Ellison', status: 'active', contactInfo: {} }
const valueOf = (label: string) => screen.getByText(label).parentElement!.querySelector('dd')!.textContent

describe('ProfileTab with optional fields', () => {
  afterEach(cleanup)

  it('says a listed field is not shown, never No or a dash', () => {
    render(<ProfileTab student={{ ...base, withheldFields: ['medicalInfo', 'specialPrograms', 'accommodations'] }} />)
    for (const label of ['programs.iep', 'programs.plan504', 'programs.specialPrograms', 'programs.accommodations']) {
      expect(valueOf(label)).toBe('studentProfile.notShown')
    }
  })

  it('keeps Yes and No when every field arrives', () => {
    render(<ProfileTab student={{ ...base, withheldFields: [], medicalInfo: { hasIEP: true }, accommodations: ['Front seat'] }} />)
    expect(valueOf('programs.iep')).toBe('yesNo.yes')
    expect(valueOf('programs.plan504')).toBe('yesNo.no')
    expect(valueOf('programs.accommodations')).toBe('Front seat')
  })
})
