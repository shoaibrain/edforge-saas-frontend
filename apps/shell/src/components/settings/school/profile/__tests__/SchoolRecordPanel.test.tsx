import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type { SchoolRecord } from '@/services/tenant.service'

const svc = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }))

vi.mock('@/services/tenant.service', () => ({ tenantService: { getSchool: svc.read, updateSchool: svc.write } }))
vi.mock('@/lib/settings/archetype', () => ({ useIsPabson: () => false }))

import { SchoolRecordPanel } from '../SchoolRecordPanel'

const opened = { id: 'school-hill', name: 'Hill School', version: 1 } as unknown as SchoolRecord

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('school profile panel', () => {
  it('asks before writing over a name someone else saved, and writes nothing', async () => {
    svc.read.mockResolvedValue({ ...opened, name: 'Valley School', version: 2 })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SchoolRecordPanel part="details" schoolId="school-hill" school={opened} day={{ schoolDays: [], startTime: '09:00', endTime: '15:00', periodDuration: 45 }} onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    fireEvent.change(screen.getByDisplayValue('Hill School'), { target: { value: 'Hill Academy' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('button', { name: 'Save mine' })).toBeInTheDocument()
    expect(svc.write).not.toHaveBeenCalled()
  })
})
