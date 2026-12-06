/**
 * The S6 page kit on /dev/design-system (development builds only): each part
 * drawn with invented sample data, so it can be checked at 375 / 820 / 1280
 * in light and dark. The words the kit shows on its own come from
 * `common.pageKit.*`; the sample data is fixture text, as on the rest of this
 * page.
 */
import { useId, useState } from 'react'
import { FileText, Plus, Upload } from 'lucide-react'
import { BandAction, FactsLine, MoreMenu, PageHero, PulseBand, PulseSection, SectionCard, SectionHead, Stack, StackBar, Text, TodoCards, type FixFilterKey } from '@edforge/ui'

function Frame({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Text variant="label" className="mb-2 block">
        {label}
      </Text>
      <div className="rounded-2xl bg-[rgb(var(--background-secondary))] p-4 md:p-6">{children}</div>
    </div>
  )
}

function PageHeadDemo() {
  const [open, setOpen] = useState(false)
  const [fix, setFix] = useState<Partial<Record<FixFilterKey, string>>>({})
  const bandId = useId()
  return (
    <Frame label="PageHero variant=page · FactsLine variant=summary · PulseBand (S6-01) · TodoCards variant=fix (S6-02)">
      <PageHero
        variant="page"
        title="Students"
        description="272 active · Sunday 21 Mangsir"
        summary={
          <FactsLine
            variant="summary"
            label="Students summary"
            items={[{ label: '272 active students' }, { label: '5 absent so far' }, { label: '113 of 272 marked' }]}
            disclosure={{ expanded: open, onToggle: () => setOpen((v) => !v), controls: bandId }}
          />
        }
        secondary={
          <>
            <BandAction tone="tint" icon={<Upload className="h-4 w-4" />}>Import</BandAction>
            <BandAction tone="tint" icon={<FileText className="h-4 w-4" />}>Reports</BandAction>
          </>
        }
        secondaryMenu={<MoreMenu label="More" items={[{ label: 'Import', onSelect: () => undefined }, { label: 'Reports', onSelect: () => undefined }]} />}
        primary={{ label: 'Add student', icon: <Plus className="h-4 w-4" strokeWidth={2.4} />, onClick: () => undefined }}
      />
      <div id={bandId} className={open ? 'block' : 'hidden md:block'}>
        <PulseBand label="Students summary" head={<span>Year <b className="font-semibold text-[rgb(var(--text-primary))]">2083/84</b> · 10 grades · 10 classrooms</span>}>
          <PulseSection tone="violet" label="Enrolled" value="272" unit="active students" caption="Grades 1–5 142 · Grades 6–8 79 · Grades 9–10 51">
            <StackBar label="Enrolled by stage" parts={[{ value: 142, tone: 'teal' }, { value: 79, tone: 'gold' }, { value: 51, tone: 'rest' }]} />
          </PulseSection>
          <PulseSection tone="teal" label="Today" value="113" unit="of 272 marked · 4 of 10 classrooms taken" caption="108 present · 5 absent">
            <StackBar label="113 of 272 marked" parts={[{ value: 113, tone: 'done' }, { value: 159, tone: 'rest' }]} />
          </PulseSection>
          <TodoCards
            variant="fix"
            active={fix}
            onApply={(key, value) => setFix((f) => ({ ...f, [key]: value }))}
            items={[
              { id: 'below90', tone: 'red', count: 11, label: 'Below 90%', filter: { key: 'flag', value: 'below90' } },
              { id: 'noClassroom', tone: 'orange', count: 2, label: 'Not in a classroom', filter: { key: 'check', value: 'noClassroom' } },
              { id: 'noPhone', tone: 'gold', count: 5, label: 'No guardian phone', filter: { key: 'check', value: 'noPhone' } },
              { id: 'duplicates', tone: 'gold', count: 2, label: 'Possible duplicates', filter: { key: 'check', value: 'duplicates' } },
            ]}
          />
        </PulseBand>
      </div>
      <SectionHead title="Coming up" note="from the calendar" more={{ label: 'Calendar', href: '#calendar' }} />
    </Frame>
  )
}

export function PageKitShowcase() {
  return (
    <SectionCard title="Page kit (S6)">
      <Stack space="lg">
        <PageHeadDemo />
      </Stack>
    </SectionCard>
  )
}
