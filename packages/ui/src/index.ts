/**
 * @edforge/ui
 *
 * Shared UI component library for the EdForge EMIS platform.
 * Built with React, Tailwind CSS, and class-variance-authority.
 */

// Utilities
export { cn, focusRing, focusRingInset } from './utils'

// Components
export { Button, buttonVariants, type ButtonProps } from './components/Button'
export { IconButton, type IconButtonProps } from './components/IconButton'
export {
  FileMark,
  PdfAction,
  type FileMarkKind,
  type PdfActionTone,
  type FileMarkProps,
  type FileMarkState,
  type PdfActionProps,
} from './components/PdfAction'
export * from './components/import-kit'
export * from './components/stream-kit'
export {
  Card,
  CardHeader,
  CardContent,
  CardFooter,
  type CardProps,
  type CardHeaderProps,
  type CardContentProps,
  type CardFooterProps,
} from './components/Card'
export {
  Avatar,
  AvatarGroup,
  avatarVariants,
  type AvatarProps,
  type AvatarGroupProps,
} from './components/Avatar'
export { Monogram, initialsOf, type MonogramProps } from './components/Monogram'
export {
  IdentityCell,
  type IdentityCellProps,
} from './components/IdentityCell'
export {
  Skeleton,
  SkeletonStatus,
  SkeletonAvatar,
  SkeletonTitle,
  SkeletonFigure,
  SkeletonRow,
  SkeletonRows,
  SkeletonLine,
} from './components/Skeleton'
export { Tooltip } from './components/Tooltip'
export { FieldLockTooltip, type FieldLockTooltipProps } from './components/FieldLockTooltip'
export { FieldLockIcon, type FieldLockIconProps } from './components/FieldLockIcon'
export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableRow,
  TableHead,
  TableCell,
} from './components/Table'
export { Dropdown, type DropdownOption } from './components/Dropdown'
export {
  StatusBadge,
  statusBadgeVariants,
  type StatusBadgeProps,
  type StatusTone,
} from './components/StatusBadge'
export { Container, containerVariants, type ContainerProps } from './components/layout/Container'
export { Inline, inlineVariants, type InlineProps } from './components/layout/Inline'
export { PageShell, pageShellVariants, type PageShellProps } from './components/layout/PageShell'
export {
  PageHeader,
  type PageHeaderProps,
  type PageHeaderAction,
  type PageHeaderTitledProps,
  type PageHeaderPagebarProps,
  type PageHeaderGreetingProps,
} from './components/layout/PageHeader'
export {
  ContextBar,
  ContextBarSep,
  ContextBarYear,
  type ContextBarProps,
} from './components/layout/ContextBar'
export { SectionCard, type SectionCardProps } from './components/layout/SectionCard'
export { Stack, stackVariants, type StackProps } from './components/layout/Stack'
export { Heading, headingVariants, type HeadingProps } from './components/typography/Heading'
export { Text, textVariants, type TextProps } from './components/typography/Text'
export {
  Field,
  FormField,
  Checkbox,
  CheckboxField,
  Combobox,
  GradeRangeField,
  Input,
  RadioGroup,
  RadioGroupField,
  Select,
  Switch,
  SwitchField,
  Textarea,
  checkboxBoxVariants,
  comboboxInputVariants,
  comboboxShellVariants,
  inputElementVariants,
  inputShellVariants,
  selectButtonVariants,
  textareaVariants,
  useFieldContext,
  type CheckboxFieldProps,
  type CheckboxProps,
  type ComboboxProps,
  type FieldContextValue,
  type FieldProps,
  type GradeRangeFieldProps,
  type InputProps,
  type RadioGroupFieldProps,
  type RadioGroupProps,
  type RadioOption,
  type SelectOption,
  type SelectProps,
  type SwitchFieldProps,
  type SwitchProps,
  type TextareaProps,
} from './components/forms'
export {
  EmptyState,
  EmptyLine,
  EmptyListShape,
  ErrorState,
  RouteError,
  NoAccess,
  InlineAlert,
  LoadingState,
  Loaded,
  LOADING_DELAY_MS,
  type EmptyStateProps,
  type EmptyLineProps,
  type EmptyListShapeProps,
  type ErrorStateProps,
  type RouteErrorProps,
  type NoAccessProps,
  type InlineAlertProps,
  type InlineAlertVariant,
  type LoadingStateProps,
} from './components/states'
export { Tabs, SegmentedControl, type TabItem, type TabsProps } from './components/Tabs'

// The table kit (FS-13, R-48): one DataTable for every list, filled by a table sheet (DT-6)
export * from './components/table'

// TanStack Data Table (LegacyDataTable until it goes, FS-21)
export {
  LegacyDataTable,
  LegacyDataTable as TanstackDataTable,
  DataTableColumnHeader,
  DataTablePagination,
  DataTableToolbar,
  ToolbarSearch,
  type ToolbarSearchProps,
  DataTableFacetedFilter,
  FilterSelect,
  type FilterSelectProps,
  type FilterSelectOption,
  DataTableViewOptions,
  DataTableRowActions,
  DataTableSkeleton,
  DataTableSkeleton as TanstackDataTableSkeleton,
  DataTableEmpty,
  DataTableDensityToggle,
  DataTableExport,
  TablePresetTabs,
  TableBulkBar,
  DataTableMoreFilters,
  type TablePreset,
  type TablePresetTabsProps,
  type TableBulkBarProps,
  type DataTableMoreFiltersProps,
  DEFAULT_DATA_TABLE_LABELS,
  resolveDataTableLabels,
  useDataTable,
  readPersistedTableState,
  usePersistTableState,
  clearPersistedTableState,
  useServerSearch,
  normalizeServerSearch,
  lastPagePartial,
  SERVER_SEARCH_DEBOUNCE_MS,
  SERVER_SEARCH_MIN_CHARS,
  type ServerSearch,
  RowLink,
  ROW_LINK_ROW,
  ROW_LINK_CONTROL,
  searchHref,
  isModifiedClick,
  type RowLinkProps,
  LIST_PAGE_SIZES,
  LIST_DEFAULT_PAGE_SIZE,
  TABLET_HIDDEN,
  visibleFields,
  fieldColumns,
  cardSlots,
  cardRow,
  listSpecProblems,
  type ListSpec,
  type FieldSpec,
  type FieldColumn,
  type FieldPriority,
  type CardSlot,
  type CardSlots,
  type ListLayout,
  type ListSort,
  LIST_URL_KEYS,
  parseListSearch,
  listSearch,
  listQueryKey,
  parseListSort,
  listSortParam,
  useListUrlState,
  type ListQuery,
  type ListUrlOptions,
  type ListSearch,
  type ListPatch,
  type ListUrlState,
  useListSelection,
  useSelectionLabels,
  type ListSelection,
  type ListSelectionScope,
  type PageSelectionState,
  type SelectionCheckboxLabels,
  type UseListSelectionOptions,
  type SelectColumnLabels,
  ListState,
  listStateOf,
  type ListStateProps,
  type ListStateKind,
  type ListStateInput,
  anySignal,
  type ServerSearchOptions,
  createColumnHelper,
  createSelectColumn,
  createExpandColumn,
  createActionsColumn,
  type DataTableProps,
  type DataTableProps as TanstackDataTableProps,
  type DataTableEmptyStateConfig,
  type DataTableColumnMeta,
  type DataTableDensity,
  type DataTableExportOptions,
  type DataTableExportFormat,
  type DataTableLabels,
  type DataTableLabelsInput,
  type FacetedFilterOption,
  type FacetedFilterConfig,
  type BulkAction,
  type RowAction,
  type PaginationConfig,
  type ServerPaginationConfig,
  type ColumnDef,
  type Row,
  type CellContext,
  type HeaderContext,
} from './components/data-table'
export {
  Modal,
  ModalFooter,
  type ModalProps,
  type ModalFooterProps,
  type ModalPresentation,
} from './components/Modal'
export {
  Drawer,
  DrawerFooter,
  type DrawerProps,
  type DrawerFooterProps,
  type DrawerPresentation,
} from './components/Drawer'
export {
  Sheet,
  useInSheet,
  useSheetNavigation,
  type SheetProps,
  type SheetHeight,
  type SheetAppearance,
  type SheetNavigation,
} from './components/Sheet'

// i18n
export { LanguageSwitcher } from './components/LanguageSwitcher'

// Date
export { DateDisplay } from './components/DateDisplay'
export { BsDatePicker, DateInput } from './components/BsDatePicker'
export { bsYearsBefore, parseBsTypedDate } from './components/bs-typed-date'
export type { BsTypedDate, BsTypedDateError } from './components/bs-typed-date'
export { SchoolDate } from './components/SchoolDate'

// Calendar kit (#717 CAL-0, CK-03a): month, agenda, day pills, periods, week, exam routine,
// and the calendar app's shell, toolbar, mini month, layers, month view and event chip
export {
  CalendarMonth,
  CalendarShell,
  CalendarToolbar,
  MiniMonth,
  LayerList,
  CalendarKey,
  markOf,
  MARK_PRIORITY,
  MARK_LABELS,
  MonthView,
  EventChip,
  CALENDAR_ROLE_CLASSES,
  CALENDAR_PROVISIONAL_CLASSES,
  WeekView,
  DayView,
  YearView,
  KeyboardHelp,
  useCalendarKeyboard,
  isTypingTarget,
  PEEK_DELAY,
  AgendaList,
  DayPills,
  PeriodList,
  CalendarWeekGrid,
  RoutineMatrix,
  SchedulePreview,
  type CalendarMonthProps,
  type CalendarDayMarks,
  type CalendarTermBand,
  type AgendaListProps,
  type AgendaItem,
  type AgendaKind,
  type DayPillsProps,
  type DayPill,
  type PeriodListProps,
  type CalendarWeekGridProps,
  type WeekGridDay as CalendarWeekGridDay,
  type WeekGridNow as CalendarWeekGridNow,
  type RoutineMatrixProps,
  type SchedulePreviewProps,
  type ScheduleItem,
  type ScheduleDay,
  type RoutineColumn,
  type RoutineDay,
  type RoutinePaper,
  type CalendarShellProps,
  type CalendarPhoneView,
  type CalendarToolbarProps,
  type MiniMonthProps,
  type LayerListProps,
  type CalendarLayer,
  type CalendarKeyProps,
  type CalendarKeyItem,
  type CalendarMark,
  type CalendarDayInput,
  type DayMark,
  type MonthViewProps,
  type EventChipProps,
  type CalendarEvent,
  type CalendarRole,
  type CalendarView,
  type WeekViewProps,
  type DayViewProps,
  type YearViewProps,
  type YearMonthInfo,
  type YearDayMarks,
  type KeyboardHelpProps,
  type CalendarKeyboardHandlers,
  CalendarGrid,
  type CalendarGridProps,
  type GridMark,
  type HeatState,
} from './components/calendar'

// Scheduling: the bell ribbon (SET-A6)
export * from './components/scheduling'

// Portal Primitives
export { ContentSection, type ContentSectionProps } from './components/ContentSection'
export { DashedDivider, type DashedDividerProps } from './components/DashedDivider'
export { StatusWord, type StatusWordProps, type StatusWordTone } from './components/StatusWord'
export { StatStrip, type StatStripProps, type StatStripItem } from './components/StatStrip'
export {
  StatBand,
  type StatBandProps,
  type StatMetric,
  type StatBandState,
  type StatBandPillTone,
  type IconName,
} from './components/StatBand'
export { Ring, type RingProps } from './components/Ring'
export { GpaRing, type GpaRingProps, type GpaRingSize } from './components/GpaRing'
export { CategoryBar, type CategoryBarProps } from './components/CategoryBar'
export { CourseCard, type CourseCardProps, type CourseCardCategory } from './components/CourseCard'
export {
  AttendanceMonthHeat,
  gregorianMonthCells,
  heatStateOf,
  type AttendanceMonthHeatProps,
  type HeatmapDay,
  type HeatmapStatus,
} from './components/calendar/AttendanceMonthHeat'
export type { TimetableSlot, TimetableClassBlock } from './components/timetable-types'
export { FilterTabs, type FilterTabsProps, type FilterTab } from './components/FilterTabs'
export {
  GuidedFormLayout,
  FormStep,
  CheckList,
  ErrorSummary,
  focusFieldById,
  OptionCardGroup,
  ChipMultiSelect,
  SummaryRail,
  SummaryRecord,
  ChangeDiff,
  GUIDED_ACCENT,
  type GuidedAccent,
  type GuidedFormLayoutProps,
  type FormStepProps,
  type FormStepState,
  type CheckListProps,
  type CheckItem,
  type CheckStatus,
  type ErrorSummaryProps,
  type ErrorSummaryItem,
  type OptionCardGroupProps,
  type OptionCard,
  type ChipMultiSelectProps,
  type ChipOption,
  type SummaryRailProps,
  type SummaryRecordProps,
  type ChangeDiffProps,
  type ChangeRow,
  LockedValue,
  type LockedValueProps,
  WeekGrid,
  type WeekGridProps,
  type WeekGridLabels,
  type WeekGridDay,
  type WeekGridPeriod,
  type WeekCell,
  type WeekBusyCell,
} from './components/guided-form'

// V2 Components
export { StatCard, type StatCardProps } from './components/StatCard'
export { AnimatedProgressBar, type AnimatedProgressBarProps } from './components/AnimatedProgressBar'
export { WidgetErrorBoundaryV2 } from './components/SectionErrorBoundary'
export { V2AlertItem, type V2AlertItemProps } from './components/V2AlertItem'

// Dashboard recipes (⑤ WidgetCard — ④ AlertLane retired in favor of the
// Header Zone AttentionCorner; DashboardLayout deleted with it)
export {
  WidgetCard,
  WidgetGrid,
  type WidgetCardProps,
  type WidgetSpan,
  type WidgetState,
} from './components/dashboard'

// V2 Hooks
export { useCountUp, parseFormattedValue, formatAnimatedValue } from './hooks/useCountUp'
export { useV2ChartColors } from './hooks/useV2ChartColors'
export { useMediaQuery } from './hooks/useMediaQuery'
export { useBreakpoint, useIsPhone, useIsPhonePortrait, type Breakpoint } from './hooks/useBreakpoint'
export {
  useShellScroll,
  useShellScrollOwner,
  useShellScrollPart,
  shellScroll,
  type ShellScrollState,
  type ShellScrollPart,
  type ShellLook,
} from './hooks/useShellScroll'
export {
  useInView,
  useConstrainedNetwork,
  isConstrainedNetwork,
  useOnlineStatus,
  useKeyboardOpen,
  isKeyboardOpen,
  KEYBOARD_THRESHOLD_PX,
} from './hooks/useDeviceSignals'
export { useSheetHistory } from './hooks/useSheetHistory'

// V2 Shared Components
export {
  AttendanceDonutRing,
  type AttendanceDonutRingProps,
} from './components/AttendanceDonutRing'
export {
  AttendanceTrend,
  type AttendanceTrendProps,
  type AttendanceTrendDirection,
} from './components/AttendanceTrend'

// Header Zone (⑧ AttentionCorner · ⑨ SelectionContextBar)
export {
  AttentionCorner,
  AttentionCornerPill,
  AttentionCornerShade,
  SelectionContextBar,
  DEFAULT_ATTENTION_LABELS,
  DEFAULT_SELECTION_LABELS,
  type AttentionCornerProps,
  type AttentionCornerPillProps,
  type AttentionCornerLabels,
  type Signal,
  type SignalSeverity,
  type SelectionContextBarProps,
  type SelectionContextBarLabels,
  type SelectionContextBarVariant,
  type SelectionAction,
} from './components/header-zone'

// Page kit: hero band, month strip, pill filters, quick look, backend-pending
export * from './components/page-kit'

// Apple HIG phone primitives (#717 PR-A): page frame, grouped lists, card rows,
// search and filter sheets, forms and save bar, status choice, Today card.
export * from './components/hig'

// FR-1..FR-3 (FS-12): how fresh a block's figures are, and a save waiting in place.
export * from './components/fresh'
export type { StatusTone as HigStatusTone } from './components/hig/tones'

// Attendance by faces (RollCall RC-1..RC-8)
export * from './components/attendance'

// Hooks
export { useFocusTrap } from './hooks/useFocusTrap'
export { clearSignalAcks, useSignalAcks } from './hooks/useSignalAcks'

// MFE infrastructure
export {
  MfeNotFoundBoundary,
  type MfeNotFoundBoundaryProps,
} from './components/MfeNotFoundBoundary'

// Presence
export {
  PresenceDot,
  ONLINE_WINDOW_MS,
  isPresenceOnline,
  presenceBandOf,
  type PresenceBand,
  type PresenceDotProps,
  type PresenceSummaryItem,
} from './components/PresenceDot'

// Two-person request (owner's decision, 17 Dec): one proposes, another decides
export * from './components/two-person-request'
// School paper (SP-1..SP-6): what a school hands out, in the school's brand
export * from './components/school-paper'
