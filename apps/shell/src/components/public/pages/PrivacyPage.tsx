import { useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { LegalArticle, type LegalSection } from '../LegalArticle'

const SECTIONS: LegalSection[] = [
  {
    id: 'overview',
    title: 'Overview',
    body: (
      <p>
        EdForge Technologies ("EdForge", "we", "us") is committed to protecting the privacy of students,
        educators, parents, and all users of our platform. This Privacy Policy describes how we collect, use,
        and protect your personal information.
      </p>
    ),
  },
  {
    id: 'data-we-collect',
    title: 'Data We Collect',
    body: (
      <>
        <p>We collect the minimum data necessary to operate the platform:</p>
        <ul>
          <li><strong>Account data:</strong> Name, email address, role, and school affiliation.</li>
          <li><strong>Educational records:</strong> Student academic data, grades, attendance, and enrollment information as provided by schools.</li>
          <li><strong>Usage data:</strong> Analytics about how the platform is used to improve our services.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'data-security',
    title: 'Data Security',
    body: (
      <p>
        We implement industry-standard security measures including encryption at rest (AES-256) and in transit
        (TLS), role-based least-privilege access controls, and audit logging on every write. See our{' '}
        <Link to="/security">Security page</Link> for more details.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact',
    body: (
      <p>
        For privacy-related inquiries, contact us at <a href="mailto:shoaib@edforge.app">shoaib@edforge.app</a>.
      </p>
    ),
  },
]

export default function PrivacyPage() {
  useEffect(() => {
    document.title = 'Privacy Policy — EdForge'
  }, [])

  return <LegalArticle sections={SECTIONS} />
}
