/** No access, with the way back drawn as the design's button. */
import { useNavigate } from '@tanstack/react-router'
import { ChevronLeft, Lock } from 'lucide-react'
import { Button, EmptyState } from '@edforge/ui'

/** The notes page's refusal, as its drawing words it. */
export const NOTES_REFUSED = { title: "You can't open this page", who: 'The school office sends absence notes each morning, and leaders and teachers can read them.' }

export function Refused({ title, who }: { title: string; who: string }) {
  const navigate = useNavigate()
  return (
    <EmptyState
      // A refusal draws no offline notice, so the shell adds none over it.
      data-page-offline=""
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
