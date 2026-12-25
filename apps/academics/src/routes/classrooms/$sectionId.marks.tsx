import { useParams, useSearch } from '@tanstack/react-router'
import { EnterScores } from '../../components/exams/enter-scores/EnterScores'

export function EnterScoresPage() {
  const { sectionId } = useParams({ strict: false }) as { sectionId: string }
  const { exam } = useSearch({ strict: false }) as { exam?: string }
  return <EnterScores sectionId={sectionId} exam={exam} />
}
