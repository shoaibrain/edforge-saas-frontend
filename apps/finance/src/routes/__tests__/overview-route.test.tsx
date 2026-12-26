import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FINANCE_UI_FLAGS, isFinanceFlagOn } from '@edforge/config/finance-flags'
import { OverviewRoute } from '../overview-route'

const flag = vi.hoisted(() => ({ on: false }))
vi.mock('@edforge/abac', () => ({ useFinanceFlag: (name: string) => name === 'finOverviewPage' && flag.on }))
vi.mock('../overview', () => ({ Overview: () => <p>today's overview</p> }))
vi.mock('../overview-home', () => ({ OverviewHome: () => <p>new overview</p> }))

beforeEach(() => {
  flag.on = false
})

describe('/finance', () => {
  it("shows today's overview while the page switch is off", () => {
    render(<OverviewRoute />)
    expect(screen.getByText("today's overview")).toBeInTheDocument()
    expect(screen.queryByText('new overview')).toBeNull()
  })

  it('shows the new overview when it is on', () => {
    flag.on = true
    render(<OverviewRoute />)
    expect(screen.getByText('new overview')).toBeInTheDocument()
  })

  it('is off for every school outside the mocked capture build', () => {
    expect(isFinanceFlagOn('finOverviewPage', 'a-school', [], FINANCE_UI_FLAGS, false)).toBe(false)
  })
})
