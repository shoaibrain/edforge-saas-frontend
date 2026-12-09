import { createContext, useContext, type ReactNode } from 'react'

/** CalendarShell's "Calendars" button, which `CalendarToolbar` draws first in its row of controls (Round 4 C-09). */
export const CalendarPanelTriggerContext = createContext<ReactNode>(null)
export const useCalendarPanelTrigger = () => useContext(CalendarPanelTriggerContext)
