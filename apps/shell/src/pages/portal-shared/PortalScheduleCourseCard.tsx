/**
 * PortalScheduleCourseCard — Course summary card for the Parent Schedule page.
 * Renders only live section/period data with zero fabricated prototype copy.
 */

export interface PortalScheduleCourseCardProps {
  courseName: string
  courseCode?: string
  gradeLabel?: string
  teacherName?: string
  timeStr: string
  roomStr?: string
  isAccentBlue?: boolean
}

export function PortalScheduleCourseCard({
  courseName,
  courseCode,
  gradeLabel,
  teacherName,
  timeStr,
  roomStr,
  isAccentBlue = false,
}: PortalScheduleCourseCardProps) {
  const colorClass = isAccentBlue ? 'blue' : 'red'

  return (
    <div className="fp-sch-course">
      {/* Top Half Banner */}
      <div className={`fp-sch-course-head ${colorClass}`}>
        {courseCode && <h4>{courseCode}</h4>}
        <h2>{courseName}</h2>
        {gradeLabel && <span>{gradeLabel}</span>}
      </div>

      {/* Bottom Half Info */}
      <div className="fp-sch-course-body">
        <div className="fp-sch-course-row">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          <div>
            <span>{timeStr}</span>
          </div>
        </div>

        <div className="fp-sch-course-row">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          <div>
            <span>{roomStr || 'Room TBD'}</span>
          </div>
        </div>
      </div>

      {/* Footer Instructor Info */}
      <div className="fp-sch-course-foot">
        <div className="flex items-center gap-3">
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              background: isAccentBlue ? 'var(--fp-indigo)' : 'var(--fp-sage)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              fontSize: 13,
              fontWeight: 500,
              fontFamily: 'var(--fp-font-sans)',
            }}
          >
            {teacherName?.charAt(0)?.toUpperCase() ?? 'T'}
          </div>
          <div className="flex flex-col">
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--fp-ink)' }}>
              {teacherName || 'Teacher TBD'}
            </span>
            <span
              style={{
                fontSize: 11,
                color: 'var(--fp-ink-3)',
                opacity: 0.8,
                textTransform: 'uppercase',
                letterSpacing: '.05em',
              }}
            >
              Instructor
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
