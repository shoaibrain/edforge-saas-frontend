import { useNavigate, useRouter } from '@tanstack/react-router'

/** A row link that is a real `href` (open in a new tab works) and a client-side push on tap. */
export function usePush() {
  const router = useRouter()
  const navigate = useNavigate()
  return (to: { to: string; params?: Record<string, string>; search?: Record<string, unknown> }) => ({
    href: router.buildLocation(to as never).publicHref,
    onPress: () => void navigate(to as never),
  })
}
