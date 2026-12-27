/**
 * HQ QA P1-8 (#978): the calendar toolbar's controls take taps over 44 px on
 * touch (below 1024 px, or a coarse pointer) and are drawn no bigger. jsdom
 * applies no media queries, so this checks the classes.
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
  it('keeps Calendars, Today, previous and next their drawn size and grows only the tap area', () => {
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

    for (const name of ['Calendars', 'Today', 'Previous', 'Next']) {
      expect(classes(name)).toContain('h-10')
      expect(classes(name).filter((c) => /^touch:(min-)?[hw]-/.test(c))).toEqual([])
      expect(classes(name)).toEqual(expect.arrayContaining(['relative', 'touch:after:absolute']))
    }
    for (const name of ['Calendars', 'Today']) {
      expect(classes(name)).toEqual(expect.arrayContaining(['touch:after:min-h-11', 'touch:after:min-w-11']))
    }
    // 40px buttons: 2px above and below, 4px to the outer side, none towards each other
    expect(classes('Previous')).toEqual(
      expect.arrayContaining(['w-10', 'touch:after:-inset-y-0.5', 'touch:after:-start-1', 'touch:after:end-0']),
    )
    expect(classes('Next')).toEqual(
      expect.arrayContaining(['w-10', 'touch:after:-inset-y-0.5', 'touch:after:start-0', 'touch:after:-end-1']),
    )
  })
})
