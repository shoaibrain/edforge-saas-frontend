/**
 * HQ QA P1-8 (#978): the calendar toolbar's controls are 44 px on touch (below
 * 1024 px, or a coarse pointer). jsdom applies no media queries, so this checks
 * the classes.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop } from '../../../../../../test-utils/phone'
import { CalendarShell, CalendarToolbar } from '..'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => resetViewport())

const classes = (name: string) => screen.getByRole('button', { name }).className.split(/\s+/)

describe('calendar toolbar touch targets', () => {
  it('sizes Calendars, Today, previous and next for touch, keeping the desktop size', () => {
    setDesktop({ width: 820, height: 1180 })
    render(
      <CalendarShell
        sidebar={<p>Sidebar</p>}
        toolbar={<CalendarToolbar month={{ year: 2083, month: 8 }} view="month" onViewChange={() => {}} onToday={() => {}} onPrevious={() => {}} onNext={() => {}} />}
        phoneView="schedule"
        onPhoneViewChange={() => {}}
      >
        <p>View</p>
      </CalendarShell>,
    )

    expect(classes('Calendars')).toEqual(expect.arrayContaining(['h-10', 'touch:h-11']))
    expect(classes('Today')).toEqual(expect.arrayContaining(['h-10', 'touch:h-11']))
    for (const name of ['Previous', 'Next']) {
      expect(classes(name)).toEqual(expect.arrayContaining(['h-10', 'w-10', 'touch:h-11', 'touch:w-11']))
    }
  })
})
