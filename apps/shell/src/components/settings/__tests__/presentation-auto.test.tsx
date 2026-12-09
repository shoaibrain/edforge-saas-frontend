/**
 * S13-10 (#951): the shell's dialogs are `presentation="auto"`: a bottom sheet
 * on a phone, the centred dialog from 768 px. The dirty-form guard's discard
 * confirmation follows the same rule.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { initI18n } from '@edforge/i18n'
import { ConfirmSheet } from '@edforge/ui'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(() => resetViewport())

const confirm = () => render(<ConfirmSheet open title="Discard changes?" confirmLabel="Discard" cancelLabel="Keep editing" onConfirm={vi.fn()} onCancel={vi.fn()} presentation="auto" />)

describe('presentation="auto"', () => {
  it('a confirmation is a sheet on a phone and the centred dialog on a desktop', () => {
    setPhone()
    const { unmount } = confirm()
    expect(document.querySelector('[data-sheet]')).not.toBeNull()
    unmount()
    setDesktop({ width: 1280, height: 800 })
    confirm()
    expect(document.querySelector('[data-sheet]')).toBeNull()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  it('every shell dialog of S13-10 and the dirty-form guard ask for auto', () => {
    const root = resolve(__dirname, '../../..')
    const files = [
      'components/settings/school/RoomsCard.tsx',
      'components/settings/school/DepartmentsCard.tsx',
      'components/settings/TwoStepSetupModal.tsx',
      'components/users-access/UserAccountDialogs.tsx',
      'components/users-access/SchoolRoleDialogs.tsx',
      'components/users-access/BulkAccessDialogs.tsx',
      'components/users-access/PersonHistory.tsx',
      'components/users-access/SchoolRoleDetailDialog.tsx',
      'components/users-access/InvitePersonDialog.tsx',
      'hooks/useFormDirtyGuard.tsx',
    ]
    for (const f of files) {
      const src = readFileSync(resolve(root, f), 'utf8')
      const opens = src.match(/<(Modal|Drawer|ConfirmSheet)\b[^>]*?>/gs) ?? []
      expect(opens.length, f).toBeGreaterThan(0)
      for (const tag of opens) expect(tag, f).toContain('presentation="auto"')
    }
  })
})
