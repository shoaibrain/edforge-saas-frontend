/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const ID = '11111111-2222-3333-4444-555555555555'
const at = vi.hoisted(() => ({ studentId: '', flag: true, parent: true, staff: false }))

vi.mock('@tanstack/react-router', () => ({ useParams: () => ({ studentId: at.studentId }) }))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => at.flag, usePermission: () => at.staff }))
vi.mock('../../../hooks/useParentChildren', () => ({ useIsParent: () => at.parent }))
vi.mock('../ParentChildPage', () => ({ default: () => <p>child page</p> }))

import { StudentRecordAddress } from '../StudentRecordAddress'

const show = () => render(<StudentRecordAddress><p>record as before</p></StudentRecordAddress>)

beforeEach(() => Object.assign(at, { studentId: ID, flag: true, parent: true, staff: false }))

describe('one student’s address', () => {
  it('opens the child page for a parent where it is on', async () => {
    show()
    expect(await screen.findByText('child page')).toBeInTheDocument()
    expect(screen.queryByText('record as before')).not.toBeInTheDocument()
  })

  it.each([
    ['a student', { parent: false }],
    ['a parent while the page is off', { flag: false }],
    ['staff who are also a parent', { staff: true }],
    ['a parent at an address that is not a student', { studentId: 'new' }],
  ])('leaves %s with the page the address always opened', (_, who) => {
    Object.assign(at, who)
    show()
    expect(screen.getByText('record as before')).toBeInTheDocument()
    expect(screen.queryByText('child page')).not.toBeInTheDocument()
  })
})
