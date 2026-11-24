/**
 * Classroom (Ed-Fi Section) create and edit form: course and year, identity,
 * staff with their classroom positions, room and weekly meetings.
 */
import { z } from 'zod'

/** Ed-Fi ClassroomPositionDescriptor values a co-teacher can hold; the teacher of record is the other one. */
export const CO_TEACHER_ROLES = ['AssistantTeacher', 'SupportTeacher', 'SubstituteTeacher'] as const
export type CoTeacherRole = (typeof CO_TEACHER_ROLES)[number]

/** Ed-Fi EducationalEnvironmentDescriptor values offered on the form. */
export const EDUCATIONAL_ENVIRONMENTS = ['Classroom', 'Laboratory', 'Virtual/Online', 'Independent study'] as const
export type EducationalEnvironment = (typeof EDUCATIONAL_ENVIRONMENTS)[number]

/** Ed-Fi LanguageDescriptor codes (ISO 639-2) for the language a classroom is taught in. */
export const INSTRUCTION_LANGUAGES = ['eng', 'nep', 'hin', 'mai', 'new'] as const
export type InstructionLanguage = (typeof INSTRUCTION_LANGUAGES)[number]

export const classroomFormSchema = z.object({
  courseId: z.string().min(1, 'Choose a course'),
  academicYearId: z.string().min(1, 'Choose a year'),
  termId: z.string().optional(),
  sectionNumber: z
    .string()
    .trim()
    .min(1, 'Give the classroom an identifier')
    .max(20, 'Use 20 characters or fewer'),
  sectionName: z.string().max(100, 'Use 100 characters or fewer').optional(),
  maxEnrollment: z.coerce
    .number({ invalid_type_error: 'Enter a number of students' })
    .int('Use a whole number')
    .min(1, 'At least 1 student')
    .max(500, 'At most 500 students'),
  educationalEnvironment: z.enum(EDUCATIONAL_ENVIRONMENTS),
  instructionLanguage: z.enum(INSTRUCTION_LANGUAGES).optional(),
  primaryTeacherId: z.string().min(1, 'Choose the teacher of record'),
  coTeachers: z
    .array(z.object({ staffId: z.string().min(1, 'Choose a co-teacher'), role: z.enum(CO_TEACHER_ROLES) }))
    .max(5, 'At most 5 co-teachers'),
  locationId: z.string().optional(),
  meetings: z.array(z.object({ dayId: z.string(), periodId: z.string() })),
  keepsDailyRegister: z.boolean(),
})

export type ClassroomFormData = z.infer<typeof classroomFormSchema>

export const defaultClassroomFormData: ClassroomFormData = {
  courseId: '',
  academicYearId: '',
  termId: '',
  sectionNumber: '',
  sectionName: '',
  maxEnrollment: 30,
  educationalEnvironment: 'Classroom',
  instructionLanguage: undefined,
  primaryTeacherId: '',
  coTeachers: [],
  locationId: '',
  meetings: [],
  keepsDailyRegister: false,
}
