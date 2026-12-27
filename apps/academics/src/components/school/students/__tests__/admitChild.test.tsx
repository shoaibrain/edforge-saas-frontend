/** Admit a student: every box on the child step is named by its label. */
import type { ReactNode } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { ChildStep } from '../admit/ChildStep'
import type { AdmitForm } from '../admit/useAdmitDraft'

vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a>{children}</a> }))

const form = {
  draft: { firstName: '', lastName: '', dateOfBirth: '', gender: '', reportingId: '', joinedAs: 'new', previousSchool: '', lastGradePassed: '' },
  set: () => {},
  preferredName: '',
  setPreferredName: () => {},
  fieldErrors: {},
  duplicates: [],
} as unknown as AdmitForm

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('the child step', () => {
  it('names the birthday box', () => {
    render(<ChildStep form={form} today="2026-12-25" ageDay="2026-12-25" grades={['1']} onReEnroll={() => {}} />)
    expect(screen.getByLabelText('Date of birth')).toBeTruthy()
  })
})
