import { useEffect } from 'react'
import { LegalArticle, type LegalSection } from '../LegalArticle'

const SECTIONS: LegalSection[] = [
  {
    id: 'acceptance',
    title: 'Acceptance of Terms',
    body: (
      <p>
        By accessing or using the EdForge platform, you agree to be bound by these Terms of Service.
        If you are using EdForge on behalf of a school or district, you represent that you have the
        authority to bind that organization to these terms.
      </p>
    ),
  },
  {
    id: 'description-of-service',
    title: 'Description of Service',
    body: (
      <p>
        EdForge provides a cloud-based Education Management Information System (EMIS) for schools.
        The platform includes student information management, academics (enrollment, classrooms, exams,
        and attendance), finance (fee structures, invoicing, and payments), and a staff directory.
      </p>
    ),
  },
  {
    id: 'user-responsibilities',
    title: 'User Responsibilities',
    body: (
      <ul>
        <li>Maintain the confidentiality of your account credentials.</li>
        <li>Use the platform in compliance with applicable laws.</li>
        <li>Ensure that student data entered into the platform is accurate and authorized.</li>
        <li>Report any security vulnerabilities or unauthorized access promptly.</li>
      </ul>
    ),
  },
  {
    id: 'data-ownership',
    title: 'Data Ownership',
    body: (
      <p>
        Schools and districts retain full ownership of their data. EdForge processes data solely to
        provide the contracted services. Upon termination, we will provide a complete data export
        and securely delete all stored data.
      </p>
    ),
  },
  {
    id: 'limitation-of-liability',
    title: 'Limitation of Liability',
    body: (
      <p>
        EdForge provides the platform "as is" and makes no warranties regarding uninterrupted service.
        Our liability is limited to the fees paid for the service during the 12 months preceding any claim.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact',
    body: (
      <p>
        Questions about these terms? Contact us at <a href="mailto:shoaib@edforge.app">shoaib@edforge.app</a>.
      </p>
    ),
  },
]

export default function TermsPage() {
  useEffect(() => {
    document.title = 'Terms of Service — EdForge'
  }, [])

  return <LegalArticle sections={SECTIONS} />
}
