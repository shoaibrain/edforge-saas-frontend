/** Draws the school's name into each place a page offers under its own title (`PageSchoolLine`). */
import { createPortal } from 'react-dom'
import { useSchoolLinePlaces } from '@edforge/ui'
import { v2FrameOn } from '../../config/nav-v2'
import { SchoolLine } from './SchoolLine'

export function PageSchoolLines() {
  const places = useSchoolLinePlaces()
  return v2FrameOn() ? places.map((place, i) => createPortal(<SchoolLine plain={place.dataset.pageSchoolLine === 'plain'} />, place, String(i))) : null
}
