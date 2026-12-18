import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { initI18n } from '@edforge/i18n'
import type * as FramerMotion from 'framer-motion'
import type { AttendanceRollEntry } from '../roll-call-model'

const motion = vi.hoisted(() => ({ reduced: false, animate: vi.fn() }))

vi.mock('framer-motion', async (importActual) => ({
  ...(await importActual<typeof FramerMotion>()),
  useReducedMotion: () => motion.reduced,
  useAnimate: () => [useRef(null), motion.animate],
}))

const { RollCall } = await import('../RollCall')

const ROLL: AttendanceRollEntry[] = [
  { personId: '00000000-0000-4000-8000-000000000001', name: 'Aarav Sharma', firstName: 'Aarav', attendanceEventCategoryDescriptor: 'In Attendance' },
  { personId: '00000000-0000-4000-8000-000000000002', name: 'Anu Sharma', firstName: 'Anu', attendanceEventCategoryDescriptor: 'In Attendance' },
]

function Harness() {
  const [roll, setRoll] = useState(ROLL)
  return (
    <RollCall
      kind="everyday"
      roll={roll}
      label="Grade 7 B"
      saveLabel="Save attendance"
      onSave={() => {}}
      onMark={(c) => setRoll((r) => r.map((e) => (e.personId === c.personId ? { ...e, attendanceEventCategoryDescriptor: c.attendanceEventCategoryDescriptor } : e)))}
    />
  )
}

beforeAll(() => {
  initI18n()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 300, width: 64, height: 64, right: 74, bottom: 364, x: 10, y: 300, toJSON: () => ({}) } as DOMRect)
})

afterEach(() => {
  motion.animate.mockClear()
})

describe('<RollCall> motion (RC-7)', () => {
  it('flies the face from its seat into the tray at duration-slow on the spring', () => {
    motion.reduced = false
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Anu Sharma, here' }))
    expect(motion.animate).toHaveBeenCalledOnce()
    const [, keyframes, options] = motion.animate.mock.calls[0]
    expect(keyframes.transform[1]).toBe('none')
    expect(options).toMatchObject({ duration: 0.32, ease: [0.34, 1.56, 0.64, 1] })
  })

  it('under Reduce Motion the tray simply shows the face', () => {
    motion.reduced = true
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Anu Sharma, here' }))
    expect(screen.getByRole('button', { name: 'Anu Sharma, mark here' })).toBeInTheDocument()
    expect(motion.animate).not.toHaveBeenCalled()
  })
})
