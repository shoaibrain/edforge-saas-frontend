import { useBreakpoint } from '../../../hooks/useBreakpoint'
import { useMediaQuery } from '../../../hooks/useMediaQuery'

/** iPad and desktop lay the two panes side by side; the phone pushes. */
export function useConversationDevice(): 'phone' | 'ipad' | 'desktop' {
  const bp = useBreakpoint()
  const touch = useMediaQuery('(pointer: coarse)')
  if (bp === 'phone') return 'phone'
  return touch || bp === 'tablet' ? 'ipad' : 'desktop'
}
