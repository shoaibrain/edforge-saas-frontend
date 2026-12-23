/**
 * The tenant feature switches the server can answer with: every `acad*` key
 * of the backend's ACADEMIC_FLAGS (shoaibrain/edforge 720f404, batch 10).
 * A key the server leaves out reads as off.
 */
export const FEATURE_KEYS = [
  'acadStrictDtos',
  'acadSectionClosedLock',
  'acadTermCourseLock',
  'acadSectionWriteScope',
  'acadSectionStaffWrite',
  'acadCourseRules',
  'acadCourseArchive',
  'acadSectionRules',
  'acadEnrollGradeCheck',
  'acadEnrollRosterChecks',
  'acadExamScoreEnrollment',
  'acadStandardIds',
  'acadExitReasonCatalog',
  'acadImportRepeatedRows',
  'acadRederiveLetters',
  'acadPrePrimaryUnjudged',
  'acadAuditCoverage',
  'acadRegisterSections',
  'acadClassworkAttachments',
  'acadClassworkSchedule',
  'acadTransferCertificate',
  'acadTransferCertificateDues',
  'acadRollNumbers',
  'acadStandards',
  'acadSharedContacts',
  'acadStudentDocuments',
  'acadGuardianDocuments',
  'acadStudentMerge',
  'acadTestRecords',
  'acadImportReturningMatch',
  'acadStaffMessages',
  'acadAbsenceTexts',
  'acadSystemMessages',
  'acadMessagePrefs',
  'acadSmsWallet',
  'acadStudentLeave',
  'acadDayState',
  'acadGuardianForms',
  'acadResidential',
  'acadHostelFees',
  'acadRollCall',
  'acadDining',
  'acadWardens',
  'acadRollCallAlerts',
  'acadInquiries',
  'acadGuardianLinkGrant',
  'acadTransport',
  'acadBusTracking',
  'acadQrScan',
  'acadDevices',
  'acadLibrary',
  'acadExamSetupPreview',
  'acadRolloverSections',
  'acadApprovalsInbox',
  'acadStudentClassSection',
  'acadClassroomMarksLeft',
  'acadGradeBandOverlap',
  'acadYearRollover',
  'acadSchoolPaper',
  'acadFirstYearAdminOnly',
  'acadAdmitCards',
  'acadConversations',
  'acadDiary',
  'acadDocVerify',
  'acadIdCards',
  'acadInvigilationRoster',
  'acadIssuedDocuments',
  'acadLessonLog',
  'acadNotices',
  'acadOfficeInbox',
  'acadPtm',
  'acadPtmOwnTeachers',
  'acadRecordDocuments',
  'acadResultPapers',
  'acadSeatPlans',
  'acadWhatsappQueue',
  'acadTransportFees',
  'acadInquiryPublicLink',
  'acadInquiryReminders',
  'acadMessageAttachments',
  // From open shoaibrain/edforge PRs 2407 and 2412; dark until the server answers them.
  'acadFamilyCount',
  'acadCounselorFollowUps',
  // The v2 frame (dock, top bar, task bar) while old and new pages coexist on uat. Not a server
  // switch: on by default, off only in a local build (PUBLIC_FEATURE_SWITCHES=-v2Frame). It comes
  // out before the final uat to main pull request.
  'v2Frame',
] as const

export type FeatureKey = (typeof FEATURE_KEYS)[number]

const KNOWN: ReadonlySet<string> = new Set(FEATURE_KEYS)

export const isFeatureKey = (value: string): value is FeatureKey => KNOWN.has(value)

/** Keys the server is never asked about: on unless a local build turns them off. */
export const LOCAL_DEFAULT_ON: ReadonlySet<FeatureKey> = new Set<FeatureKey>(['v2Frame'])
