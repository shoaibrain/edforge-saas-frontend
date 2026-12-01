/**
 * AreaTile (#717 F0b, CL-02): the area's colour lives on the icon tile only;
 * the icon is decorative and the content stays neutral.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Wallet } from 'lucide-react'
import { AreaTile } from '..'

describe('AreaTile', () => {
  it('fills the tile with the area token and shows the label and content', () => {
    const { container } = render(
      <AreaTile area="finance" icon={Wallet} label="Finance">
        <span>NPR 4,20,000 collected</span>
      </AreaTile>,
    )
    const tile = container.querySelector<HTMLElement>('[data-tile]')!
    expect(tile.className).toContain('bg-[rgb(var(--area-finance-tile))]')
    expect(tile.className).toContain(/* allow-hardcoded-color: asserts the icon colour */ 'text-white')
    expect(tile).toHaveAttribute('aria-hidden', 'true')
    expect(tile.querySelector('svg')).not.toBeNull()
    expect(screen.getByText('Finance')).toBeInTheDocument()
    expect(screen.getByText('NPR 4,20,000 collected')).toBeInTheDocument()
  })

  it.each(['academics', 'people'] as const)('uses the %s tile token', (area) => {
    const { container } = render(<AreaTile area={area} icon={Wallet}>x</AreaTile>)
    expect(container.querySelector('[data-tile]')!.className).toContain(`bg-[rgb(var(--area-${area}-tile))]`)
  })

  it('leaves out the label line when none is given', () => {
    const { container } = render(<AreaTile area="people" icon={Wallet}>Only content</AreaTile>)
    expect(container.querySelector('p')).toBeNull()
    expect(screen.getByText('Only content')).toBeInTheDocument()
  })
})
