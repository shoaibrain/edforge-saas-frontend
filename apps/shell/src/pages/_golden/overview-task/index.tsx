/**
 * Golden page for the Overview kit's task card (shell kit todayCard, .ef-card.tc):
 * the plain heading with one button, and the figure heading, as Alder Ridge
 * School's leaders see them. Development builds only.
 */
import { OverviewTask } from '@edforge/ui'

export default function OverviewTaskGolden() {
  return (
    <div>
      <OverviewTask
        eyebrow="Next exam"
        title="Winter term exams start in 2 days"
        line="4 papers have no setter yet."
        action={<a href="#assign" className="ef-btn filled">Assign 4 papers</a>}
      />
      <OverviewTask figure eyebrow="This morning, so far" title="412 of 438 students are in" line="26 classes in session." />
    </div>
  )
}
