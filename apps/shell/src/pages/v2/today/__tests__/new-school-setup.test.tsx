import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NewSchoolSetup } from '../NewSchoolSetup'
import type { NewSchool } from '../useNewSchool'

vi.mock('../../PageTitle', () => ({ PageTitle: ({ title, line }: { title: string; line: string }) => <h1>{`${title} ${line}`}</h1> }))

const partWay: Extract<NewSchool, { state: 'setup' }> = {
  state: 'setup',
  view: { view: 'part-way', next: 'staff', done: ['details', 'year'], later: ['students', 'timetable', 'fees'] },
  school: 'Alder Ridge',
  classes: [{ name: '8 B', grade: '8', teacher: '' }],
  done: [
    { step: 'details', title: 'School details', line: 'Ridgeton, CO. Monday to Friday' },
    { step: 'year', title: 'School year', line: 'August 24, 2026 to June 11, 2027. 3 terms' },
  ],
}

const show = (who: 'admin' | 'principal') => render(<NewSchoolSetup school={partWay} who={who} today="2026-08-13" now="14:15" />)

describe('NewSchoolSetup', () => {
  it('gives the admin the next step, with what is set up each opening its page', () => {
    show('admin')
    expect(screen.getByRole('heading', { name: 'Add the staff next' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Add staff' }).getAttribute('href')).toBe('/people/staff/new')
    expect(screen.getByText('Then students, the timetable and fees.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'School year' }).getAttribute('href')).toBe('/academics/setup/year')
    expect(screen.queryByRole('link', { name: 'School details' })).toBeNull()
  })

  it('tells the principal who adds the staff, without claiming nothing waits for them', () => {
    show('principal')
    expect(screen.getByRole('heading', { name: 'Alder Ridge has its school day' })).toBeTruthy()
    expect(screen.getByText(/^Staff come next/)).toBeTruthy()
    expect(screen.queryByText(/Nothing needs you/)).toBeNull()
  })
})
