/**
 * ClassworkDrawer — Slide-over drawer for creating/editing classwork items
 *
 * Uses framer-motion for slide animation + manual backdrop/escape handling.
 * Follows the same pattern as CourseDrawer (no @headlessui Dialog).
 */

import { useState, useEffect, useCallback } from 'react'
import { Drawer } from '@edforge/ui'
import { ConfirmationDialog } from '../../common/ConfirmationDialog'
import {
  Loader2,
  ClipboardList,
  HelpCircle,
  FileText,
  MessageCircle,
} from 'lucide-react'
import { z } from 'zod'
import type {
  ClassworkItemResponseDto,
  ClassworkTopicResponseDto,
  ClassworkItemType,
} from '@aibrains/shared-types'
import {
  useCreateClassworkItem,
  useUpdateClassworkItem,
} from '../../../hooks/useClasswork'
import { useAcademicsI18n } from '../../../lib/i18n'

// ============================================================================
// FORM SCHEMA
// ============================================================================

const classworkFormSchema = z.object({
  type: z.enum(['assignment', 'quiz', 'material', 'question']),
  title: z.string().min(1, 'Title is required').max(200),
  description: z.string().max(2000).optional().or(z.literal('')),
  topicId: z.string().optional().or(z.literal('')),
  dueDate: z.string().optional().or(z.literal('')),
  possiblePoints: z
    .union([z.literal(''), z.coerce.number().min(0).max(10000)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? undefined : v)),
  status: z.enum(['draft', 'published']),
})

/** Raw form state (before Zod transform) */
interface ClassworkFormData {
  type: 'assignment' | 'quiz' | 'material' | 'question'
  title: string
  description: string
  topicId: string
  dueDate: string
  possiblePoints: number | ''
  status: 'draft' | 'published'
}

// ============================================================================
// TYPE CONFIG
// ============================================================================

const TYPE_OPTIONS: Array<{
  value: ClassworkItemType
  labelKey: string
  icon: typeof ClipboardList
  color: string
  bg: string
}> = [
  { value: 'assignment', labelKey: 'classrooms.classwork.assignment', icon: ClipboardList, color: 'text-[rgb(var(--state-info-fg))]', bg: 'bg-[rgb(var(--state-info-bg)/0.18)]' },
  { value: 'quiz', labelKey: 'classrooms.classwork.quiz', icon: HelpCircle, color: 'text-amber-500', bg: 'bg-[rgb(var(--state-warning-fg))]/10' },
  { value: 'material', labelKey: 'classrooms.classwork.material', icon: FileText, color: 'text-[rgb(var(--state-info-fg))]', bg: 'bg-[rgb(var(--state-info-bg)/0.18)]' },
  { value: 'question', labelKey: 'classrooms.classwork.question', icon: MessageCircle, color: 'text-[rgb(var(--state-success-fg))]', bg: 'bg-[rgb(var(--state-success-bg)/0.18)]' },
]

// ============================================================================
// PROPS
// ============================================================================

interface ClassworkDrawerProps {
  /** Whether the drawer is open */
  open: boolean
  /** Callback to close the drawer */
  onClose: () => void
  /** Section this classwork belongs to */
  sectionId: string
  /** School context */
  schoolId: string
  /** Existing item for edit mode (omit for create) */
  editItem?: ClassworkItemResponseDto | null
  /** Pre-selected type when opening from menu (create mode) */
  defaultType?: ClassworkItemType
  /** Available topics for the topic dropdown */
  topics?: ClassworkTopicResponseDto[]
}

// ============================================================================
// COMPONENT
// ============================================================================

export function ClassworkDrawer({
  open,
  onClose,
  sectionId,
  schoolId,
  editItem,
  defaultType,
  topics = [],
}: ClassworkDrawerProps) {
  const { t } = useAcademicsI18n()
  const isEditMode = !!editItem

  // Mutations
  const createMutation = useCreateClassworkItem(sectionId)
  const updateMutation = useUpdateClassworkItem(sectionId)
  const isPending = createMutation.isPending || updateMutation.isPending

  // Form state
  const [form, setForm] = useState<ClassworkFormData>(() => getInitialForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isDirty, setIsDirty] = useState(false)
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false)

  function getInitialForm(): ClassworkFormData {
    if (editItem) {
      return {
        type: editItem.type,
        title: editItem.title,
        description: editItem.description ?? '',
        topicId: editItem.topicId ?? '',
        dueDate: editItem.dueDate ? editItem.dueDate.split('T')[0] : '',
        possiblePoints: editItem.possiblePoints ?? '',
        status: editItem.status === 'scheduled' ? 'published' : editItem.status,
      }
    }
    return {
      type: defaultType ?? 'assignment',
      title: '',
      description: '',
      topicId: '',
      dueDate: '',
      possiblePoints: '',
      status: 'draft',
    }
  }

  // Reset form when drawer opens/changes
  useEffect(() => {
    if (open) {
      setForm(getInitialForm())
      setErrors({})
      setIsDirty(false)
      setShowDiscardConfirm(false)
    }
  }, [open, editItem?.itemId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Esc, backdrop, X and Cancel all route through handleAttemptClose (the
  // shared Drawer provides Esc + scroll lock).

  const updateField = useCallback(<K extends keyof ClassworkFormData>(key: K, value: ClassworkFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setIsDirty(true)
    setErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }, [])

  const handleAttemptClose = useCallback(() => {
    if (isDirty && !isPending) {
      setShowDiscardConfirm(true)
    } else {
      onClose()
    }
  }, [isDirty, isPending, onClose])

  // Submit
  const handleSubmit = useCallback(async () => {
    // Validate
    const result = classworkFormSchema.safeParse(form)
    if (!result.success) {
      const fieldErrors: Record<string, string> = {}
      for (const issue of result.error.issues) {
        const field = issue.path[0]?.toString()
        if (field && !fieldErrors[field]) {
          fieldErrors[field] = issue.message
          if (field === 'title') fieldErrors[field] = t('classrooms.classwork.titleRequired')
        }
      }
      setErrors(fieldErrors)
      return
    }

    const validated = result.data

    if (isEditMode && editItem) {
      // Build partial update payload (only changed fields)
      const updates: Record<string, unknown> = {}
      if (validated.title !== editItem.title) updates.title = validated.title
      if ((validated.description || '') !== (editItem.description || '')) updates.description = validated.description || undefined
      if ((validated.topicId || '') !== (editItem.topicId || '')) updates.topicId = validated.topicId || null
      if (validated.status !== editItem.status) updates.status = validated.status

      const editDueDate = editItem.dueDate ? editItem.dueDate.split('T')[0] : ''
      if ((validated.dueDate || '') !== editDueDate) {
        updates.dueDate = validated.dueDate || null
      }

      const formPoints = typeof validated.possiblePoints === 'number' ? validated.possiblePoints : undefined
      if (formPoints !== editItem.possiblePoints) {
        updates.possiblePoints = formPoints ?? null
      }

      await updateMutation.mutateAsync({
        itemId: editItem.itemId,
        schoolId,
        sectionId,
        data: updates,
      })
    } else {
      await createMutation.mutateAsync({
        sectionId,
        schoolId,
        type: validated.type,
        title: validated.title,
        description: validated.description || undefined,
        topicId: validated.topicId || undefined,
        dueDate: validated.dueDate || undefined,
        possiblePoints: typeof validated.possiblePoints === 'number' ? validated.possiblePoints : undefined,
        status: validated.status,
      })
    }

    onClose()
  }, [form, isEditMode, editItem, sectionId, schoolId, createMutation, updateMutation, onClose, t])

  // Whether points/due date fields apply
  const showPointsAndDue = form.type === 'assignment' || form.type === 'quiz'

  // Drawer title
  const title = isEditMode ? t('classrooms.classwork.editTitle') : t('classrooms.classwork.createTitle')

  return (
    <Drawer
      open={open}
      onClose={handleAttemptClose}
      closeDisabled={isPending}
      size="xl"
      title={
        <span className="flex items-center gap-2">
          {title}
          {isEditMode && (
            <span className="flex-shrink-0 text-xs bg-[rgb(var(--state-warning-bg)/0.18)] text-amber-700 dark:bg-[rgb(var(--state-warning-fg))]/20 dark:text-amber-400 px-2 py-0.5 rounded-full font-medium">
              {t('classrooms.classwork.editing')}
            </span>
          )}
        </span>
      }
      icon={
        <div className="p-2 rounded-lg bg-gradient-to-br from-[rgb(var(--state-info-bg)/0.18)] to-[rgb(var(--state-info-bg)/0.10)]">
          <ClipboardList className="w-5 h-5 text-[rgb(var(--action-secondary-fg))]" />
        </div>
      }
      footer={
        <>
          <button
            type="button"
            onClick={handleAttemptClose}
            disabled={isPending}
            className="px-4 py-2 text-sm font-medium text-[rgb(var(--text-secondary))] bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary))] rounded-lg hover:bg-[rgb(var(--background-secondary))] transition-colors disabled:opacity-50"
          >
            {t('classrooms.actions.cancel')}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isPending}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] bg-[rgb(var(--action-primary-bg))] rounded-lg hover:bg-[rgb(var(--action-primary-bg-hover))] transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t('classrooms.actions.saving')}
              </>
            ) : isEditMode ? (
              t('classrooms.actions.saveChanges')
            ) : (
              t('classrooms.actions.create')
            )}
          </button>

        </>
      }
    >
      <div className="space-y-6">
        {/* Type selector — compact inline pills */}
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-2">{t('classrooms.classwork.type')}</label>
          <div className="flex flex-wrap gap-2">
            {TYPE_OPTIONS.map((opt) => {
              const Icon = opt.icon
              const isSelected = form.type === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateField('type', opt.value)}
                  disabled={isEditMode}
                  className={`
                    inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-all
                    ${isSelected
                      ? `border-[rgb(var(--border-focus))] bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--text-secondary))]  ring-1 ring-[rgb(var(--border-focus)/0.35)]`
                      : 'border-border-primary bg-surface-primary text-text-secondary hover:bg-surface-secondary'
                    }
                    ${isEditMode ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}
                  `}
                >
                  <Icon className={`w-3.5 h-3.5 ${isSelected ? opt.color : 'text-text-tertiary'}`} />
                  {t(opt.labelKey)}
                </button>
              )
            })}
          </div>
        </div>

        {/* Title */}
        <div>
          <label htmlFor="cw-title" className="block text-xs font-medium text-text-secondary mb-1.5">
            {t('classrooms.classwork.titleLabel')} <span className="text-[rgb(var(--state-danger-fg))]">*</span>
          </label>
          <input
            id="cw-title"
            type="text"
            value={form.title}
            onChange={(e) => updateField('title', e.target.value)}
            placeholder={t('classrooms.classwork.titlePlaceholder')}
            className={`w-full px-3 py-2 text-sm bg-surface-primary border rounded-lg text-text-primary placeholder:text-text-tertiary outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)] focus:border-[rgb(var(--border-focus))] transition-colors ${errors.title ? 'border-[rgb(var(--state-danger-border))]' : 'border-border-primary'}`}
            autoFocus
          />
          {errors.title && <p className="mt-1 text-xs text-[rgb(var(--state-danger-fg))]">{errors.title}</p>}
        </div>

        {/* Description */}
        <div>
          <label htmlFor="cw-desc" className="block text-xs font-medium text-text-secondary mb-1.5">
            {t('classrooms.classwork.description')}
          </label>
          <textarea
            id="cw-desc"
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
            placeholder={form.type === 'question' ? t('classrooms.classwork.questionPlaceholder') : t('classrooms.classwork.instructionsPlaceholder')}
            rows={form.type === 'material' || form.type === 'question' ? 5 : 4}
            className="w-full px-3 py-2 text-sm bg-surface-primary border border-border-primary rounded-lg text-text-primary placeholder:text-text-tertiary outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)] focus:border-[rgb(var(--border-focus))] transition-colors resize-y min-h-20"
          />
        </div>

        {/* Topic */}
        <div>
          <label htmlFor="cw-topic" className="block text-xs font-medium text-text-secondary mb-1.5">
            {t('classrooms.classwork.topicLabel')}
          </label>
          <select
            id="cw-topic"
            value={form.topicId}
            onChange={(e) => updateField('topicId', e.target.value)}
            className="w-full px-3 py-2 text-sm bg-surface-primary border border-border-primary rounded-lg text-text-primary outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)] focus:border-[rgb(var(--border-focus))] transition-colors"
          >
            <option value="">{t('classrooms.classwork.noTopic')}</option>
            {topics.map((t) => (
              <option key={t.topicId} value={t.topicId}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        {/* Due Date + Points — only for assignment/quiz */}
        {showPointsAndDue && (
          <div className="space-y-4 p-4 bg-surface-secondary/50 rounded-lg border border-border-secondary">
            <p className="text-xs font-medium text-text-tertiary uppercase tracking-wider">
              {form.type === 'quiz' ? t('classrooms.classwork.quizSettings') : t('classrooms.classwork.assignmentSettings')}
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="cw-due" className="block text-xs font-medium text-text-secondary mb-1.5">
                  {t('classrooms.classwork.dueDate')}
                </label>
                <input
                  id="cw-due"
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => updateField('dueDate', e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-surface-primary border border-border-primary rounded-lg text-text-primary outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)] focus:border-[rgb(var(--border-focus))] transition-colors"
                />
              </div>
              <div>
                <label htmlFor="cw-points" className="block text-xs font-medium text-text-secondary mb-1.5">
                  {t('classrooms.classwork.pointsPossible')}
                </label>
                <input
                  id="cw-points"
                  type="number"
                  min={0}
                  max={10000}
                  value={form.possiblePoints}
                  onChange={(e) => updateField('possiblePoints', e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="100"
                  className={`w-full px-3 py-2 text-sm bg-surface-primary border rounded-lg text-text-primary placeholder:text-text-tertiary outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)] focus:border-[rgb(var(--border-focus))] transition-colors ${errors.possiblePoints ? 'border-[rgb(var(--state-danger-border))]' : 'border-border-primary'}`}
                />
                {errors.possiblePoints && <p className="mt-1 text-xs text-[rgb(var(--state-danger-fg))]">{errors.possiblePoints}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Status toggle */}
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-2">{t('classrooms.classwork.visibility')}</label>
          <div className="flex gap-2">
            {(['draft', 'published'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => updateField('status', s)}
                className={`
                  inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg border transition-all
                  ${form.status === s
                    ? s === 'published'
                      ? 'border-[rgb(var(--state-success-border))] bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]  ring-1 ring-[rgb(var(--state-success-border)/0.35)]'
                      : 'border-amber-500 bg-[rgb(var(--state-warning-fg))]/10 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/20'
                    : 'border-border-primary bg-surface-primary text-text-secondary hover:bg-surface-secondary'
                  }
                `}
              >
                <div className={`w-1.5 h-1.5 rounded-full ${form.status === s ? (s === 'published' ? 'bg-[rgb(var(--state-success-fg))]' : 'bg-[rgb(var(--state-warning-fg))]') : 'bg-text-tertiary'}`} />
                {s === 'draft' ? t('classrooms.classwork.draft') : t('classrooms.classwork.published')}
              </button>
            ))}
          </div>
        </div>

      </div>

      {/* Unsaved-changes prompt, stacked over the drawer (nested dialog). */}
      <ConfirmationDialog
        open={showDiscardConfirm}
        onClose={() => setShowDiscardConfirm(false)}
        onConfirm={() => {
          setShowDiscardConfirm(false)
          onClose()
        }}
        title={t('classrooms.classwork.discardTitle')}
        description={t('classrooms.classwork.discardDescription')}
        confirmText={t('classrooms.actions.discard')}
        cancelText={t('classrooms.actions.keepEditing')}
        variant="destructive"
      />
    </Drawer>
  )
}
