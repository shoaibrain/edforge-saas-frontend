import { useIsPhone } from '../../../hooks/useBreakpoint'
import { useMediaQuery } from '../../../hooks/useMediaQuery'

export type PaperDevice = 'phone' | 'ipad' | 'desktop'

/** The kit's three devices: a phone by width, an iPad by its touch screen, a desktop otherwise. */
export function usePaperDevice(): PaperDevice {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return phone ? 'phone' : touch ? 'ipad' : 'desktop'
}
