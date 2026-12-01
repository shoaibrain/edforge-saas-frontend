/**
 * /academics/exams: the phone list (E1, #717 plan §4 B4) or the desktop list.
 */
import { useIsPhone } from '@edforge/ui'
import { PhoneExams } from '../../components/exams/phone/PhoneExams'
import { ExamsPage } from './ExamsPage'

export function ExamsModule() {
  return useIsPhone() ? <PhoneExams /> : <ExamsPage />
}

export default ExamsModule
