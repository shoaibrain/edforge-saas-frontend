/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { ImportStudentsPage } from '../ImportStudentsPage'

let archetype = 'GENERIC'
const importCsv = vi.fn()
const preview = vi.fn()
const start = vi.fn()
const download = vi.fn()
const pending = vi.fn()
const parseRegister = vi.fn()
let job: unknown = undefined

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: s, ...rest }: { children: ReactNode; to: string; search?: Record<string, string> }) => (
    <a href={`${to}${s && Object.keys(s).length ? `?${new URLSearchParams(s)}` : ''}`} {...rest}>{children}</a>
  ),
}))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype }) }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: true }) }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => pending(...a) }))
vi.mock('../../../../lib/school/classrooms', () => ({ downloadCsv: (...a: unknown[]) => download(...a) }))
vi.mock('../../../../hooks/useSchool', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y83', name: '2083' } }),
  useSchoolProfile: () => ({ data: { emisSchoolCode: '123456789' } }),
}))
vi.mock('../../../../hooks/useGradeOptions', () => ({ useSchoolEnabledGradeOptions: () => ({ options: ['1', '2', '3', '4', '5', '6'].map((value) => ({ value })) }) }))
vi.mock('../../../../hooks/useStudents', () => ({
  studentKeys: { lists: () => ['students', 'list'] },
  usePreviewIemisImport: () => ({ mutateAsync: preview }),
  useStartIemisImport: () => ({ mutateAsync: start }),
  useIemisImportJob: () => ({ data: job }),
}))
vi.mock('../../../../services/academics.service', () => ({
  importStudentsCsv: (...a: unknown[]) => importCsv(...a),
  parseApiError: (e: Error) => ({ message: e.message }),
}))
vi.mock('../../../students/iemis/iemis-parser', () => ({ parseIemisXlsx: (...a: unknown[]) => parseRegister(...a) }))
vi.mock('../useStudentsData', () => ({
  useStudentsData: () => ({
    today: '2026-11-18',
    students: [{ studentId: 'p', firstName: 'Priya', lastName: 'Adhikari', currentGradeLevel: '6', status: 'active', studentNumber: 'S-267', dateOfBirth: '2015-08-28' }],
  }),
}))

function csv(name: string, body: string) {
  const f = new File([body], name, { type: 'text/csv' })
  Object.defineProperty(f, 'arrayBuffer', { value: async () => new TextEncoder().encode(body).buffer })
  return f
}

beforeEach(() => {
  archetype = 'GENERIC'
  job = undefined
  for (const m of [importCsv, preview, start, download, pending, parseRegister]) m.mockReset()
  importCsv.mockResolvedValue({ imported: 2, skipped: 0, errors: [], duplicates: [] })
})

describe('ImportStudentsPage', () => {
  it('offers the template and other files (no register outside its archetype), and downloads the template', async () => {
    const user = userEvent.setup()
    render(<ImportStudentsPage />)
    const sources = within(screen.getByRole('radiogroup', { name: 'Where the list comes from' })).getAllByRole('radio').map((r) => r.querySelector('b')?.textContent)
    expect(sources).toEqual(['EdForge template', 'Another system'])
    await user.click(screen.getByRole('radio', { name: /EdForge template/ }))
    await user.click(screen.getByRole('button', { name: 'Download template' }))
    expect(download.mock.calls[0][0].split('\n')[0]).toBe('First name,Last name,Birthday,Gender,Grade,Reporting ID,Guardian name,Guardian phone,Guardian email')
  })

  it('checks a template file in the browser, saves nothing before Import, then imports only new students', async () => {
    const user = userEvent.setup()
    render(<ImportStudentsPage />)
    await user.click(screen.getByRole('radio', { name: /EdForge template/ }))
    await user.upload(
      screen.getByTestId('import-file'),
      csv('students.csv', 'First name,Last name,Birthday,Gender,Grade,Reporting ID,Guardian name,Guardian phone,Guardian email\nSujal,Shrestha,2014-12-19,M,Grade 6,,Ram Shrestha,9841000000,\nAnjali,Tamang,2017-02-01,F,4,,,,\nPriya,Adhikari,2015-08-28,F,6,,,,\nKabita,Rai,2011-07-19,F,Class 9,,,,\n,,,,,,,,'),
    )
    const summary = await screen.findByRole('group', { name: 'Rows by what will happen' })
    expect(within(summary).getAllByRole('button').map((b) => b.querySelector('b')?.textContent)).toEqual(['2', '1', '1', '0'])
    expect(screen.getByText('Already here as S-267')).toBeInTheDocument()
    expect(screen.getByText('“Class 9” is not one of your grades')).toBeInTheDocument()
    expect(importCsv).not.toHaveBeenCalled()

    await user.click(within(summary).getByRole('button', { name: /Needs a fix/ }))
    expect(screen.getByRole('table', { name: 'Rows: Needs a fix' }).querySelectorAll('tbody tr')).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Download the 1 row to fix' }))
    expect(download.mock.calls[0][0]).toContain('5,Kabita Rai,“Class 9” is not one of your grades')

    await user.click(screen.getByRole('button', { name: 'Import 2 students' }))
    expect(importCsv).toHaveBeenCalledWith({
      schoolId: 'school-1',
      students: [
        { firstName: 'Sujal', lastName: 'Shrestha', birthDate: '2014-12-19', gender: 'male', gradeLevel: '6', guardianName: 'Ram Shrestha', guardianPhone: '9841000000' },
        { firstName: 'Anjali', lastName: 'Tamang', birthDate: '2017-02-01', gender: 'female', gradeLevel: '4' },
      ],
    })
    expect(await screen.findByText('2 students added')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review sibling suggestions' })).toHaveAttribute('href', '/students?tab=families')
  })

  it('asks to match columns for another system and waits until the needed ones are matched', async () => {
    const user = userEvent.setup()
    render(<ImportStudentsPage />)
    await user.click(screen.getByRole('radio', { name: /Another system/ }))
    await user.upload(screen.getByTestId('import-file'), csv('list.csv', 'Student,Born on,Sex,Class\nRam Bahadur Thapa,2015-01-01,M,3'))
    expect(await screen.findByRole('heading', { name: 'Match columns' })).toBeInTheDocument()
    expect(screen.getByText('Still needed: First name, Last name, Birthday')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check the rows' })).toBeDisabled()
  })

  it('uses the register dry run and import job for its archetype', async () => {
    archetype = 'PABSON'
    parseRegister.mockResolvedValue({ fileName: 'register.xlsx', rowCount: 2, rows: [{ FullName: 'Sujal Shrestha', 'Student Id': '1', DOB: '2071-09-04', CurrentClass: '6' }, { FullName: 'Ritesh Yadav', 'Student Id': '2', DOB: '2090-03-31', CurrentClass: '2' }], mappedColumns: ['FullName'], extraColumns: [], missingRequired: [], detectedColumns: [], missingColumns: [] })
    preview.mockResolvedValue({ succeeded: 1, failed: 1, skipped: 0, findings: [{ row: 2, field: 'DOB', level: 'error', message: 'DOB is in the future' }], duplicates: [] })
    start.mockResolvedValue({ jobId: 'job-1' })
    const user = userEvent.setup()
    const { rerender } = render(<ImportStudentsPage />)
    await user.click(screen.getByRole('radio', { name: /Government student register/ }))
    await user.upload(screen.getByTestId('import-file'), csv('register.xlsx', 'x'))
    expect(await screen.findByText('DOB is in the future')).toBeInTheDocument()
    expect(preview).toHaveBeenCalledWith({ students: expect.any(Array), schoolId: 'school-1' })
    await user.click(screen.getByLabelText('Admit new students into 2083 in their grade'))
    await user.click(screen.getByRole('button', { name: 'Import 1 student' }))
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ schoolId: 'school-1', enrollInAcademicYearId: 'y83' }))
    job = { status: 'succeeded', totalRows: 2, studentsCreated: 1, studentsEnrolled: 1, failed: 1, skipped: 0 }
    rerender(<ImportStudentsPage />)
    await waitFor(() => expect(screen.getByText('1 student added')).toBeInTheDocument())
    expect(screen.getByText('1 admitted into 2083')).toBeInTheDocument()
    expect(screen.getByText('1 row could not be added')).toBeInTheDocument()
  })
})
