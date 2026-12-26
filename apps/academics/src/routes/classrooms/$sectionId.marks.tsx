import { useParams, useSearch } from '@tanstack/react-router'
import { BringScores } from '../../components/exams/bring-scores/BringScores'
import { EnterScores } from '../../components/exams/enter-scores/EnterScores'

export function EnterScoresPage() {
  const { sectionId } = useParams({ strict: false }) as { sectionId: string }
  const { exam, view } = useSearch({ strict: false }) as { exam?: string; view?: 'bring' }
  return view === 'bring' ? <BringScores sectionId={sectionId} exam={exam} /> : <EnterScores sectionId={sectionId} exam={exam} />
}
