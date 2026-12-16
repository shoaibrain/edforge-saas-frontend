/**
 * Staff Detail Page
 * 
 * Enterprise-grade user profile page with:
 * - Animated tab navigation (Overview | Assignments | Security)
 * - Comprehensive user information display
 * - Security overview and session management
 * - Role assignment management
 */

import { shownEmail } from '@edforge/types'
import { useEffect, useMemo, useState } from 'react'
import { useParams, Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { academicYearLabel, formatSchoolTime, localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useIsSchoolLead, useIsTenantAdmin, usePermission } from '@edforge/abac'
import { Tabs, Button, ConfirmSheet, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import {
    User,
    Mail,
    Shield,
    School,
    Plus,
    ArrowLeft,
    Clock,
    MapPin,
    Monitor,
    Smartphone,
    Tablet,
    Key,
    AlertTriangle,
    CheckCircle2,
    Activity,
    Globe,
    Briefcase,
    Eye,
    EyeOff,
    Edit2,
    Trash2,
    Loader2,
    BookOpen,
    Phone,
    Heart,
} from 'lucide-react'
import { staffService } from '../../services/staff.service'
import type { StaffResponseDto, StaffAssignmentResponseDto } from '@aibrains/shared-types'
import { peopleService } from '../../services/people.service'
import type { SecurityOverview, UserSession } from '../../services/people.service'
import { useConfirm } from '../../components/people-ui/confirm'
import {
    StaffStatusBadge,
    AssignToSchoolModal,
    EditAssignmentModal,
    CredentialsSection,
    TrainingsSection,
    EmploymentHistory,
    ArchiveStaffDialog,
    EmploymentStatusDialog,
    GiveLoginDialog,
    resendFailed,
    useChangeLoginEmailAction,
    LeaveManagement,
    SchoolDate,
} from '../../components/staff'
import { AccessChip } from '../../components/staff/AccessChip'
import { staffAccessOf } from '../../lib/staff-access'
import { canGiveLogin, primaryRepair } from '../../lib/staff-lifecycle'
import { useSchools } from '../../hooks/useSchools'
import { apiGet } from '../../lib/api'
import { invalidatePeople, retryNewLogin, useCurrentAcademicYear, useRemoveAssignment, useStaffDetail, useStaffLeaveRequests } from '../../hooks'
import { usePeopleAudit, usePeopleRoster, useSchoolDays } from '../../hooks/usePeopleData'
import { useActiveSchoolId } from '../../stores/app.store'
import { DESKTOP_GROUP, DESKTOP_TABS, isWaiting, personLeave, personRow, jobKey, staffCode, type DesktopTab, type PersonRow, type ProfileSearch, type ProfileTab, type Readiness, type Teaching } from '../../lib/people'
import { ProfileHeader, type ProfileMenuItem } from '../../components/profile/ProfileHeader'
import { ProfileSummary } from '../../components/profile/ProfileSummary'
import { ScheduledChangeBanner } from '../../components/profile/ScheduledChangeBanner'
import { SchoolRolesCard } from '../../components/profile/SchoolRolesCard'
import { MissingPrimaryBanner } from '../../components/profile/MissingPrimaryBanner'
import { TabErrorBoundary } from '../../components/profile/TabErrorBoundary'
import { formatDate, formatEmploymentType } from '../../lib/utils'
import { useIsPhone } from '@edforge/ui'
import { PhonePerson } from '../phone/PhonePerson'
import { PhonePersonRecord } from '../phone/PhonePersonRecord'
import { PhoneSignIn } from '../phone/PhoneSignIn'

// ============================================================================
// ANIMATION VARIANTS
// ============================================================================

const staggerChildren = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: { staggerChildren: 0.1 }
    }
}

const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.4, ease: 'easeOut' }
    }
}

// ============================================================================
// TYPES
// ============================================================================

interface SectionData {
    sectionId: string
    courseId: string
    courseName?: string
    courseCode?: string
    sectionNumber: string
    sectionName?: string
    schoolId: string
    primaryTeacherId: string
    primaryTeacherName?: string
    periodName?: string
    locationRoomNumber?: string
    currentEnrollment: number
    maxEnrollment: number
    isActive: boolean
}



// ============================================================================
// HELPER COMPONENTS
// ============================================================================

function DeviceIcon({ deviceType }: { deviceType: string }) {
    switch (deviceType) {
        case 'mobile':
            return <Smartphone className="w-4 h-4" />
        case 'tablet':
            return <Tablet className="w-4 h-4" />
        default:
            return <Monitor className="w-4 h-4" />
    }
}

// ============================================================================
// LOADING SKELETON
// ============================================================================

function LoadingSkeleton() {
    return (
        <div className="min-h-full">
            <div className="max-w-full mx-auto px-6 py-6 space-y-8">
                <div className="animate-pulse space-y-6">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-[rgb(var(--background-secondary))] rounded-lg" />
                        <div className="space-y-2">
                            <div className="h-8 w-48 bg-[rgb(var(--background-secondary))] rounded-lg" />
                            <div className="h-4 w-32 bg-[rgb(var(--background-secondary))] rounded" />
                        </div>
                    </div>
                    <div className="h-64 bg-[rgb(var(--background-secondary))] rounded-2xl" />
                </div>
            </div>
        </div>
    )
}

// ============================================================================
// TAB CONTENT COMPONENTS
// ============================================================================

function ProfileTab({ staff, security, schoolMap, onGiveLogin }: { staff: StaffResponseDto; security?: SecurityOverview; schoolMap: Map<string, string>; onGiveLogin?: () => void }) {
    const { t } = useTranslation('people')
    const [showSensitive, setShowSensitive] = useState(false)
    const mask = (value: string | undefined | null) => (!showSensitive && value ? '••••••••' : (value || '—'))
    const roleLabel = (role: string) => t(jobKey(role), { defaultValue: role })
    const addresses = staff.addresses ?? []
    // These fields are stored by the backend but not yet on StaffResponseDto
    const staffAny = staff as Record<string, unknown>
    const telephones = staffAny.telephones as Array<{ telephoneNumber: string; telephoneNumberTypeDescriptor?: string }> | undefined
    const emergencyContacts = staffAny.emergencyContacts as Array<{ name: string; relationship?: string; phone?: string; email?: string }> | undefined
    const maidenName = staffAny.maidenName as string | undefined
    const yearsOfPriorProfessionalExperience = staffAny.yearsOfPriorProfessionalExperience as number | undefined

    return (
        <motion.div
            variants={staggerChildren}
            initial="hidden"
            animate="visible"
            className="space-y-4"
        >
            {/* Privacy toggle */}
            <motion.div variants={fadeInUp} className="flex items-center justify-end">
                <button
                    onClick={() => setShowSensitive(!showSensitive)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-secondary))] transition-colors"
                >
                    {showSensitive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showSensitive ? 'Hide sensitive details' : 'Show sensitive details'}
                </button>
            </motion.div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Profile Information */}
            <motion.div variants={fadeInUp} className="lg:col-span-2 space-y-5">
                {/* Demographics */}
                <div className="rounded-xl border border-[rgb(var(--border-secondary))] p-5">
                    <h3 className="text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider mb-4 flex items-center gap-2">
                        <User className="w-3.5 h-3.5" />
                        Demographics
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div className="space-y-1">
                            <span className="text-xs text-[rgb(var(--text-tertiary))]">First Name</span>
                            <p className="text-sm text-[rgb(var(--text-primary))] font-medium">{staff.firstName || '—'}</p>
                        </div>
                        {staff.middleName && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Middle Name</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))]">{staff.middleName}</p>
                            </div>
                        )}
                        <div className="space-y-1">
                            <span className="text-xs text-[rgb(var(--text-tertiary))]">Last Name</span>
                            <p className="text-sm text-[rgb(var(--text-primary))] font-medium">{staff.lastSurname || '—'}</p>
                        </div>
                        {staff.generationCodeSuffix && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Suffix</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))]">{staff.generationCodeSuffix}</p>
                            </div>
                        )}
                        {maidenName && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Maiden Name</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))]">{maidenName}</p>
                            </div>
                        )}
                        {staff.birthDate && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Date of Birth</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))]">{mask(formatDate(staff.birthDate))}</p>
                            </div>
                        )}
                        {staff.gender && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Gender</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))] capitalize">{mask(staff.gender.replace('_', ' '))}</p>
                            </div>
                        )}
                        {staff.hispanicLatinoEthnicity !== undefined && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Hispanic/Latino</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))]">{mask(staff.hispanicLatinoEthnicity ? 'Yes' : 'No')}</p>
                            </div>
                        )}
                        <div className="space-y-1">
                            <span className="text-xs text-[rgb(var(--text-tertiary))]">Staff Unique ID</span>
                            <p className="text-sm font-mono text-[rgb(var(--action-secondary-fg))]  font-medium">{staffCode(staff) ?? '—'}</p>
                        </div>
                    </div>
                </div>

                {/* Employment Information */}
                <div className="rounded-xl border border-[rgb(var(--border-secondary))] p-5">
                    <h3 className="text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider mb-4 flex items-center gap-2">
                        <Briefcase className="w-3.5 h-3.5" />
                        Employment Information
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1">
                            <span className="text-xs text-[rgb(var(--text-tertiary))]">Role</span>
                            <p className="text-sm text-[rgb(var(--text-primary))] font-medium">{roleLabel(staff.role)}</p>
                        </div>
                        <div className="space-y-1">
                            <span className="text-xs text-[rgb(var(--text-tertiary))]">Employment Status</span>
                            <div><StaffStatusBadge status={staff.employmentStatus} /></div>
                        </div>
                        <div className="space-y-1">
                            <span className="text-xs text-[rgb(var(--text-tertiary))]">Employment Type</span>
                            <p className="text-sm text-[rgb(var(--text-secondary))]">{formatEmploymentType(staff.employmentType)}</p>
                        </div>
                        <div className="space-y-1">
                            <span className="text-xs text-[rgb(var(--text-tertiary))]">Hire Date</span>
                            <p className="text-sm text-[rgb(var(--text-secondary))]"><SchoolDate value={staff.hireDate} /></p>
                        </div>
                        {staff.departmentName && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Department</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))]">{staff.departmentName}</p>
                            </div>
                        )}
                        {staff.title && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Title</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))]">{staff.title}</p>
                            </div>
                        )}
                        {typeof staff.yearsOfPriorTeachingExperience === 'number' && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Teaching Experience</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))]">{staff.yearsOfPriorTeachingExperience} years</p>
                            </div>
                        )}
                        {typeof yearsOfPriorProfessionalExperience === 'number' && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Professional Experience</span>
                                <p className="text-sm text-[rgb(var(--text-secondary))]">{yearsOfPriorProfessionalExperience} years</p>
                            </div>
                        )}
                        {staff.highlyQualifiedTeacher && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Highly Qualified</span>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))] ">
                                    <CheckCircle2 className="w-3 h-3" />
                                    HQT Certified
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Contact Information */}
                <div className="rounded-xl border border-[rgb(var(--border-secondary))] p-5">
                    <h3 className="text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider mb-4 flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5" />
                        Contact Information
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1">
                            <span className="text-xs text-[rgb(var(--text-tertiary))]">Email</span>
                            <p className="text-sm text-[rgb(var(--text-primary))]">{shownEmail(staff.email) ?? '—'}</p>
                        </div>
                        {staff.phone && (
                            <div className="space-y-1">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Phone</span>
                                <p className="text-sm text-[rgb(var(--text-primary))]">{mask(staff.phone)}</p>
                            </div>
                        )}
                    </div>

                    {/* Telephones with type badges */}
                    {telephones && telephones.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-[rgb(var(--border-secondary))]">
                            <h4 className="text-xs text-[rgb(var(--text-tertiary))] mb-3 flex items-center gap-1.5">
                                <Phone className="w-3 h-3" />
                                Phone Numbers
                            </h4>
                            <div className="space-y-2">
                                {telephones.map((tel, i) => (
                                    <div key={i} className="flex items-center gap-2">
                                        <p className="text-sm text-[rgb(var(--text-secondary))]">{mask(tel.telephoneNumber)}</p>
                                        {tel.telephoneNumberTypeDescriptor && (
                                            <span className="px-2 py-0.5 rounded-full text-xs bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]">
                                                {tel.telephoneNumberTypeDescriptor}
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Addresses */}
                    {addresses.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-[rgb(var(--border-secondary))]">
                            <h4 className="text-xs text-[rgb(var(--text-tertiary))] mb-3 flex items-center gap-1.5">
                                <MapPin className="w-3 h-3" />
                                {addresses.length === 1 ? 'Address' : 'Addresses'}
                            </h4>
                            <div className="space-y-3">
                                {addresses.map((address, i) => (
                                    <div key={i} className="text-sm text-[rgb(var(--text-secondary))] space-y-0.5">
                                        {address.addressTypeDescriptor && (
                                            <span className="inline-flex px-2 py-0.5 rounded-full text-xs bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))] mb-1">
                                                {address.addressTypeDescriptor}
                                            </span>
                                        )}
                                        {showSensitive ? (
                                            <>
                                                {address.streetNumberName && <p>{address.streetNumberName}</p>}
                                                <p>
                                                    {[address.city, address.stateAbbreviationDescriptor, address.postalCode]
                                                        .filter(Boolean)
                                                        .join(', ')}
                                                </p>
                                            </>
                                        ) : (
                                            <p>••••••••</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Emergency Contacts */}
                {emergencyContacts && emergencyContacts.length > 0 && (
                    <div className="rounded-xl border border-[rgb(var(--border-secondary))] p-5">
                        <h3 className="text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider mb-4 flex items-center gap-2">
                            <Heart className="w-3.5 h-3.5" />
                            Emergency Contacts
                        </h3>
                        <div className="space-y-3">
                            {emergencyContacts.map((contact, i) => (
                                <div key={i} className="p-3 rounded-lg bg-[rgb(var(--background-secondary))] border border-[rgb(var(--border-secondary))]">
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">{mask(contact.name)}</p>
                                        {contact.relationship && (
                                            <span className="px-2 py-0.5 rounded-full text-xs bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]">
                                                {contact.relationship}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-4 mt-1.5 text-xs text-[rgb(var(--text-tertiary))]">
                                        {contact.phone && (
                                            <span className="flex items-center gap-1">
                                                <Phone className="w-3 h-3" />
                                                {mask(contact.phone)}
                                            </span>
                                        )}
                                        {contact.email && (
                                            <span className="flex items-center gap-1">
                                                <Mail className="w-3 h-3" />
                                                {mask(contact.email)}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Staff Identity & System Access */}
                <div className="rounded-xl border border-[rgb(var(--border-secondary))] p-5">
                    <h3 className="text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider mb-4 flex items-center gap-2">
                        <Activity className="w-3.5 h-3.5" />
                        Staff Identity & System Access
                    </h3>
                    <div className="space-y-4">
                        {/* Staff Unique ID — Ed-Fi identifier (prominent) */}
                        <div className="p-3 rounded-lg bg-[rgb(var(--state-info-bg)/0.12)] border border-[rgb(var(--border-focus)/0.35)]">
                            <div className="flex items-center justify-between mb-1">
                                <span className="text-xs font-medium text-[rgb(var(--action-secondary-fg))]  uppercase tracking-wider">
                                    Staff Unique ID
                                </span>
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Ed-Fi Identifier</span>
                            </div>
                            <p className="text-lg font-mono font-semibold text-[rgb(var(--action-secondary-fg))] ">
                                {staffCode(staff) ?? '—'}
                            </p>
                            <p className="text-xs text-[rgb(var(--text-tertiary))] mt-1">
                                Human-readable identifier for HR and Ed-Fi reporting
                            </p>
                        </div>

                        {/* Platform Access */}
                        <div className="pt-3 border-t border-[rgb(var(--border-secondary))]">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <span className="text-xs font-medium text-[rgb(var(--text-secondary))]">
                                        {t('giveLogin.platformAccess')}
                                    </span>
                                    <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
                                        {staff.userId ? t('giveLogin.hasLogin') : t('giveLogin.noLogin')}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <AccessChip status={staffAccessOf(staff)} />
                                    {onGiveLogin && (
                                        <Button variant="outline" size="sm" onClick={onGiveLogin}>
                                            <Key className="h-3.5 w-3.5" />
                                            {t('giveLogin.action')}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Primary School */}
                        {(staff.primarySchoolName || staff.primarySchoolId) && (
                            <div className="pt-3 border-t border-[rgb(var(--border-secondary))]">
                                <span className="text-xs text-[rgb(var(--text-tertiary))]">Primary School</span>
                                <p className="text-sm text-[rgb(var(--text-primary))] font-medium mt-1">
                                    {staff.primarySchoolName || schoolMap.get(staff.primarySchoolId) || staff.primarySchoolId}
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </motion.div>

            {/* Sidebar */}
            <motion.div variants={fadeInUp} className="space-y-5">
                {/* Security Summary — only if staff has linked user */}
                {staff.userId && (
                    <div className="rounded-xl border border-[rgb(var(--border-secondary))] p-5">
                        <h3 className="text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider mb-4 flex items-center gap-2">
                            <Shield className="w-3.5 h-3.5" />
                            Security Summary
                        </h3>
                        <div className="space-y-0">
                            <div className="flex items-center justify-between py-2.5 border-b border-[rgb(var(--border-secondary))]">
                                <span className="text-sm text-[rgb(var(--text-secondary))]">MFA Status</span>
                                {security?.mfaEnabled == null ? (
                                    // R4B-6: the sign-in service could not say.
                                    <span className="text-sm text-[rgb(var(--text-tertiary))]">—</span>
                                ) : security.mfaEnabled ? (
                                    <span className="flex items-center gap-1.5 text-sm text-[rgb(var(--state-success-fg))] ">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Enabled
                                    </span>
                                ) : (
                                    <span className="flex items-center gap-1.5 text-sm text-[rgb(var(--state-warning-fg))]">
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                        Not Enabled
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center justify-between py-2.5 border-b border-[rgb(var(--border-secondary))]">
                                <span className="text-sm text-[rgb(var(--text-secondary))]">Active Sessions</span>
                                <span className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                    {security?.activeSessions ?? 0}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-2.5">
                                <span className="text-sm text-[rgb(var(--text-secondary))]">Last Login</span>
                                <span className="text-sm text-[rgb(var(--text-primary))]">
                                    {security?.lastLoginAt
                                        ? formatDate(security.lastLoginAt)
                                        : 'Never'}
                                </span>
                            </div>
                        </div>
                    </div>
                )}

                {/* Employment Status */}
                <div className="rounded-xl border border-[rgb(var(--border-secondary))] p-5">
                    <h3 className="text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider mb-4 flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5" />
                        Employment Status
                    </h3>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-sm text-[rgb(var(--text-secondary))]">Status</span>
                            <StaffStatusBadge status={staff.employmentStatus} />
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-sm text-[rgb(var(--text-secondary))]">Type</span>
                            <span className="text-sm text-[rgb(var(--text-primary))]">{formatEmploymentType(staff.employmentType)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-sm text-[rgb(var(--text-secondary))]">Hired</span>
                            <span className="text-right text-sm text-[rgb(var(--text-primary))]"><SchoolDate value={staff.hireDate} /></span>
                        </div>
                    </div>
                </div>
            </motion.div>
            </div>
        </motion.div>
    )
}


function AssignmentsTab({
    assignments,
    isLoading,
    staffId,
    schoolMap,
    sections,
    teaching,
    yearName,
    schoolId,
}: {
    assignments: StaffAssignmentResponseDto[] | undefined
    isLoading: boolean
    staffId: string
    schoolMap: Map<string, string>
    sections: SectionData[] | undefined
    teaching: Teaching
    yearName?: string
    schoolId: string | null
}) {
    const { t, i18n } = useTranslation('people')
    const rooms = useMemo(() => {
        const detail = new Map((sections ?? []).map((x) => [x.sectionId, x]))
        return teaching.classrooms.map((c): SectionData => {
            const d = detail.get(c.sectionId)
            return {
                sectionId: c.sectionId,
                courseId: d?.courseId ?? '',
                courseName: d?.courseName ?? c.courseName,
                courseCode: d?.courseCode ?? c.courseCode,
                sectionNumber: d?.sectionNumber ?? c.sectionIdentifier ?? c.sectionNumber ?? '',
                sectionName: d?.sectionName,
                schoolId: d?.schoolId ?? schoolId ?? '',
                primaryTeacherId: d?.primaryTeacherId ?? c.primaryTeacherId ?? '',
                periodName: d?.periodName,
                locationRoomNumber: d?.locationRoomNumber,
                currentEnrollment: c.currentEnrollment ?? c.enrolledCount ?? c.studentCount ?? 0,
                maxEnrollment: c.maxEnrollment ?? d?.maxEnrollment ?? 0,
                isActive: true,
            }
        })
    }, [sections, teaching.classrooms, schoolId])
    const removeAssignment = useRemoveAssignment()
    const [removingId, setRemovingId] = useState<string | null>(null)
    const [editingAssignment, setEditingAssignment] = useState<StaffAssignmentResponseDto | null>(null)
    const { ask, sheet: confirmSheet } = useConfirm()

    const handleRemoveAssignment = async (assignmentId: string) => {
        if (!(await ask({ title: t('common.phone.removeAssignment'), body: t('assignments.removeConfirm'), confirmLabel: t('common.phone.remove'), tone: 'danger' }))) return

        setRemovingId(assignmentId)
        try {
            await removeAssignment.mutateAsync({ staffId, assignmentId })
            toast.success(t('assignments.toasts.removed'))
        } catch (error) {
            // Ending an assignment returns 500 until edforge#1527 ships; say so instead of a generic failure.
            const status = (error as { response?: { status?: number } } | null)?.response?.status
            toast.error(t(status !== undefined && status >= 500 ? 'assignments.toasts.endFailed' : 'assignments.toasts.removeFailed'))
        } finally {
            setRemovingId(null)
        }
    }

    // Calculate total FTE across active assignments
    const activeAssignments = assignments?.filter(a => !a.endDate || new Date(a.endDate) >= new Date()) ?? []
    const totalFTE = activeAssignments.reduce((sum, a) => sum + (a.fullTimeEquivalency ?? 0), 0)
    const hasAssignments = assignments && assignments.length > 0
    const roleLabel = (role: string) => t(jobKey(role), { defaultValue: role })

    return (
        <motion.div
            variants={staggerChildren}
            initial="hidden"
            animate="visible"
            className="space-y-4"
        >
            {/* Section Label */}
            <motion.div variants={fadeInUp}>
                <h3 className="text-sm font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider">{t('sections.schoolAssignments')}</h3>
            </motion.div>

            {/* FTE Indicator */}
            {hasAssignments && activeAssignments.some(a => typeof a.fullTimeEquivalency === 'number') && (
                <motion.div variants={fadeInUp} className="rounded-lg border border-[rgb(var(--border-secondary))] p-3">
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-medium text-[rgb(var(--text-tertiary))]">{t('assignments.totalFte')}</span>
                        <span className={`text-xs font-bold ${totalFTE > 1 ? 'text-[rgb(var(--state-danger-fg))] ' : 'text-[rgb(var(--text-primary))]'}`}>
                            {totalFTE.toFixed(2)}
                        </span>
                    </div>
                    <div className="w-full bg-[rgb(var(--background-tertiary))] rounded-full h-1.5">
                        <div
                            className={`h-1.5 rounded-full transition-all ${totalFTE > 1 ? 'bg-[rgb(var(--state-danger-fg))]' : totalFTE > 0.8 ? 'bg-[rgb(var(--state-warning-border))]' : 'bg-[rgb(var(--action-primary-bg))]'}`}
                            style={{ width: `${Math.min(totalFTE * 100, 100)}%` }}
                        />
                    </div>
                    {totalFTE > 1 && (
                        <p className="text-xs text-[rgb(var(--state-danger-fg))]  mt-1 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            {t('assignments.overcommitted')}
                        </p>
                    )}
                </motion.div>
            )}

            {/* Assignments List */}
            <motion.div variants={fadeInUp}>
                {isLoading ? (
                    <div className="space-y-2">
                        {[1, 2].map((i) => (
                            <div key={i} className="animate-pulse h-14 bg-[rgb(var(--background-secondary))] rounded-lg" />
                        ))}
                    </div>
                ) : !hasAssignments ? (
                    <div className="text-center py-12 bg-[rgb(var(--background-secondary))] rounded-lg border-2 border-dashed border-[rgb(var(--border-secondary))]">
                        <School className="w-10 h-10 mx-auto mb-3 text-[rgb(var(--text-tertiary))] opacity-40" />
                        <h4 className="text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">{t('assignments.emptyTitle')}</h4>
                        <p className="text-xs text-[rgb(var(--text-tertiary))] max-w-xs mx-auto">
                            {t('assignments.emptyDescription')}
                        </p>
                    </div>
                ) : (
                    <div className="grid gap-2">
                        {assignments.map((assignment) => {
                            const schoolName = schoolMap.get(assignment.schoolId) || assignment.schoolName || t('assignments.unknownSchool')
                            const hasEnded = assignment.endDate && new Date(assignment.endDate) < new Date()
                            const isRemoving = removingId === assignment.assignmentId

                            return (
                                <motion.div
                                    key={assignment.assignmentId}
                                    variants={fadeInUp}
                                    className="flex items-center justify-between p-3 rounded-lg border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))] hover:border-[rgb(var(--border-focus)/0.35)] transition-all group"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <h4 className="text-sm font-semibold text-[rgb(var(--text-primary))] truncate">
                                                {schoolName}
                                            </h4>
                                            {hasEnded && (
                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]  flex-shrink-0">
                                                    {t('assignments.ended')}
                                                </span>
                                            )}
                                            {assignment.isPrimary && (
                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--action-secondary-fg))]  flex-shrink-0">
                                                    {t('assignments.primary')}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap text-xs text-[rgb(var(--text-tertiary))]">
                                            <span className="font-medium text-[rgb(var(--text-secondary))]">{roleLabel(assignment.role)}</span>
                                            {assignment.departmentName && (
                                                <>
                                                    <span className="text-[rgb(var(--border-secondary))]">&middot;</span>
                                                    <span>{assignment.departmentName}</span>
                                                </>
                                            )}
                                            {typeof assignment.fullTimeEquivalency === 'number' && (
                                                <>
                                                    <span className="text-[rgb(var(--border-secondary))]">&middot;</span>
                                                    <span className="text-[rgb(var(--state-info-fg))] ">{t('assignments.fteValue', { value: assignment.fullTimeEquivalency.toFixed(2) })}</span>
                                                </>
                                            )}
                                            <span className="text-[rgb(var(--border-secondary))]">&middot;</span>
                                            <span>
                                                {formatDate(assignment.beginDate)}
                                                {assignment.endDate && ` \u2013 ${formatDate(assignment.endDate)}`}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 ml-3">
                                        <button
                                            onClick={() => setEditingAssignment(assignment)}
                                            className="p-1.5 rounded-md hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))] transition-colors"
                                            title={t('actions.edit')}
                                            disabled={isRemoving}
                                        >
                                            <Edit2 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            onClick={() => handleRemoveAssignment(assignment.assignmentId)}
                                            className="p-1.5 rounded-md hover:bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--state-danger-fg))] transition-colors"
                                            title={t('assignments.remove')}
                                            disabled={isRemoving}
                                        >
                                            {isRemoving ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                                <Trash2 className="w-3.5 h-3.5" />
                                            )}
                                        </button>
                                    </div>
                                </motion.div>
                            )
                        })}
                    </div>
                )}
            </motion.div>

            {/* Edit Assignment Modal */}
            <EditAssignmentModal
                open={!!editingAssignment}
                onClose={() => setEditingAssignment(null)}
                staffId={staffId}
                assignment={editingAssignment}
            />

            {/* Teaching Sections */}
            {rooms.length > 0 ? (
                <motion.div variants={fadeInUp} className="mt-6 space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider">{t('assignments.teachingSections')}</h3>
                        <div className="flex items-center gap-3 text-xs text-[rgb(var(--text-tertiary))]">
                            <span>{yearName ? t('profile.rooms.caption', { year: yearName, n: localDigits(rooms.length, i18n.language), students: localDigits(teaching.students, i18n.language) }) : t('profile.rooms.captionNoYear', { n: localDigits(rooms.length, i18n.language), students: localDigits(teaching.students, i18n.language) })}</span>
                        </div>
                    </div>

                    {/* Sections grouped by school */}
                    {Object.entries(
                        rooms.reduce<Record<string, SectionData[]>>((acc, section) => {
                            const key = schoolMap.get(section.schoolId) || section.schoolId || 'Unknown School'
                            if (!acc[key]) acc[key] = []
                            acc[key].push(section)
                            return acc
                        }, {})
                    ).map(([schoolName, schoolSections]) => (
                        <div key={schoolName}>
                            <h4 className="text-xs font-medium text-[rgb(var(--text-tertiary))] mb-2 flex items-center gap-1.5">
                                <BookOpen className="w-3.5 h-3.5" />
                                {schoolName}
                                <span className="font-normal">({schoolSections.length})</span>
                            </h4>
                            <div className="overflow-hidden rounded-lg border border-[rgb(var(--border-secondary))]">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-[rgb(var(--background-tertiary))]">
                                            <TableHead className="h-auto px-3 py-2 text-left text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider">{t('detail.overview.table.course')}</TableHead>
                                            <TableHead className="h-auto px-3 py-2 text-left text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider">{t('detail.overview.table.section')}</TableHead>
                                            <TableHead className="h-auto px-3 py-2 text-left text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider">{t('detail.overview.table.period')}</TableHead>
                                            <TableHead className="h-auto px-3 py-2 text-left text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider">{t('detail.overview.table.room')}</TableHead>
                                            <TableHead className="h-auto px-3 py-2 text-left text-xs font-semibold text-[rgb(var(--text-tertiary))] uppercase tracking-wider">{t('detail.overview.table.enrolled')}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody className="divide-y divide-[rgb(var(--border-secondary))]">
                                        {schoolSections.map((section) => (
                                            <TableRow
                                                key={section.sectionId}
                                                className="border-0 bg-[rgb(var(--background-secondary))] hover:bg-[rgb(var(--background-tertiary))] transition-colors"
                                            >
                                                <TableCell className="px-3 py-2">
                                                    <p className="text-sm font-medium text-[rgb(var(--text-primary))] truncate">
                                                        {section.courseName || '\u2014'}
                                                    </p>
                                                    {section.courseCode && (
                                                        <p className="text-xs text-[rgb(var(--text-tertiary))]">{section.courseCode}</p>
                                                    )}
                                                </TableCell>
                                                <TableCell className="px-3 py-2">
                                                    <p className="text-sm text-[rgb(var(--text-secondary))]">
                                                        {section.sectionName || section.sectionNumber}
                                                    </p>
                                                    {section.sectionName && (
                                                        <p className="text-xs text-[rgb(var(--text-tertiary))]">#{section.sectionNumber}</p>
                                                    )}
                                                </TableCell>
                                                <TableCell className="px-3 py-2 text-sm text-[rgb(var(--text-secondary))]">
                                                    {section.periodName || '\u2014'}
                                                </TableCell>
                                                <TableCell className="px-3 py-2 text-sm text-[rgb(var(--text-secondary))]">
                                                    {section.locationRoomNumber || '\u2014'}
                                                </TableCell>
                                                <TableCell className="px-3 py-2 text-sm text-[rgb(var(--text-secondary))]">
                                                    {section.currentEnrollment} / {section.maxEnrollment}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    ))}
                </motion.div>
            ) : null}
            {confirmSheet}
        </motion.div>
    )
}

function SecurityTab({
    security,
    sessions,
    isLoading,
    canTerminate,
    onTerminateAll,
}: {
    security?: SecurityOverview
    sessions?: UserSession[]
    isLoading: boolean
    canTerminate?: boolean
    onTerminateAll?: () => void
}) {
    const { t, i18n } = useTranslation('people')
    return (
        <motion.div
            variants={staggerChildren}
            initial="hidden"
            animate="visible"
            className="space-y-6"
        >
            {isLoading ? (
                <div className="space-y-6">
                    <div className="animate-pulse h-48 bg-[rgb(var(--background-secondary))] rounded-xl" />
                    <div className="animate-pulse h-64 bg-[rgb(var(--background-secondary))] rounded-xl" />
                </div>
            ) : (
                <>
                    <motion.div variants={fadeInUp}>
                        {/* Security Status */}
                        <div className="bg-[rgb(var(--background-secondary))] rounded-xl border border-[rgb(var(--border-primary))] p-6">
                            <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))] mb-4">Security Status</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="flex items-center gap-3 p-3 rounded-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-secondary))]">
                                    <div className={`p-2 rounded-lg ${security?.mfaEnabled ? 'bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]' : 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'}`}>
                                        <Shield className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                            Two-Factor Auth
                                        </p>
                                        <p className={`text-xs ${security?.mfaEnabled ? 'text-[rgb(var(--state-success-fg))] ' : 'text-[rgb(var(--state-warning-fg))]'}`}>
                                            {security?.mfaEnabled == null ? '—' : security.mfaEnabled ? `Enabled (${security.mfaMethod || 'TOTP'})` : 'Not Enabled'}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 rounded-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-secondary))]">
                                    <div className="p-2 rounded-lg bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--state-info-fg))]">
                                        <Monitor className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                            Active Sessions
                                        </p>
                                        <p className="text-xs text-[rgb(var(--text-secondary))]">
                                            {security?.activeSessions ?? 0} device{(security?.activeSessions ?? 0) !== 1 ? 's' : ''}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 rounded-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-secondary))]">
                                    <div className="p-2 rounded-lg bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--state-info-fg))]">
                                        <Key className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                            Password
                                        </p>
                                        <p className="text-xs text-[rgb(var(--text-secondary))]">
                                            {security?.passwordLastChangedAt
                                                ? `Changed ${formatDate(security.passwordLastChangedAt)}`
                                                : 'Never changed'}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 rounded-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-secondary))]">
                                    <div className={`p-2 rounded-lg ${(security?.failedLoginAttempts ?? 0) > 0 ? 'bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]'}`}>
                                        <AlertTriangle className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                            Failed Logins
                                        </p>
                                        <p className="text-xs text-[rgb(var(--text-secondary))]">
                                            {security?.failedLoginAttempts ?? 0} recent attempts
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>

                    {/* Recommendations */}
                    {security?.recommendations && security.recommendations.length > 0 && (
                        <motion.div variants={fadeInUp} className="bg-[rgb(var(--state-warning-bg)/0.5)] border border-[rgb(var(--state-warning-border)/0.3)] rounded-xl p-6">
                            <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))] mb-3 flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 text-[rgb(var(--state-warning-fg))]" />
                                Security Recommendations
                            </h3>
                            <ul className="space-y-2">
                                {security.recommendations.map((rec, index) => (
                                    <li key={index} className="text-sm text-[rgb(var(--text-secondary))] flex items-start gap-2">
                                        <span className="text-[rgb(var(--state-warning-fg))] mt-0.5">•</span>
                                        {rec}
                                    </li>
                                ))}
                            </ul>
                        </motion.div>
                    )}

                    {/* Active Sessions */}
                    <motion.div variants={fadeInUp} className="bg-[rgb(var(--background-secondary))] rounded-xl border border-[rgb(var(--border-primary))] p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))] flex items-center gap-2">
                                <Monitor className="w-4 h-4 text-[rgb(var(--text-tertiary))]" />
                                Active Sessions
                            </h3>
                            {canTerminate && sessions && sessions.length > 0 && (
                                <Button variant="danger" size="sm" onClick={onTerminateAll}>
                                    {t('detail.security.terminateAll')}
                                </Button>
                            )}
                        </div>
                        {sessions && sessions.length > 0 ? (
                            <div className="space-y-3">
                                {sessions.map((session) => (
                                    <div
                                        key={session.sessionId}
                                        className={`flex items-center justify-between p-4 rounded-lg border ${session.isCurrent
                                            ? 'border-[rgb(var(--border-focus)/0.35)] bg-[rgb(var(--state-info-bg)/0.12)]'
                                            : 'border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]'
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 rounded-lg bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
                                                <DeviceIcon deviceType={session.deviceType} />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                                        {session.browser} on {session.os}
                                                    </p>
                                                    {session.isCurrent && (
                                                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--action-secondary-fg))] ">
                                                            Current
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-3 text-xs text-[rgb(var(--text-tertiary))] mt-1">
                                                    <span className="flex items-center gap-1">
                                                        <Globe className="w-3 h-3" />
                                                        {session.ipAddress}
                                                    </span>
                                                    {session.location && (
                                                        <span className="flex items-center gap-1">
                                                            <MapPin className="w-3 h-3" />
                                                            {session.location}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs text-[rgb(var(--text-tertiary))]">Last active</p>
                                            <p className="text-sm text-[rgb(var(--text-secondary))]">
                                                {formatDate(session.lastActivityAt)} · {formatSchoolTime(session.lastActivityAt, { language: i18n.language })}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-[rgb(var(--text-tertiary))] text-center py-8">
                                No active sessions found
                            </p>
                        )}
                    </motion.div>
                </>
            )}
        </motion.div>
    )
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

/**
 * People › Staff › a person (/people/staff/$staffId?tab=). A header with the
 * readiness strip, then Overview · Work · Leave · Records · Access · History.
 * The tab lives in the URL; the roster row (today, readiness, classrooms)
 * comes from the same data as the Staff list.
 */
function DesktopStaffDetail() {
    const { t, i18n } = useTranslation('people')
    const { staffId } = useParams({ from: '/staff/$staffId' })
    const search = useSearch({ strict: false }) as ProfileSearch
    const navigate = useNavigate()
    const tab: ProfileTab = search.tab ?? 'overview'
    const shown = DESKTOP_GROUP[tab]
    const setTab = (next: ProfileTab) => void navigate({ to: '/staff/$staffId', params: { staffId }, search: next === 'overview' ? {} : { tab: next }, replace: true })
    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false)
    const [isGiveLoginOpen, setIsGiveLoginOpen] = useState(false)
    const [statusOpen, setStatusOpen] = useState<null | { initial?: 'active' }>(null)
    const [isArchiveOpen, setIsArchiveOpen] = useState(false)
    /** Edit details: the Add staff form in edit mode; Save and Cancel come back to this tab. */
    const openEdit = () => void navigate({ to: '/staff/$staffId/edit', params: { staffId }, search: tab === 'overview' ? {} : { from: tab } })

    const { schoolMap } = useSchools()
    const schoolId = useActiveSchoolId()
    const { data: staff, isLoading: isLoadingStaff } = useStaffDetail(staffId)
    const isTenantAdmin = useIsTenantAdmin()
    const changeEmail = useChangeLoginEmailAction(staff)
    const roster = usePeopleRoster(schoolId, { leave: true, classrooms: true, accounts: true })
    const year = useCurrentAcademicYear(schoolId ?? undefined).data
    const { calendar } = useSchoolDate()
    const schoolDays = useSchoolDays(schoolId)
    const ownLeave = useStaffLeaveRequests(staffId).data
    const leaveRequests = useMemo(() => personLeave(staffId, ownLeave, roster.leaves), [ownLeave, roster.leaves, staffId])
    const isLead = useIsSchoolLead(schoolId)
    const audit = usePeopleAudit(schoolId, isLead).data ?? []

    const { data: assignments, isLoading: isLoadingAssignments } = useQuery({
        queryKey: ['staff', staffId, 'assignments'],
        queryFn: () => staffService.getStaffAssignments(staffId),
        // An admin reads them on every tab: a missing primary assignment is flagged above the tabs.
        enabled: tab === 'work' || isTenantAdmin,
    })
    const { data: sections } = useQuery<SectionData[]>({
        queryKey: ['sections', 'teacher', staffId],
        queryFn: async () => {
            try {
                const response = await apiGet<{ items: SectionData[] } | SectionData[]>('/academics/sections', { teacherId: staffId })
                return Array.isArray(response) ? response : response.items ?? []
            } catch {
                return []
            }
        },
        enabled: !!staffId && tab === 'work',
        staleTime: 60_000,
        retry: false,
    })
    const { data: security, isLoading: isLoadingSecurity } = useQuery({
        queryKey: ['user', staff?.userId, 'security'],
        queryFn: () => peopleService.getUserSecurity(staff!.userId!),
        enabled: !!staff?.userId && (shown === 'access' || shown === 'records'),
        retry: retryNewLogin,
        retryDelay: 3_000,
    })
    const { data: sessionsData, isLoading: isLoadingSessions } = useQuery({
        queryKey: ['user', staff?.userId, 'sessions'],
        queryFn: () => peopleService.getUserSessions(staff!.userId!),
        enabled: shown === 'access' && !!staff?.userId,
    })

    // S4.6 — "Terminate all sessions" is TenantAdmin-only (delete:staff), as on the server.
    const queryClient = useQueryClient()
    /** Tab error boundary retry: refetch this person's staff reads, then remount the tab. */
    const retryTab = () => void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'staff' && q.queryKey.includes(staffId) })
    const canTerminateSessions = usePermission('delete', 'staff')
    const [isTerminateModalOpen, setIsTerminateModalOpen] = useState(false)
    const terminateSessionsMutation = useMutation({
        mutationFn: () => peopleService.revokeUserSessions(staff!.userId!),
        onSuccess: (res) => {
            toast.success(t('detail.security.terminateSuccess', { count: res.revokedCount }))
            queryClient.invalidateQueries({ queryKey: ['user', staff?.userId, 'sessions'] })
            setIsTerminateModalOpen(false)
        },
        onError: () => toast.error(t('detail.security.terminateError')),
    })

    const crumbName = staff ? [staff.firstName, staff.lastSurname].filter(Boolean).join(' ') : ''
    useEffect(() => {
        if (crumbName) window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: staffId, label: crumbName } }))
    }, [staffId, crumbName])

    if (isLoadingStaff) return <LoadingSkeleton />
    if (!staff) {
        return (
            <div className="flex min-h-full items-center justify-center">
                <div className="py-16 text-center">
                    <User className="mx-auto mb-4 h-12 w-12 text-[rgb(var(--text-tertiary))] opacity-40" />
                    <h2 className="mb-2 text-lg font-semibold text-[rgb(var(--text-primary))]">{t('detail.notFound.title')}</h2>
                    <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('detail.notFound.description')}</p>
                    <Link to="/staff" className="mt-6 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--tint-ink))] hover:underline">
                        <ArrowLeft className="h-4 w-4" />
                        {t('profile.backToStaff')}
                    </Link>
                </div>
            </div>
        )
    }

    const row: PersonRow = personRow(roster.rows, staff, { schoolId, today: roster.today, leaves: leaveRequests })
    const openGiveLogin = isTenantAdmin && canGiveLogin(staff) ? () => setIsGiveLoginOpen(true) : undefined
    const repair = isTenantAdmin && assignments ? primaryRepair(staff, assignments, roster.today) : null
    const onFact = (fact: keyof Readiness) => {
        if (fact === 'login' && openGiveLogin) openGiveLogin()
        else if (fact === 'login') setTab('access')
        else if (fact === 'classrooms' || fact === 'job') setTab('work')
        else if (isTenantAdmin) openEdit()
    }
    const sendAgain = async () => {
        if (!staff.userId) return
        try {
            await staffService.sendInvitation(staff.userId)
            toast.success(t('staffLook.sent', { name: row.name }))
            invalidatePeople(queryClient)
        } catch (err) {
            resendFailed(err, { t, queryClient, changeEmail: changeEmail.open })
        }
    }
    const loginAction = !isTenantAdmin ? undefined : row.login === 'invited' && staff.userId ? () => void sendAgain() : openGiveLogin
    const waiting = leaveRequests.filter((l) => isWaiting(l.status)).length
    const counts: Partial<Record<DesktopTab, number>> = {
        work: row.teaching.classrooms.length || undefined,
        records: waiting || undefined,
        access: row.onStaff && row.login !== 'active' ? 1 : undefined,
    }
    const tabs = DESKTOP_TABS.map((id) => ({ id, label: t(`profile.tabs.${id}`), count: counts[id] }))
    const menu: ProfileMenuItem[] = !isTenantAdmin
        ? []
        : [
              { label: t('profile.edit'), onClick: openEdit },
              ...(openGiveLogin ? [{ label: t('staffLook.do.giveLogin'), onClick: openGiveLogin }] : []),
              ...(changeEmail.open ? [{ label: t('changeEmail.action'), onClick: changeEmail.open }] : []),
              ...(row.today.kind === 'left' && !staff.archivedAt ? [{ label: t('statusChange.rehire'), onClick: () => setStatusOpen({ initial: 'active' }) }] : []),
              ...(row.today.kind === 'suspended' ? [{ label: t('staffLook.do.backToWorking'), onClick: () => setStatusOpen({ initial: 'active' }) }] : []),
              ...(row.today.kind === 'left'
                  ? !staff.archivedAt ? [{ label: t('statusChange.archive'), onClick: () => setIsArchiveOpen(true), danger: true }] : []
                  : [{ label: t('staffLook.changeStatus'), onClick: () => setStatusOpen({}), danger: true }]),
          ]

    return (
        <div className="flex min-h-full flex-col gap-5 p-6">
            <ProfileHeader
                row={row}
                today={roster.today}
                schoolName={schoolMap.get(schoolId ?? staff.primarySchoolId)}
                onFact={onFact}
                onLoginAction={loginAction}
                onRecordLeave={isTenantAdmin ? () => void navigate({ to: '/leave', search: { rec: true, who: staff.staffId } }) : undefined}
                menu={menu}
            />

            <ScheduledChangeBanner staff={staff} enabled={isTenantAdmin} />

            {repair && <MissingPrimaryBanner staff={staff} repair={repair} schoolName={schoolMap.get(staff.primarySchoolId) ?? staff.primarySchoolName} />}

            <Tabs tabs={tabs} value={shown} onChange={(v) => setTab(v as ProfileTab)} aria-label={t('profile.tabs.label')} />

            <div role="tabpanel" aria-label={t(`profile.tabs.${shown}`)}>
                <TabErrorBoundary key={tab} onRetry={retryTab}>
                {tab === 'overview' && (
                    <ProfileSummary
                        row={row}
                        rows={roster.rows}
                        leaves={leaveRequests}
                        yearStart={year?.startDate?.slice(0, 10)}
                        yearName={year ? localDigits(academicYearLabel(year, calendar), i18n.language) || undefined : undefined}
                        schoolDays={schoolDays}
                        schoolName={schoolMap.get(schoolId ?? staff.primarySchoolId)}
                        audit={audit}
                        canManage={isLead}
                        onTab={setTab}
                        onEdit={isTenantAdmin ? openEdit : undefined}
                        onLoginAction={loginAction}
                    />
                )}
                {tab === 'work' && (
                    <div className="flex flex-col gap-4">
                        {isTenantAdmin && (
                            <div className="flex justify-end">
                                <Button size="sm" variant="outline" onClick={() => setIsAssignModalOpen(true)}>
                                    <Plus className="h-4 w-4" aria-hidden="true" />
                                    {t('actions.assignToSchool')}
                                </Button>
                            </div>
                        )}
                        <AssignmentsTab assignments={assignments} isLoading={isLoadingAssignments} staffId={staffId} schoolMap={schoolMap} sections={sections} teaching={row.teaching} schoolId={schoolId} yearName={year ? localDigits(academicYearLabel(year, calendar), i18n.language) || undefined : undefined} />
                    </div>
                )}
                {shown === 'records' && (
                    <div className="flex flex-col gap-6">
                        <LeaveManagement staffId={staffId} staffName={row.name} />
                        <ProfileTab staff={staff} security={security} schoolMap={schoolMap} onGiveLogin={openGiveLogin} />
                        <CredentialsSection staffId={staffId} />
                        <TrainingsSection staffId={staffId} />
                    </div>
                )}
                {shown === 'access' && (
                    <div className="flex flex-col gap-5">
                        {isLead && (
                            <SchoolRolesCard
                                staff={staff}
                                schoolId={schoolId ?? staff.primarySchoolId}
                                schoolName={schoolMap.get(schoolId ?? staff.primarySchoolId)}
                                canAdd={isTenantAdmin && row.onStaff}
                            />
                        )}
                        {changeEmail.open && (
                            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-secondary))] px-5 py-4">
                                <div className="min-w-0">
                                    <p className="font-semibold text-[rgb(var(--text-primary))]">{t('changeEmail.card.title')}</p>
                                    <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">
                                        {shownEmail(staff.email) ? t('changeEmail.card.body', { email: shownEmail(staff.email), name: staff.firstName }) : t('changeEmail.card.placeholder', { name: staff.firstName })}
                                    </p>
                                </div>
                                <Button size="sm" variant="outline" onClick={changeEmail.open}>{t('changeEmail.action')}</Button>
                            </section>
                        )}
                        {staff.userId ? (
                            <SecurityTab
                                security={security}
                                sessions={sessionsData?.sessions}
                                isLoading={isLoadingSecurity || isLoadingSessions}
                                canTerminate={canTerminateSessions}
                                onTerminateAll={() => setIsTerminateModalOpen(true)}
                            />
                        ) : (
                            <section className="rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-secondary))] px-6 py-10 text-center">
                                <p className="font-semibold text-[rgb(var(--text-primary))]">{t('profile.access.noLogin', { name: staff.firstName })}</p>
                                <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('profile.access.noLoginHint')}</p>
                                {openGiveLogin && <Button className="mt-4" onClick={openGiveLogin}>{t('staffLook.do.giveLogin')}</Button>}
                            </section>
                        )}
                        <EmploymentHistory staff={staff} />
                    </div>
                )}
                </TabErrorBoundary>
            </div>

            <ConfirmSheet
                open={isTerminateModalOpen}
                title={t('detail.security.terminateConfirmTitle')}
                body={t('detail.security.terminateConfirmBody', { name: row.name })}
                confirmLabel={t('detail.security.terminateConfirm')}
                cancelLabel={t('detail.security.cancel')}
                tone="danger"
                busy={terminateSessionsMutation.isPending}
                onConfirm={() => terminateSessionsMutation.mutate()}
                onCancel={() => setIsTerminateModalOpen(false)}
            />

            {changeEmail.dialog}
            {isGiveLoginOpen && <GiveLoginDialog staff={staff} row={row} onClose={() => setIsGiveLoginOpen(false)} />}
            {statusOpen && <EmploymentStatusDialog staff={staff} initialStatus={statusOpen.initial} onClose={() => setStatusOpen(null)} />}
            {isArchiveOpen && (
                <ArchiveStaffDialog
                    staff={staff}
                    lastLoginAt={row.account?.lastLoginAt}
                    onClose={() => setIsArchiveOpen(false)}
                    onArchived={() => void navigate({ to: '/staff' })}
                    onEndEmployment={() => {
                        setIsArchiveOpen(false)
                        setStatusOpen({})
                    }}
                />
            )}
            <AssignToSchoolModal open={isAssignModalOpen} onClose={() => setIsAssignModalOpen(false)} staffId={staffId} staffName={row.name} />
        </div>
    )
}

export default function StaffDetailPage() {
    const isPhone = useIsPhone()
    const { staffId } = useParams({ from: '/staff/$staffId' })
    const tab = (useSearch({ strict: false }) as ProfileSearch).tab ?? 'overview'
    if (!isPhone) return <DesktopStaffDetail />
    if (tab === 'overview') return <PhonePerson staffId={staffId} />
    if (tab === 'access') return <PhoneSignIn staffId={staffId} />
    return <PhonePersonRecord staffId={staffId} tab={tab} />
}
