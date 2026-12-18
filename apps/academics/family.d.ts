import type { ComponentType } from 'react'

export interface FamilyClassroomProps {
  sectionId: string
  persona: 'parent' | 'student'
  childId?: string
  back: { label: string; href?: string; onPress?: () => void; chevron?: boolean }
}

declare const FamilyClassroom: ComponentType<FamilyClassroomProps>
export default FamilyClassroom

export declare const FamilyRecord: ComponentType<{ studentId: string; tab: 'results' | 'attendance' }>
export declare const FamilySchedule: ComponentType<{ studentId: string }>
