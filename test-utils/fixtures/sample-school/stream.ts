/**
 * Grade 8 B's classroom posts, as the school's story tells them on Wednesday, Feb 10: this morning's
 * fractions homework with its two comments, the principal's note about the conference day, the exam
 * schedule and the parent-teacher meeting. Only what the server keeps as a post: classwork, notices
 * and diary notes.
 *
 * Test only: never import this from application code.
 */
import type { NoticeReadersDto, StreamCommentDto, StreamPostDto } from '@aibrains/shared-types'
import { SAMPLE, classByKey, relatedId, sampleFamily, sampleStudent, staffNamed, studentNamed } from '.'

const homeroom = classByKey('8B')
const postId = (n: number) => relatedId(homeroom.id, `e${n.toString(16).padStart(7, '0')}`)
const HOMEWORK = postId(1)

/** A time of day at the school, seven hours behind UTC in February. */
const at = (day: string, time: string) => new Date(`${day}T${time}:00-07:00`).toISOString()

/** Who wrote a post, as the server names them (edforge#2775). */
const by = (who: string) => ({ authorId: staffNamed(who).id, authorName: who })

export function classroomPosts(persona?: string): StreamPostDto[] {
  const comments = { commentsOpen: true, canComment: persona !== 'counselor', commentCount: 0 }
  return [
    {
      kind: 'classwork', postId: HOMEWORK, postedAt: at('2027-02-10', '10:31'), ...by('Claire Greene'), title: 'Fractions worksheet',
      text: 'Do problems 1 to 12 on adding and subtracting fractions with unlike denominators. Show your work; the worksheet has room for it.',
      classwork: { type: 'assignment', dueDate: '2027-02-12', attachments: [{ attachmentId: postId(9), fileName: 'Fractions worksheet', fileType: 'application/pdf', fileSize: 184_000, fileUrl: '/sample/fractions-worksheet.pdf' }] },
      ...comments, commentCount: 2,
    },
    {
      kind: 'notice', postId: postId(2), postedAt: at('2027-02-10', '08:05'), ...by('Margaret Whitfield'), title: 'No school on Wednesday, Feb 24, Conference day',
      text: 'Families of Kindergarten to Grade 7 meet the teachers that day. The history exam is on Monday, Feb 22, and scores still close on Friday, Feb 26.',
      notice: { requiresAck: true }, commentsOpen: false, canComment: false, commentCount: 0,
    },
    {
      kind: 'notice', postId: postId(3), postedAt: at('2027-02-09', '11:02'), ...by('Daniel Okafor'), title: 'Winter term exam schedule',
      text: 'February · 1:00 to 3:30 PM each day. Testing tickets on Thursday, Feb 11.',
      notice: { requiresAck: false }, commentsOpen: false, canComment: false, commentCount: 0,
    },
    {
      kind: 'notice', postId: postId(4), postedAt: at('2027-02-07', '15:10'), ...by('Claire Greene'), title: 'Parent-teacher meeting before the exams',
      text: 'I’d like ten minutes with each family on Thursday or Friday afternoon, in Room 203.',
      notice: { requiresAck: false }, commentsOpen: false, canComment: false, commentCount: 0,
    },
  ]
}

export function classroomComments(post: string): StreamCommentDto[] {
  if (post !== HOMEWORK) return []
  const teacher = staffNamed('Claire Greene')
  return [
    { commentId: postId(10), text: 'Can we use colored pencils?', authorId: studentNamed('Ava Hernandez').id, authorName: 'Ava Hernandez', authorRole: 'Student', createdAt: at('2027-02-10', '10:40'), mine: false },
    { commentId: postId(11), text: 'Yes, any colors you have.', authorId: teacher.id, authorName: 'Claire Greene', authorRole: 'Teacher', createdAt: at('2027-02-10', '10:42'), mine: false },
  ]
}


/** Out of 20, the ratios quiz as the design's score card draws it, then the fractions quiz before it. */
const QUIZ_SCORES: ReadonlyArray<readonly [student: string, ratios: number, fractions: number]> = [
  ['Ethan Carter', 18, 19], ['Penelope Cooper', 15, 16], ['Zoe Morris', 14, 15], ['Damian Russell', 13, 14], ['Olivia Gordon', 12, 13], ['Owen Wright', 18, 19],
  ['Aurora Singh', 11, 12], ['Simon Myers', 14, 15], ['Ava Hernandez', 17, 18], ['Wyatt Campbell', 9, 10], ['Naomi Thompson', 10, 10], ['Omar White', 15, 15],
  ['Jack Morgan', 11, 11], ['Rafael Barnes', 12, 12], ['Gabriel Ortiz', 14, 14], ['Damian Collins', 16, 16], ['Isaac Powell', 19, 19],
]

/** The class's gradebook, as `GET /grades/section/:sectionId` answers it. */
export function classroomGradebook() {
  const scored = (assignmentId: string, assignmentName: string, earnedPoints: number, gradedAt: string) => ({
    assignmentId, assignmentName, assignmentType: 'quiz', categoryId: 'quizzes', possiblePoints: 20, earnedPoints, gradedAt,
  })
  const [ratios, fractions] = [at('2027-02-09', '14:20'), at('2027-01-29', '14:00')]
  return QUIZ_SCORES.map(([who, ratiosScore, fractionsScore], i) => ({
    gradeId: postId(0x100 + i), studentId: studentNamed(who).id, studentName: who, courseId: '', sectionId: homeroom.id, termId: SAMPLE.year.terms[1]!.id,
    assignments: [scored(postId(20), 'Ratios quiz', ratiosScore, ratios), scored(postId(21), 'Fractions quiz', fractionsScore, fractions)],
    numericGrade: ratiosScore * 5, letterGrade: '', gpaPoints: 0, isFinal: false, createdAt: fractions, updatedAt: ratios,
  }))
}

/** Who of Grade 8 B's families has acknowledged the conference day notice: all but two, as drawn. */
export function classroomNoticeReaders(noticeId: string): NoticeReadersDto | undefined {
  if (noticeId !== postId(2)) return undefined
  const people = classroomGradebook().map((g) => {
    const [guardian] = sampleFamily(sampleStudent(g.studentId).familyId).guardians
    return { party: `guardian:${guardian.id}`, kind: 'guardian' as const, name: `${guardian.firstName} ${guardian.lastName}`, students: [{ studentId: g.studentId, name: g.studentName }] }
  })
  const read = people.slice(0, -2).map((person) => ({ ...person, readAt: at('2027-02-10', '09:00'), acknowledgedAt: at('2027-02-10', '09:00') }))
  const notRead = people.slice(-2)
  return { noticeId, audience: 'families', requiresAck: true, audienceCount: people.length, readCount: read.length, notReadCount: notRead.length, acknowledgedCount: read.length, read, notRead, otherReadCount: 0 }
}
