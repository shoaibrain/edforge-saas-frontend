import { useEffect } from 'react'
import { Eye, Lock, Mail, Server, Shield } from 'lucide-react'
import { LegalArticle, type LegalSection } from '../LegalArticle'

const SECTIONS: LegalSection[] = [
  {
    id: 'encryption',
    title: 'Encryption',
    icon: { Icon: Lock, tone: 'teal' },
    body: (
      <p>
        All data is encrypted at rest (AES-256) and in transit (TLS). Database backups
        are encrypted, with continuous point-in-time recovery enabled on every table.
      </p>
    ),
  },
  {
    id: 'access-control',
    title: 'Access Control',
    icon: { Icon: Shield, tone: 'violet' },
    body: (
      <p>
        Role-based and attribute-based access controls ensure users only see data they're
        authorized to access. Every role is scoped to least-privilege permissions by default.
      </p>
    ),
  },
  {
    id: 'audit-logging',
    title: 'Audit Logging',
    icon: { Icon: Eye, tone: 'gold' },
    body: (
      <p>
        Every data modification is recorded in an audit trail.
        Administrators can review who changed what and when.
      </p>
    ),
  },
  {
    id: 'infrastructure',
    title: 'Infrastructure',
    icon: { Icon: Server, tone: 'blue' },
    body: <p>Hosted on AWS with managed-service patching.</p>,
  },
  {
    id: 'responsible-disclosure',
    title: 'Responsible Disclosure',
    icon: { Icon: Mail, tone: 'red' },
    body: (
      <p>
        If you discover a security vulnerability, please report it to{' '}
        <a href="mailto:shoaib@edforge.app">shoaib@edforge.app</a>. We appreciate responsible disclosure
        and will respond promptly to all reports.
      </p>
    ),
  },
]

export default function SecurityLandingPage() {
  useEffect(() => {
    document.title = 'Security — EdForge'
  }, [])

  return (
    <LegalArticle
      intro="Protecting student data is our highest priority. EdForge is built from the ground up with security and privacy at its core."
      sections={SECTIONS}
    />
  )
}
