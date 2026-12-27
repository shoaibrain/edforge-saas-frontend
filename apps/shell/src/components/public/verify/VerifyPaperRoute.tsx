import { useParams } from '@tanstack/react-router'
import { VerifyPaperPage } from './VerifyPaperPage'

export default function VerifyPaperRoute() {
  const { token } = useParams({ strict: false }) as { token: string }
  return <VerifyPaperPage token={token} />
}
