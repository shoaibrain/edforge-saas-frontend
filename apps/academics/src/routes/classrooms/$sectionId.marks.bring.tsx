import { useParams, useSearch } from '@tanstack/react-router'
import { BringScores } from '../../components/exams/bring-scores/BringScores'

export function BringScoresPage() {
  const { sectionId } = useParams({ strict: false }) as { sectionId: string }
  const { exam } = useSearch({ strict: false }) as { exam?: string }
  return <BringScores sectionId={sectionId} exam={exam} />
}
