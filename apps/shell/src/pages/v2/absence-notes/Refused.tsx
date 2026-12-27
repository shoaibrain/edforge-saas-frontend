/** No access, with the way back drawn as the design's button. */
import { useNavigate } from '@tanstack/react-router'
import { ChevronLeft, Lock } from 'lucide-react'
import { Button, EmptyState } from '@edforge/ui'

export function Refused({ title, who }: { title: string; who: string }) {
  const navigate = useNavigate()
  return (
    <EmptyState
      icon={<Lock />}
      title={title}
      description={who}
      action={
        <Button variant="plain" className="touch:text-base touch:leading-5.5 [&_svg]:h-5 [&_svg]:w-5" onClick={() => void navigate({ to: '/home' as string })}>
          <ChevronLeft aria-hidden="true" />
          Back to Today
        </Button>
      }
    />
  )
}
