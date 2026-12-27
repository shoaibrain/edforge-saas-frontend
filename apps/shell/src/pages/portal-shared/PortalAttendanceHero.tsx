/**
 * PortalAttendanceHero — Complete modular replica.
 * Enhanced UI/UX for Insight tiles with dynamic, Staff-level layout structure.
 */

import type { AttendanceSummary } from '../../hooks/usePortalStudentAttendance'
import { useTranslation } from '@edforge/i18n'
import { Skeleton } from '@edforge/ui'
import { Clock, FileText, CheckCircle2, AlertCircle } from 'lucide-react'

export interface PortalAttendanceHeroProps {
  summary?: AttendanceSummary
  loading?: boolean
}

export function PortalAttendanceHero({ summary, loading }: PortalAttendanceHeroProps) {
  const { t } = useTranslation('academics')
  if (loading || !summary) {
    return (
      <div className="fp-a-hero">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    )
  }

  const { attendanceRate, markedRate, coveragePct, recordedDays, expectedDays, totalDays, presentDays, absentDays, lateDays, excusedDays } = summary
  const headline = markedRate !== undefined ? markedRate : attendanceRate
  const rateDisplay = headline != null ? `${Math.round(headline)}%` : '—'
  const coverageLine =
    coveragePct != null
      ? t('school.students.coveragePct', {
          pct: Math.round(coveragePct),
          defaultValue: `marked on ${Math.round(coveragePct)}% of school days`,
        })
      : recordedDays != null && expectedDays != null
        ? `${recordedDays} of ${expectedDays} school days marked`
        : null

  const narrative = headline == null || totalDays === 0
    ? '"Awaiting first attendance records."'
    : headline >= 95
      ? '"Excellent attendance so far. Keep up the rhythm."'
      : headline >= 90
        ? '"A good term so far. One slip is nothing — it\'s the pattern that matters."'
        : headline >= 80
          ? '"A few absences are adding up. Let\'s keep an eye out."'
          : '"Attendance pattern needs attention."'

  const marked = totalDays > 0
  const perfect = marked && presentDays === totalDays
  const absentNote = absentDays > 0 ? 'Needs explanation' : perfect ? 'Perfect attendance' : null
  const lateNote = lateDays > 0 ? 'Tardies recorded' : marked ? 'All on-time' : null

  return (
    <section className="fp-a-hero">
      {/* Left Gradient Banner */}
      <div className="fp-a-hero-banner">
        <div>
          <div className="mb-4 font-[family-name:var(--fp-font-mono)] text-xs text-[var(--fp-butter)]">
            <span className="mr-2 inline-block size-1.5 rounded-full bg-[var(--fp-butter)] align-middle" />
            Term Rate
          </div>
          <h2>{rateDisplay}<span></span></h2>
          {coverageLine && (
            <p className={coveragePct != null && coveragePct < 100 ? 'text-xs font-medium text-[rgb(var(--state-warning-fg))] opacity-90' : 'text-xs opacity-75'}>
              {coverageLine}
            </p>
          )}
          <p className="fp-a-hero-banner-sub">
            {narrative}
          </p>
        </div>
        
        <div className="fp-a-hero-stats">
          <div>
            <strong>{presentDays}</strong>
            <span>Days present</span>
          </div>
          <div>
            <strong>{absentDays}</strong>
            <span>Day absent</span>
          </div>
          <div>
            <strong>{lateDays}</strong>
            <span>Days late</span>
          </div>
        </div>
      </div>

      {/* Right Grid Tiles: Enlarged Icons for High-Fidelity UI Presentation */}
      <div className="fp-a-grid">
        
        {/* Present */}
        <div className="fp-a-tile">
           <div className="fp-a-tile-top border border-[color-mix(in_srgb,var(--fp-sage)_20%,transparent)] bg-[var(--fp-sage-soft)] text-[var(--fp-sage)]">
              <CheckCircle2 size={24} strokeWidth={2.5} />
           </div>
           <div className="mt-auto">
             <div className="fp-a-tile-label">Present</div>
             <div className="fp-a-tile-num">{presentDays}</div>
             <div className="fp-a-tile-sub">Days this term</div>
           </div>
        </div>

        {/* Absent */}
        <div className="fp-a-tile">
           <div className="fp-a-tile-top border border-[color-mix(in_srgb,var(--fp-terracotta)_20%,transparent)] bg-[var(--fp-terracotta-soft)] text-[var(--fp-terracotta)]">
              {absentDays > 0 ? <AlertCircle size={24} strokeWidth={2.5} /> : <CheckCircle2 size={24} strokeWidth={2.5} />}
           </div>
           <div className="mt-auto">
             <div className="fp-a-tile-label">Absent</div>
             <div className="fp-a-tile-num">{absentDays}</div>
             <div className="fp-a-tile-sub">{absentNote}</div>
           </div>
        </div>

        {/* Late */}
        <div className="fp-a-tile">
           <div className="fp-a-tile-top border border-[color-mix(in_srgb,var(--fp-butter)_20%,transparent)] bg-[var(--fp-butter-soft)] text-[var(--fp-butter)]">
              <Clock size={24} strokeWidth={2.5} />
           </div>
           <div className="mt-auto">
             <div className="fp-a-tile-label">Late</div>
             <div className="fp-a-tile-num">{lateDays}</div>
             <div className="fp-a-tile-sub">{lateNote}</div>
           </div>
        </div>

        {/* Excused */}
        <div className="fp-a-tile">
           <div className="fp-a-tile-top border border-[color-mix(in_srgb,var(--fp-indigo)_20%,transparent)] bg-[var(--fp-indigo-soft)] text-[var(--fp-indigo)]">
              <FileText size={24} strokeWidth={2.5} />
           </div>
           <div className="mt-auto">
             <div className="fp-a-tile-label">Excused</div>
             <div className="fp-a-tile-num">{excusedDays}</div>
             <div className="fp-a-tile-sub">{excusedDays === 0 ? 'No notes' : 'Total excused'}</div>
           </div>
        </div>

      </div>
    </section>
  )
}
