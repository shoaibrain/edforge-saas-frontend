/**
 * Dev fixture for SK-1 (development builds only): StatusWord in every tone
 * with the words the approved screens use (finance/billing/invoices.html,
 * people/leave/leave-board.html, academics/students/list.html), in English
 * and Nepali (`?lang=ne`), as chips in rows and as the word-only form.
 */
import { useEffect, type ReactNode } from 'react'
import { Clock, Hourglass, Pencil, Undo2 } from 'lucide-react'
import { StatusWord, type StatusWordTone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

export default function StatusWordDevPage() {
  const { i18n } = useTranslation()
  useEffect(() => {
    const lang = new URLSearchParams(window.location.search).get('lang')
    if (lang === 'en' || lang === 'ne') void i18n.changeLanguage(lang)
  }, [i18n])
  const ne = i18n.language.startsWith('ne')
  const L = (en: string, np: string) => (ne ? np : en)

  const rows: { name: string; sub: string; tone: StatusWordTone; label: string; glyph?: ReactNode | null }[] = [
    { name: 'Aarav Thapa', sub: L('Invoice 2083-0412', 'बिल २०८३-०४१२'), tone: 'success', label: L('Paid', 'भुक्तान भयो') },
    { name: 'Sita Gurung', sub: L('Invoice 2083-0413', 'बिल २०८३-०४१३'), tone: 'neutral', label: L('Due 15 Poush', '१५ पुस मा तिर्नुपर्ने') },
    { name: 'Bipin Thapa', sub: L('Invoice 2083-0414', 'बिल २०८३-०४१४'), tone: 'warning', label: L('9 days late', '९ दिन ढिलो'), glyph: <Clock /> },
    { name: 'Dipesh Poudel', sub: L('Invoice 2083-0415', 'बिल २०८३-०४१५'), tone: 'danger', label: L('64 days late', '६४ दिन ढिलो'), glyph: <Clock /> },
    { name: 'Hari Rai', sub: L('Invoice 2083-0416', 'बिल २०८३-०४१६'), tone: 'neutral', label: L('Draft', 'मस्यौदा'), glyph: <Pencil /> },
    { name: 'Mina Adhikari', sub: L('Receipt 2083-0101', 'रसिद २०८३-०१०१'), tone: 'neutral', label: L('Refunded', 'फिर्ता गरिएको'), glyph: <Undo2 /> },
    { name: 'Laxmi Joshi', sub: L('Sick leave · 3–4 Poush', 'बिरामी बिदा · ३–४ पुस'), tone: 'warning', label: L('Waiting', 'पर्खिरहेको'), glyph: <Hourglass /> },
    { name: 'Kamal Maharjan', sub: L('Grade 7 B', 'कक्षा ७ ख'), tone: 'warning', label: L('Needs review', 'जाँच्नुपर्ने'), glyph: null },
    { name: 'Nabin Rai', sub: L('Grade 4 B', 'कक्षा ४ ख'), tone: 'info', label: L('Left', 'छाडेको') },
  ]

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <h1 className="large-title m-0 mb-5 text-[rgb(var(--text-primary))]">StatusWord</h1>
      <div data-surface="" className="overflow-hidden rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))]">
        {rows.map((r) => (
          <div key={r.name} className="flex min-h-14 items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] px-4 py-2 first:border-t-0">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[rgb(var(--text-primary))]">{r.name}</span>
              <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{r.sub}</span>
            </span>
            <StatusWord tone={r.tone} label={r.label} glyph={r.glyph} />
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-col items-start gap-2 text-sm">
        <StatusWord form="word" tone="warning" label={L('Fee 9 days late', 'शुल्क ९ दिन ढिलो')} />
        <StatusWord form="word" tone="danger" label={L('Absent 3 days running', 'लगातार ३ दिन अनुपस्थित')} />
        <StatusWord tone="warning" count={0} label={L('0 late', '० ढिलो')} />
        <StatusWord tone="success" coverage={0.375} label={L('96% · 3 of 8 days marked', '९६% · ८ मध्ये ३ दिन हाजिरी')} />
      </div>
    </div>
  )
}
