/// <reference types="@testing-library/jest-dom" />
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { AttendanceToday, BOARD_LIMIT } from '../AttendanceToday'
import type { ClassRow } from '../../school/classes/classes-model'

const row = (i: number, waiting: boolean): ClassRow => {
  const grade = String((i % 10) + 1)
  return {
    id: `s${i}`,
    grade,
    letter: 'ABCDEFG'[Math.floor(i / 10)]!,
    pre: false,
    code: `${grade} ${i}`,
    name: `${grade} ${i}`,
    group: grade,
    teacherId: `t${i}`,
    teacherName: `Teacher ${i}`,
    students: 30,
    capacity: 40,
    room: null,
    today: waiting ? 'notTaken' : 'taken',
    present: 29,
    classroomIds: [`s${i}`],
  }
}

describe('Attendance today on a large school (the review big state)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('above the board limit, one line with Remind all and See them instead of the board', () => {
    const rows = Array.from({ length: 64 }, (_, i) => row(i, i >= 57))
    expect(rows.length).toBeGreaterThan(BOARD_LIMIT)
    const onRemind = vi.fn()
    const onSeeWaiting = vi.fn()
    render(<AttendanceToday rows={rows} open asOf="10:20 AM" canRemind reminded={new Set()} onRemind={onRemind} onSeeWaiting={onSeeWaiting} />)
    expect(screen.queryByRole('list', { name: 'Attendance today' })).not.toBeInTheDocument()
    expect(screen.getByText(/57 of 64 classes/).closest('p')).toHaveTextContent('57 of 64 classes marked. 7 are still waiting. As of 10:20 AM')
    expect(screen.getByTestId('figure-classesMarked')).toHaveAttribute('data-value', '57/64')
    expect(screen.getByTestId('figure-classroomsDue')).toHaveAttribute('data-value', '64')
    fireEvent.click(screen.getByRole('button', { name: 'Remind all 7' }))
    expect(onRemind).toHaveBeenCalledWith(rows.slice(57))
    fireEvent.click(screen.getByRole('button', { name: 'See them' }))
    expect(onSeeWaiting).toHaveBeenCalled()
  })

  it('with no classes to mark yet it says Not marked, never "0 of 0 classes marked"', () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ ...row(i, false), today: null }))
    render(<AttendanceToday rows={rows} open asOf={null} canRemind={false} reminded={new Set()} onRemind={vi.fn()} onSeeWaiting={vi.fn()} />)
    const figure = screen.getByTestId('figure-classesMarked')
    expect(figure).toHaveTextContent('Not marked')
    expect(figure.closest('p')).not.toHaveTextContent(/0 of 0|classes marked/)
    expect(figure).toHaveAttribute('data-value', '0/0')
  })

  it('says the school is closed instead of drawing a register', () => {
    render(<AttendanceToday rows={[row(0, false)]} open={false} closedName="Tamu Lhosar" asOf={null} canRemind={false} reminded={new Set()} onRemind={vi.fn()} onSeeWaiting={vi.fn()} />)
    expect(screen.getByText('No school today: Tamu Lhosar.')).toBeInTheDocument()
  })
})
