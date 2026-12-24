import { beforeAll, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { RoleTable, sheetFor, type RoleSheets } from '../roles'
import { pupilSheet, type Pupil } from './harness'

type P = 'admin' | 'teacher' | 'parent'
const teacherSheet = { ...pupilSheet, id: 'test.pupils.teacher', columns: pupilSheet.columns.slice(0, 2) as typeof pupilSheet.columns }
const sheets: RoleSheets<Pupil, P> = { admin: pupilSheet, teacher: teacherSheet }

beforeAll(async () => {
  await initI18n()
})

describe('one table sheet per role', () => {
  it('takes the first persona that has a sheet, in the order given', () => {
    expect(sheetFor(sheets, ['teacher', 'admin'])).toBe(teacherSheet)
    expect(sheetFor(sheets, ['parent', 'admin'])).toBe(pupilSheet)
    expect(sheetFor(sheets, ['parent'])).toBeUndefined()
  })

  it('draws the list with the persona sheet', () => {
    render(<RoleTable sheets={sheets} personas={['teacher']}>{(s) => <p>{s.id}</p>}</RoleTable>)
    expect(screen.getByText('test.pupils.teacher')).toBeInTheDocument()
  })

  it('a persona with no sheet gets NoAccess, never an empty table', () => {
    render(
      <RoleTable sheets={sheets} personas={['parent']} noAccess={{ title: "You can't open the student list" }}>
        {(s) => <p>{s.id}</p>}
      </RoleTable>,
    )
    expect(screen.getByText("You can't open the student list")).toBeInTheDocument()
    expect(screen.queryByText(/test\.pupils/)).toBeNull()
  })
})
