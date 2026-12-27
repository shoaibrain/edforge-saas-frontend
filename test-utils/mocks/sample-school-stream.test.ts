// Grade 8 B's classroom posts and comments are served in the published shapes.
import { classroomStreamSchema, noticeReadersSchema, streamCommentListSchema } from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { classByKey } from '../fixtures/sample-school'
import { classroomPosts, type classroomGradebook } from '../fixtures/sample-school/stream'
import { sampleSchoolHandlers } from './sample-school'

const handlers = sampleSchoolHandlers({ persona: 'admin' })
const read = async (path: string) => (await getResponse(handlers, new Request(`http://localhost/api/academics/sections/${path}`), { baseUrl: 'http://localhost' }))!.json()

describe("Grade 8 B's classroom posts", () => {
  it('serves this week’s posts, newest first, and the comments under the homework', async () => {
    const stream = classroomStreamSchema.parse(await read(`${classByKey('8B').id}/stream`))
    expect(stream.items.map((p) => p.postedAt)).toEqual([...stream.items.map((p) => p.postedAt)].sort().reverse())
    const homework = stream.items[0]
    const comments = streamCommentListSchema.parse(await read(`${classByKey('8B').id}/stream/classwork/${homework.postId}/comments`))
    expect(comments.items).toHaveLength(homework.commentCount)
  })

  it('serves the class two quizzes, a score each for all seventeen', async () => {
    const book = (await (await getResponse(handlers, new Request(`http://localhost/api/academics/grades/section/${classByKey('8B').id}`), { baseUrl: 'http://localhost' }))!.json()) as ReturnType<typeof classroomGradebook>
    const average = (quiz: number) => book.reduce((sum, g) => sum + g.assignments[quiz]!.earnedPoints, 0) / book.length
    expect([book.length, average(0).toFixed(1), average(1).toFixed(1)]).toEqual([17, '14.0', '14.6'])
  })

  it('counts who of the families acknowledged the conference day notice', async () => {
    const notice = classroomPosts().find((p) => p.kind === 'notice' && p.notice?.requiresAck)!
    const response = (await getResponse(handlers, new Request(`http://localhost/api/academics/notices/${notice.postId}/readers`), { baseUrl: 'http://localhost' }))!
    const readers = noticeReadersSchema.parse(await response.json())
    expect([readers.audienceCount, readers.acknowledgedCount, readers.notReadCount]).toEqual([17, 15, 2])
  })

  it('has nothing for a classroom the story says nothing about', async () => {
    expect(classroomStreamSchema.parse(await read(`${classByKey('8A').id}/stream`)).items).toEqual([])
  })
})
