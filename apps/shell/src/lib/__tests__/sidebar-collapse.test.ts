import { describe, expect, it } from 'vitest'
import { autoCollapses, isSidebarShortcut, shortcutLabel, sidebarCollapsed } from '../sidebar-collapse'

describe('the desktop sidebar fold (Round 4 C-10)', () => {
  it('folds by default on the calendar and the wide tables below 1280 px only', () => {
    expect(sidebarCollapsed(null, '/calendar', false)).toBe(true)
    expect(sidebarCollapsed(null, '/academics/students', false)).toBe(true)
    expect(sidebarCollapsed(null, '/finance/invoices/', false)).toBe(true)
    expect(sidebarCollapsed(null, '/calendar', true)).toBe(false)
    expect(sidebarCollapsed(null, '/home', false)).toBe(false)
  })

  it('a record under a wide table keeps the sidebar', () => {
    expect(autoCollapses('/academics/students/stu-1')).toBe(false)
  })

  it("the person's choice wins on every page and width", () => {
    expect(sidebarCollapsed(false, '/calendar', false)).toBe(false)
    expect(sidebarCollapsed(true, '/home', true)).toBe(true)
  })

  it('the shortcut is the backslash with Cmd or Ctrl, nothing else', () => {
    const k = (over: Partial<KeyboardEvent>) => ({ key: '\\', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...over })
    expect(isSidebarShortcut(k({ metaKey: true }))).toBe(true)
    expect(isSidebarShortcut(k({ ctrlKey: true }))).toBe(true)
    expect(isSidebarShortcut(k({}))).toBe(false)
    expect(isSidebarShortcut(k({ ctrlKey: true, shiftKey: true }))).toBe(false)
    expect(isSidebarShortcut(k({ key: 'b', ctrlKey: true }))).toBe(false)
    expect(shortcutLabel('MacIntel')).toBe('⌘\\')
    expect(shortcutLabel('Win32')).toBe('Ctrl+\\')
  })
})
