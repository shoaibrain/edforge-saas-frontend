/**
 * Phone toolbar (R1). Below 640px DataTableToolbar renders two rows:
 *   1. search (full width) + a "Filters" button with an active-count badge
 *   2. the status presets as a scrolling chip rail + icon-only View / Export
 * Every filter control (primary, faceted, overflow) lives in a bottom sheet
 * opened from "Filters"; "Clear all" fans out to every clear callback.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../DataTable'
import { DataTableToolbar } from '../DataTableToolbar'
import { installMatchMedia } from './matchMedia'

interface Row {
  id: string
  name: string
  status: string
}

const COLUMNS: ColumnDef<Row, unknown>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'status', header: 'Status', meta: { enableHiding: true } },
]
const DATA: Row[] = [
  { id: 'a', name: 'Aarav', status: 'active' },
  { id: 'b', name: 'Bhavna', status: 'pending' },
]
const PRESETS = [
  { value: 'all', label: 'All', count: 2 },
  { value: 'active', label: 'Active', count: 1 },
  { value: 'pending', label: 'Pending', count: 1 },
]

describe('DataTableToolbar — phone (<640px)', () => {
  beforeEach(() => installMatchMedia(375))

  it('puts every filter in a Filters sheet with a combined badge and Clear all', () => {
    const onPrimaryClear = vi.fn()
    const onOverflowClear = vi.fn()
    render(
      <DataTableToolbar
        searchPlaceholder="Search"
        searchValue=""
        onSearchChange={() => {}}
        primaryFilter={<button type="button">Grade control</button>}
        primaryActiveCount={1}
        onPrimaryClear={onPrimaryClear}
        overflowFilters={<button type="button">Status control</button>}
        overflowActiveCount={2}
        onOverflowClear={onOverflowClear}
      />,
    )
    // No inline filters and no desktop "More filters" popover.
    expect(screen.queryByText('Grade control')).toBeNull()
    expect(screen.queryByText('More filters')).toBeNull()
    expect(screen.getByPlaceholderText('Search')).toBeTruthy()

    const trigger = screen.getByRole('button', { name: /Filters/ })
    expect(within(trigger).getByText('3')).toBeTruthy()

    fireEvent.click(trigger)
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(sheet).getByText('Grade control')).toBeTruthy()
    expect(within(sheet).getByText('Status control')).toBeTruthy()

    fireEvent.click(within(sheet).getByRole('button', { name: 'Clear all' }))
    expect(onPrimaryClear).toHaveBeenCalledTimes(1)
    expect(onOverflowClear).toHaveBeenCalledTimes(1)
  })

  it('"Show results" closes the sheet; no badge or Clear all when nothing is active', async () => {
    render(
      <DataTableToolbar
        searchPlaceholder="Search"
        searchValue=""
        onSearchChange={() => {}}
        primaryFilter={<button type="button">Grade control</button>}
      />,
    )
    const trigger = screen.getByRole('button', { name: 'Filters' })
    expect(trigger.querySelector('[data-filters-count]')).toBeNull()
    fireEvent.click(trigger)
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(sheet).queryByRole('button', { name: 'Clear all' })).toBeNull()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show results' }))
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull())
  })

  it('omits the Filters button when there is nothing to filter', () => {
    render(<DataTableToolbar searchPlaceholder="Search" searchValue="" onSearchChange={() => {}} />)
    expect(screen.queryByRole('button', { name: /Filters/ })).toBeNull()
  })

  it('renders presets as a chip rail that drives onPresetChange', () => {
    const onPresetChange = vi.fn()
    render(
      <DataTableToolbar
        presets={PRESETS}
        activePreset="active"
        onPresetChange={onPresetChange}
        presetsLabel="Status"
      />,
    )
    const rail = screen.getByRole('tablist', { name: 'Status' })
    expect(rail.getAttribute('data-variant')).toBe('chips')
    const tabs = within(rail).getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(tabs[1].getAttribute('aria-selected')).toBe('true')

    fireEvent.click(within(rail).getByRole('tab', { name: /Pending/ }))
    expect(onPresetChange).toHaveBeenCalledWith('pending')
    fireEvent.click(within(rail).getByRole('tab', { name: /All/ }))
    expect(onPresetChange).toHaveBeenLastCalledWith('all')

    // Roving arrow keys move focus along the rail.
    tabs[1].focus()
    fireEvent.keyDown(tabs[1], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tabs[2])
  })

  it('counts and clears client-side faceted filters from the sheet', () => {
    render(
      <DataTable
        columns={COLUMNS}
        data={DATA}
        searchPlaceholder="Search"
        facetedFilters={[
          {
            columnId: 'status',
            title: 'Status',
            options: [
              { label: 'Active', value: 'active' },
              { label: 'Pending', value: 'pending' },
            ],
          },
        ]}
      />,
    )
    const trigger = screen.getByRole('button', { name: /^Filters/ })
    fireEvent.click(trigger)
    // The faceted filter lives in the sheet; pick an option there.
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Status filter' }))
    fireEvent.click(screen.getByRole('option', { name: /Active/ }))
    expect(within(trigger).getByText('1')).toBeTruthy()

    fireEvent.click(within(screen.getByRole('dialog', { name: 'Filters' })).getByRole('button', { name: 'Clear all' }))
    expect(trigger.querySelector('[data-filters-count]')).toBeNull()
  })

  it('keeps the toolbar (and an open Filters sheet) mounted while the table reloads', () => {
    const props = {
      columns: COLUMNS,
      data: DATA,
      searchPlaceholder: 'Search',
      primaryFilter: <button type="button">Grade control</button>,
    }
    const { rerender } = render(<DataTable {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeTruthy()

    // A filter change refetches: the body shows a skeleton, the toolbar stays.
    rerender(<DataTable {...props} isLoading />)
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy()
    expect(screen.getByPlaceholderText('Search')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeTruthy()

    rerender(<DataTable {...props} />)
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeTruthy()
  })

  it('View and Export are icon-only, and View drops density in card mode', () => {
    render(
      <DataTable
        columns={COLUMNS}
        data={DATA}
        searchPlaceholder="Search"
        enableColumnVisibility
        enableDensityToggle
        density="comfortable"
        exportOptions={{ filename: 'rows' }}
      />,
    )
    const view = screen.getByRole('button', { name: 'View' })
    const exportBtn = screen.getByRole('button', { name: 'Export' })
    expect(view.textContent).toBe('')
    expect(exportBtn.textContent).toBe('')
    fireEvent.click(view)
    expect(screen.queryByLabelText('Row density')).toBeNull()
  })
})

describe('DataTableToolbar — desktop', () => {
  it('keeps the inline toolbar at ≥640px', () => {
    installMatchMedia(1280)
    render(
      <DataTableToolbar
        searchPlaceholder="Search"
        searchValue=""
        onSearchChange={() => {}}
        overflowFilters={<button type="button">Status control</button>}
        presets={PRESETS}
        activePreset="all"
        onPresetChange={() => {}}
      />,
    )
    expect(document.querySelector('[data-toolbar-layout="phone"]')).toBeNull()
    expect(screen.getByText('More filters')).toBeTruthy()
    expect(screen.queryByRole('tablist')).toBeNull()
  })
})
