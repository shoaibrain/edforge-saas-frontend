/**
 * Dev fixture for FS-11 (development builds only): the empty, filtered,
 * loading, error and no-access states drawn as the approved review draws them
 * for Academics > Students (screens/academics/students/list.html) and Finance
 * > Payments (screens/finance/payments/payments.html), with the review's
 * sample copy in English and Nepali. Pick one with
 * `/dev/states?screen=students|payments&state=empty|filtered|loading|error|no-access`.
 */
import { useEffect, useState } from 'react'
import { RefreshCw, Upload, Users, Wallet } from 'lucide-react'
import {
  Button,
  EmptyLine,
  EmptyListShape,
  EmptyState,
  ErrorState,
  LoadingState,
  NoAccess,
  RouteError,
  Skeleton,
  SkeletonLine,
  SkeletonRows,
  useIsPhone,
} from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

type Screen = 'students' | 'payments'
type State = 'empty' | 'filtered' | 'loading' | 'error' | 'no-access'
const SCREENS: Screen[] = ['students', 'payments']
const STATES: State[] = ['empty', 'filtered', 'loading', 'error', 'no-access']

function readQuery(): { screen: Screen; state: State; bare: boolean } {
  const q = new URLSearchParams(window.location.search)
  const screen = SCREENS.find((s) => s === q.get('screen')) ?? 'students'
  const state = STATES.find((s) => s === q.get('state')) ?? 'empty'
  return { screen, state, bare: q.has('bare') }
}

export default function StatesDevPage() {
  const { i18n } = useTranslation()
  const ne = i18n.language.startsWith('ne')
  const L = (en: string, np: string) => (ne ? np : en)
  const phone = useIsPhone()
  const [{ screen, state, bare }, setQuery] = useState(readQuery)
  const [filtered, setFiltered] = useState(true)

  useEffect(() => {
    const lang = new URLSearchParams(window.location.search).get('lang')
    if (lang === 'en' || lang === 'ne') void i18n.changeLanguage(lang)
  }, [i18n])

  const pick = (next: { screen?: Screen; state?: State }) => {
    const merged = { screen, state, bare, ...next }
    const q = new URLSearchParams({ screen: merged.screen, state: merged.state })
    window.history.replaceState(null, '', `?${q}`)
    setQuery(merged)
    setFiltered(true)
  }

  const title = screen === 'students' ? L('Students', 'विद्यार्थी') : L('Payments', 'भुक्तानी')
  const sub =
    screen === 'students' ? L('Second term', 'दोस्रो त्रैमासिक') : L('Today · 1 Poush 2083', 'आज · पुस १, २०८३')

  const toolbar = phone ? (
    <div className="mb-4 flex flex-col gap-2">
      <Skeleton className="h-10 w-full rounded-[12px]" />
      <Skeleton className="h-8 w-[70%] rounded-[16px]" />
    </div>
  ) : (
    <SkeletonLine className="mb-4" widths={['240px', '110px', '360px']} />
  )

  const body = (() => {
    if (state === 'no-access') {
      return screen === 'students' ? (
        <NoAccess
          title={L('Students is for school staff', 'विद्यार्थी सूची विद्यालय कर्मचारीका लागि हो')}
          who={L(
            "Your child's record is on Today. The school office can help with anything else.",
            'तपाईंको बच्चाको विवरण आज पृष्ठमा छ। अरू कुरामा विद्यालय कार्यालयले मद्दत गर्छ।',
          )}
        />
      ) : (
        <NoAccess title={L("You can't open fee setup", 'तपाईं शुल्क सेटअप खोल्न सक्नुहुन्न')} />
      )
    }
    if (state === 'error') {
      return screen === 'students' ? (
        <RouteError title={L("Students couldn't load", 'विद्यार्थी सूची खुल्न सकेन')} reset={() => pick({ state: 'loading' })} />
      ) : (
        <ErrorState
          size="inline"
          title={L('Earlier payments didn’t load', 'अघिल्ला भुक्तानी लोड भएनन्')}
          description={L('Today’s are complete. Try again for earlier days.', 'आजका पूरा छन्। अघिल्ला दिनका लागि फेरि प्रयास गर्नुहोस्।')}
          action={
            <Button variant="ghost" className="text-[rgb(var(--tint))]" onClick={() => pick({ state: 'loading' })}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {L('Try again', 'फेरि प्रयास गर्नुहोस्')}
            </Button>
          }
        />
      )
    }
    if (state === 'loading') {
      return (
        <LoadingState label={L('Loading students', 'विद्यार्थी लोड हुँदैछ')}>
          {toolbar}
          <SkeletonRows rows={9} value={!phone} />
        </LoadingState>
      )
    }
    if (state === 'filtered') {
      return (
        <div className="flex flex-col gap-4">
          {toolbar}
          <div data-surface="" className="overflow-hidden rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))]">
            {filtered ? (
              <EmptyLine
                action={{ label: L('Clear filters', 'फिल्टर हटाउनुहोस्'), onClick: () => setFiltered(false) }}
              >
                {screen === 'students'
                  ? L('No students match Grade 9 and Late.', 'कक्षा ९ र ढिलो मिल्ने विद्यार्थी छैनन्।')
                  : L('No payments match Khalti this week.', 'यो हप्ता खल्तीबाट कुनै भुक्तानी छैन।')}
              </EmptyLine>
            ) : (
              <SkeletonRows rows={4} value={!phone} className="rounded-none" />
            )}
          </div>
        </div>
      )
    }
    return screen === 'students' ? (
      <EmptyListShape
        label={L('Nothing here yet', 'अहिले केही छैन')}
        columns={[L('Student', 'विद्यार्थी'), L('Class', 'कक्षा'), L('Attendance', 'हाजिरी'), L('Guardian', 'अभिभावक')]}
      >
        <EmptyState
          size="inline"
          icon={<Users />}
          title={L('No students yet', 'अहिलेसम्म विद्यार्थी छैनन्')}
          description={L(
            "Bring in last year's list from a spreadsheet, or admit students one at a time. Classes are ready for them.",
            'गत वर्षको सूची स्प्रेडसिटबाट ल्याउनुहोस् वा एक-एक गरी भर्ना गर्नुहोस्। कक्षाहरू तयार छन्।',
          )}
          action={
            <>
              <Button>
                <Upload className="h-4 w-4" aria-hidden="true" />
                {L('Import a spreadsheet', 'स्प्रेडसिट आयात')}
              </Button>
              <Button variant="ghost" className="text-[rgb(var(--tint))]">{L('Admit one student', 'एक विद्यार्थी भर्ना')}</Button>
            </>
          }
        />
      </EmptyListShape>
    ) : (
      <div data-surface="" className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]">
        <EmptyState
          icon={<Wallet />}
          title={L('No payments yet today', 'आज अहिलेसम्म भुक्तानी छैन')}
          description={L('Three families said they would come in.', 'तीन परिवारले आउने भनेका छन्।')}
          action={<Button>{L('Take a payment', 'भुक्तानी लिनुहोस्')}</Button>}
        />
      </div>
    )
  })()

  return (
    <div className="mx-auto w-full max-w-300 px-4 py-6 sm:px-6">
      {bare ? null : (
        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Fixture">
          {SCREENS.map((s) => (
            <Button key={s} size="sm" variant={s === screen ? 'primary' : 'secondary'} onClick={() => pick({ screen: s })}>
              {s}
            </Button>
          ))}
          {STATES.map((s) => (
            <Button key={s} size="sm" variant={s === state ? 'primary' : 'secondary'} onClick={() => pick({ state: s })}>
              {s}
            </Button>
          ))}
        </div>
      )}
      <header className="mb-5">
        <p className="large-title m-0 text-[rgb(var(--text-primary))]">{title}</p>
        <p className="m-0 mt-1 text-phone-subhead text-[rgb(var(--text-secondary))]">{sub}</p>
      </header>
      {body}
    </div>
  )
}
