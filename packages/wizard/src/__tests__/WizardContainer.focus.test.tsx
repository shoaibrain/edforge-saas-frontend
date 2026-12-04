/** A refused Continue puts focus on the first field in error; clearing an error while typing leaves focus alone. */
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { z } from 'zod'
import { ChevronRight } from 'lucide-react'
import { WizardContainer } from '../WizardContainer'
import type { WizardStep, WizardStepProps } from '../types'

function TwoFields({ data, updateData, errors, clearError }: WizardStepProps) {
  return (
    <>
      {(['name', 'code'] as const).map((key) => (
        <input
          key={key}
          aria-label={key}
          aria-invalid={errors[key] ? true : undefined}
          value={(data[key] as string) ?? ''}
          onChange={(e) => {
            updateData({ [key]: e.target.value })
            clearError(key)
          }}
        />
      ))}
    </>
  )
}

const steps: WizardStep[] = [
  { id: 'a', title: 'A', icon: ChevronRight, schema: z.object({ name: z.string().min(1, 'name'), code: z.string().min(1, 'code') }), component: TwoFields },
  { id: 'b', title: 'B', icon: ChevronRight, component: () => null },
]

describe('WizardContainer focus', () => {
  it('moves focus to the first invalid field, and not again while the person fixes the next one', async () => {
    render(<WizardContainer steps={steps} initialData={{}} onSubmit={async () => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('name')))

    const code = screen.getByLabelText('code')
    code.focus()
    fireEvent.change(code, { target: { value: 'X' } })
    expect(document.activeElement).toBe(code)
  })
})
