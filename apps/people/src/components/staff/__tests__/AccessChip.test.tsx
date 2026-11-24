import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@edforge/i18n', async () => {
  const en = (await import('../../../../../../packages/i18n/src/locales/en/people.json')).default as Record<string, unknown>
  const resolve = (key: string): unknown =>
    key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), en)
  return {
    useTranslation: () => ({
      t: (key: string) => {
        const v = resolve(key)
        return typeof v === 'string' ? v : key
      },
    }),
  }
})

import { AccessChip } from '../AccessChip'
import { staffAccessOf } from '../../../lib/staff-access'

describe('staffAccessOf', () => {
  it('reads the server accessStatus', () => {
    expect(staffAccessOf({ accessStatus: 'active', employmentStatus: 'active' })).toBe('active')
    expect(staffAccessOf({ accessStatus: 'invited', employmentStatus: 'active' })).toBe('invited')
    expect(staffAccessOf({ accessStatus: 'none', employmentStatus: 'on_leave' })).toBe('none')
  })

  it.each(['terminated', 'resigned', 'retired'] as const)('shows %s staff as disabled even if the row still says active', (employmentStatus) => {
    expect(staffAccessOf({ accessStatus: 'active', employmentStatus })).toBe('disabled')
    expect(staffAccessOf({ accessStatus: undefined, employmentStatus })).toBe('disabled')
  })

  it('leaves suspended and on-leave staff to the server', () => {
    expect(staffAccessOf({ accessStatus: 'active', employmentStatus: 'on_leave' })).toBe('active')
    expect(staffAccessOf({ accessStatus: 'disabled', employmentStatus: 'suspended' })).toBe('disabled')
  })

  it('is unknown, never active, when the server sent no accessStatus', () => {
    expect(staffAccessOf({ accessStatus: undefined, employmentStatus: 'active' })).toBe('unknown')
  })
})

describe('AccessChip', () => {
  it.each([
    ['active', 'Active'],
    ['invited', 'Invited'],
    ['disabled', 'Disabled'],
    ['none', 'No Access'],
    ['unknown', 'Unknown'],
  ] as const)('labels %s as %s', (status, label) => {
    render(<AccessChip status={status} />)
    expect(screen.getByText(label)).toBeTruthy()
  })
})
