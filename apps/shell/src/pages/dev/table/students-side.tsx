/**
 * The review's quick look and record pane for Aarav Sharma (FS-14), drawn
 * with the kit's pieces so /dev/table can be held next to the review's
 * `quicklook` and `record` cases. Names and figures are the review's own.
 */
import { Bell, MessageSquare } from 'lucide-react'
import {
  Avatar,
  QuickLookCard,
  QuickLookFacts,
  Quiet,
  RecordActions,
  RecordHead,
  RecordLine,
  RecordPane,
  RecordSection,
  SideAction,
  cn,
} from '@edforge/ui'
import { pictureOf, type Persona, type StudentRow } from './students-fixture'
import { avatarUrl } from '@edforge/ui/avatar'

const seesFees = (p: Persona) => p === 'admin' || p === 'accountant'

export function StudentQuickLook({ row, persona, onClose, onOpenRecord }: { row: StudentRow; persona: Persona; onClose: () => void; onOpenRecord: () => void }) {
  const acct = persona === 'accountant'
  return (
    <QuickLookCard
      recordId={String(row.i)}
      face={<Avatar name={row.name} src={pictureOf(row.i)} decorative className="h-14 w-14 flex-none text-lg" />}
      title={row.name}
      sub={`Grade ${row.cls} · SR ${row.sr}`}
      onClose={onClose}
      record={{ label: 'Open profile', onOpen: onOpenRecord }}
      actions={
        acct ? (
          <SideAction icon={<Bell className="h-4 w-4" aria-hidden="true" />}>Remind about fees</SideAction>
        ) : (
          <SideAction icon={<MessageSquare className="h-4 w-4" aria-hidden="true" />}>Message {row.guardian.split(' ')[0]}</SideAction>
        )
      }
    >
      <QuickLookFacts
        facts={[
          { term: 'Today', value: 'In since 9:24 AM' },
          { term: 'This term', value: '96% present · 2 late' },
          ...(seesFees(persona)
            ? [
                {
                  term: 'Fees',
                  value: (
                    <>
                      <span className="text-state-warning-fg">
                        <b className="font-semibold tabular-nums">NPR 4,500</b> 12 days late
                      </span>
                      <br />
                      <Quiet>INV-2083-0412 · Mangsir fees</Quiet>
                    </>
                  ),
                },
              ]
            : []),
          {
            term: 'Guardian',
            value: (
              <>
                {row.guardian}, mother
                <br />
                <Quiet>Mobile •• {row.phone}</Quiet>
              </>
            ),
          },
          { term: 'Also here', value: 'Anu Sharma, Grade 3 A' },
          { term: 'Bus', value: 'Route 3, stop 7' },
        ]}
      />
    </QuickLookCard>
  )
}

/** Mangsir 2083: 29 days, Saturdays off; away on 9, late on 14 and 22. */
function MonthDays() {
  const days = Array.from({ length: 29 }, (_, k) => {
    const d = k + 1
    return d === 9 ? 'ab' : d === 14 || d === 22 ? 'lt' : d % 7 === 5 ? 'off' : 'in'
  })
  const tone = { in: 'bg-[color-mix(in_srgb,rgb(var(--text-tertiary))_18%,transparent)]', off: 'shadow-[inset_0_0_0_1px_rgb(var(--separator))]', ab: 'bg-state-danger-fg', lt: 'bg-state-warning-mark' } as const
  return (
    <>
      <div role="img" aria-label="Mangsir: present 24 of 25 school days. Away on 9 Mangsir, late on 14 and 22 Mangsir." className="flex gap-0.75">
        {days.map((k, i) => (
          <i key={i} className={cn('h-6 min-w-0 flex-1 rounded', tone[k as keyof typeof tone])} />
        ))}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-between text-2xs leading-3.5 tabular-nums text-text-tertiary">
        <span>1</span>
        <span>29 Mangsir</span>
      </div>
      <p className="m-0 mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-phone-footnote leading-4.5 text-text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-[3px] bg-state-danger-fg" />
          Away 9 Mangsir, fever
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-[3px] bg-state-warning-mark" />
          Late 14 and 22 Mangsir
        </span>
      </p>
    </>
  )
}

export function StudentRecord({ row, persona }: { row: StudentRow; persona: Persona }) {
  const acct = persona === 'accountant'
  const mother = row.guardian.split(' ')[0]
  return (
    <RecordPane label={`${row.name}’s record`}>
      <RecordHead face={<Avatar name={row.name} src={pictureOf(row.i)} decorative className="h-18 w-18 flex-none text-2xl" />} name={row.name} sub={`Grade ${row.cls} · SR ${row.sr}`} />
      <RecordActions record={{ label: 'Open full profile' }}>
        <SideAction tone="tonal" icon={<MessageSquare className="h-4 w-4" aria-hidden="true" />}>
          Message {mother}
        </SideAction>
      </RecordActions>
      {!acct && (
        <>
          <RecordSection title="Today">
            <RecordLine>
              <b>In since 9:24 AM</b> · Period 2, Science with Bikash Lama
            </RecordLine>
          </RecordSection>
          <RecordSection title="Mangsir" aside="24 of 25 days · 2 late">
            <MonthDays />
          </RecordSection>
        </>
      )}
      {seesFees(persona) && (
        <RecordSection title="Fees">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1 text-phone-subhead leading-5.5">
              <b className="text-phone-body font-bold tabular-nums text-state-warning-fg">NPR 4,500</b> <span className="text-state-warning-fg">12 days late</span>
              <small className="block text-phone-footnote leading-4.5 tabular-nums text-text-secondary">INV-2083-0412 · Mangsir fees</small>
            </div>
            <SideAction tone="tonal">{acct ? 'Take a payment' : `Remind ${mother}`}</SideAction>
          </div>
        </RecordSection>
      )}
      <RecordSection title="Family">
        <ul className="-mx-2 m-0 list-none p-0">
          {[
            { name: `${row.guardian}, mother`, sub: `Mobile •• ${row.phone} · pays by Khalti`, who: row.guardian, src: avatarUrl('user', `00000000-0000-4000-9000-${String(row.i).padStart(12, '0')}`) },
            { name: 'Anu Sharma, sister', sub: 'Grade 3 A · in today', who: 'Anu Sharma', src: pictureOf(1) },
          ].map((p) => (
            <li key={p.name} className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5">
              <Avatar name={p.who} src={p.src} size="md" decorative className="flex-none" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base leading-5.5 text-text-primary">{p.name}</span>
                <span className="block truncate text-phone-footnote leading-4.5 tabular-nums text-text-secondary">{p.sub}</span>
              </span>
            </li>
          ))}
        </ul>
      </RecordSection>
      <RecordSection title="Bus">
        <RecordLine>Route 3, stop 7 at Baneshwor Chowk · picked up 7:40 AM</RecordLine>
      </RecordSection>
    </RecordPane>
  )
}
