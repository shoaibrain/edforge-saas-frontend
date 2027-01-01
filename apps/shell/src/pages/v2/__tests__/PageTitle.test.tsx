import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SettingsUnreadable } from '../../../lib/settings-unreadable'
import { PageTitle } from '../PageTitle'

vi.mock('../../../hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ schools: [], isLoading: false }) }))
vi.mock('../../../components/layout/InstallRow', () => ({ InstallRow: () => null }))
vi.mock('../../../components/layout/SchoolLine', () => ({ SchoolLine: () => null }))

const draw = (unread: boolean, today = true) =>
  render(
    <SettingsUnreadable.Provider value={unread}>
      <PageTitle title="Today" today={today} />
    </SettingsUnreadable.Provider>,
  )

describe('PageTitle', () => {
  it('says on Today when the school’s settings could not be read', () => {
    draw(true)
    expect(screen.getByRole('status')).toHaveTextContent(/settingsUnread|settings didn't load/)
  })

  it('says it on a dated page that is not asking to be added to the Home Screen', () => {
    render(
      <SettingsUnreadable.Provider value>
        <PageTitle title="Today" dated />
      </SettingsUnreadable.Provider>,
    )
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('says nothing when they were read, or on other pages', () => {
    draw(false)
    draw(true, false)
    expect(screen.queryByText(/settingsUnread|settings didn't load/)).toBeNull()
  })
})
