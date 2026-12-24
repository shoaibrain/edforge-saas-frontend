import { useParams, useSearch } from '@tanstack/react-router'
import { BringScores } from '../../components/exams/bring-scores/BringScores'

export function BringScoresPage() {
  const { sectionId } = useParams({ strict: false }) as { sectionId: string }
  const { exam, source } = useSearch({ strict: false }) as { exam?: string; source?: 'sheet' | 'photo' }
  return <BringScores sectionId={sectionId} exam={exam} source={source ?? 'sheet'} />
}
