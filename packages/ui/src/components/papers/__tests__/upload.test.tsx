import { beforeAll, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import i18n from 'i18next'
import { initI18n } from '@edforge/i18n'
import { DropSpot, Shelf, Tile, megabytes, refused, sending, useDrop, type DropOptions } from '..'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
const t = (k: string, v?: Record<string, unknown>) => i18n.t(k, { ns: 'common', ...v })

describe('sending', () => {
  it('says each step in the kit’s words, with the face and the acts that go with it', () => {
    const s = sending('sending', { pct: 65 }, t as never)
    expect([s.status.text, s.lead, s.text, s.acts]).toEqual(['Sending, 65%', 'A new paper is on its way.', 'You can go to another page. Keep EdForge open until it has gone.', [['stop', 'Stop sending']]])
    expect(s.face).toEqual({ is: 'reading', progress: 65, pages: undefined })
    const w = sending('waiting', {}, t as never)
    expect([w.face.is, w.status, w.acts]).toEqual(['waiting', { text: 'Waiting for the internet', tone: 'warning' }, [['stop', 'Don’t send it']]])
    const c = sending('checking', {}, t as never)
    expect([c.face, c.run, c.text, c.acts]).toEqual([{ is: 'reading', progress: 40, pages: undefined }, true, 'Usually about 20 seconds. You can leave this page.', []])
    expect(sending('slow', { who: 'Bus 2' }, t as never).text).toBe('It joins Bus 2 by itself when it’s done. Nothing is needed from you, and you can close EdForge.')
    const f = sending('failed', { at: 'phone' }, t as never)
    expect([f.title, f.status, f.text, f.acts]).toEqual(['Not sent.', { text: 'Not sent', tone: 'danger' }, 'The file didn’t go through. It’s still on this phone, so nothing is lost.', [['again', 'Try again'], ['stop', 'Don’t send it']]])
  })
})

describe('refused', () => {
  it('takes PDF, JPG and PNG up to 10 MB, and says why before anything is sent', () => {
    expect(refused({ name: 'Bus 2 insurance.PDF', size: 2_000_000 }, t as never)).toBe('')
    expect(refused({ name: 'scan.jpeg', size: 10 * 1048576 }, t as never)).toBe('')
    expect(refused({ name: 'notes.docx', size: 1000 }, t as never)).toBe('Not added. EdForge takes PDF, JPG and PNG files.')
    expect(refused({ name: 'photo.png', size: 12.4 * 1048576 }, t as never)).toBe('Not added. It’s 12.4 MB, and the most is 10 MB.')
    expect(megabytes(10)).toBe(0.1)
  })
})

function drag(type: string, target: Element, files: File[] = []) {
  const e = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(e, 'dataTransfer', { value: { types: ['Files'], items: { length: files.length || 1 }, files, dropEffect: 'none' } })
  act(() => {
    target.dispatchEvent(e)
  })
  return e
}

function Page(p: Omit<DropOptions, 'root'>) {
  const root = useRef<HTMLDivElement>(null)
  const d = useDrop({ root, ...p })
  return (
    <div ref={root} className={d.dropping ? 'ed-dropping' : undefined} data-testid="page">
      <Shelf>
        {d.dropping && !p.only ? <DropSpot count={d.count} aimed={d.aimed === 'spot'} h={140} /> : null}
        <Tile kind="insurance" face={{ is: 'blank' }} size={{ h: 140 }} name="Insurance" doc="ins" aim={d.aimed === 'ins'} />
        <Tile kind="other" face={{ is: 'ready', pages: [{ small: '/p.webp' }] }} size={{ h: 140 }} name="Registration" doc="reg" aim={d.aimed === 'reg'} />
      </Shelf>
    </div>
  )
}

describe('useDrop', () => {
  it('a new outline stands first on the shelf while files are held over the page, and takes them', () => {
    const onPut = vi.fn()
    render(<Page onPut={onPut} />)
    const page = screen.getByTestId('page')
    const file = new File(['x'], 'scan.pdf', { type: 'application/pdf' })
    drag('dragenter', page, [file, file])
    expect(page).toHaveClass('ed-dropping')
    const spot = page.querySelector('.ed-spot')
    expect(spot).toHaveTextContent('Drop to add 2 files')
    expect(spot).toHaveClass('ed-aim')
    expect(page.querySelector('.ed-shelf')?.firstElementChild).toBe(spot)
    expect(drag('dragover', page).defaultPrevented).toBe(true)
    drag('drop', page, [file])
    expect(onPut).toHaveBeenCalledWith([file], undefined)
    expect(page.querySelector('.ed-spot')).toBeNull()
  })

  it('the place under the pointer takes the file; the spot stands aside', () => {
    const onPut = vi.fn()
    render(<Page onPut={onPut} />)
    const page = screen.getByTestId('page')
    const ins = screen.getByRole('button', { name: /Insurance/ })
    drag('dragenter', ins)
    expect(ins).toHaveClass('ed-aim')
    expect(page.querySelector('.ed-spot')).not.toHaveClass('ed-aim')
    drag('drop', ins, [new File(['x'], 'a.png')])
    expect(onPut.mock.calls[0][1]).toBe('ins')
  })

  it('with only named places, a drop anywhere else does nothing; off lets a drag pass', () => {
    const onPut = vi.fn()
    const { unmount } = render(<Page only places="[data-doc]" onPut={onPut} />)
    let page = screen.getByTestId('page')
    drag('dragenter', page)
    expect(page.querySelector('.ed-spot')).toBeNull()
    drag('drop', page, [new File(['x'], 'a.png')])
    expect(onPut).not.toHaveBeenCalled()
    drag('dragenter', screen.getByRole('button', { name: /Registration/ }))
    drag('drop', screen.getByRole('button', { name: /Registration/ }), [new File(['x'], 'a.png')])
    expect(onPut.mock.calls[0][1]).toBe('reg')
    unmount()
    render(<Page off={() => true} onPut={onPut} />)
    page = screen.getByTestId('page')
    drag('dragenter', page)
    expect(page).not.toHaveClass('ed-dropping')
  })

  it('leaving the page puts it all back', () => {
    render(<Page onPut={() => {}} />)
    const page = screen.getByTestId('page')
    drag('dragenter', page)
    drag('dragenter', page.querySelector('.ed-shelf')!)
    drag('dragleave', page)
    expect(page).toHaveClass('ed-dropping')
    drag('dragleave', page)
    expect(page).not.toHaveClass('ed-dropping')
  })
})
