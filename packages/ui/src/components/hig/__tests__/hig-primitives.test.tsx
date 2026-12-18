/**
 * Apple HIG phone primitives (#717 PR-A).
 *
 * Load-bearing behaviours:
 * - Rows are links when they have an href (client routing still intercepts),
 *   buttons with only onPress, and never nest a control inside the pressable.
 * - MobileCardRow has exactly three fields; MobileCardList covers loading,
 *   empty, error and "Show N more" paging.
 * - StatusChoice is a radiogroup whose selected segment never clears on a
 *   second tap, with arrow keys and disabled reasons.
 * - MobilePageFrame is phone-only chrome and leaves desktop untouched. A frame
 *   that declares `chrome` tells the shell its kind on a stack, and a root
 *   frame's trailing action goes into the shell header's slot.
 * - SearchBar debounces and holds back 1-character searches; FilterSheet
 *   applies once; PickerSheet picks and closes.
 * - Every label the primitives own comes from common.hig.* in en and ne.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setDesktop, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { Users } from 'lucide-react'
import { toast } from 'sonner'
import { i18n, initI18n } from '@edforge/i18n'
import { getPhoneChrome, setPhoneChromeSlot } from '@edforge/config/phone-chrome'
import { Checkbox, Input } from '../../forms'
import {
  AvatarStack,
  FilterSheet,
  FormSection,
  GroupedList,
  ListRow,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  OfflineBanner,
  PickerSheet,
  SearchBar,
  StatusChoice,
  StickySaveBar,
  TodayCard,
  showHigToast,
  type StatusChoiceOption,
} from '..'

vi.mock('sonner', () => {
  const fn = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() })
  return { toast: fn }
})

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => setPhone())

afterEach(async () => {
  resetViewport()
  vi.useRealTimers()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

describe('GroupedList + ListRow', () => {
  it('renders the header, footer and a link row with a chevron', () => {
    const onPress = vi.fn()
    render(
      <GroupedList header="This school" footer="Changes affect everyone at this school.">
        <ListRow title="Calendar and terms" value="2083 · Term 2" icon={Users} href="/settings/calendar" onPress={onPress} />
      </GroupedList>,
    )
    const section = screen.getByRole('region', { name: 'This school' })
    const link = within(section).getByRole('link', { name: /Calendar and terms/ })
    expect(link).toHaveAttribute('href', '/settings/calendar')
    fireEvent.click(link)
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Changes affect everyone at this school.')).toBeInTheDocument()
  })

  it('keeps a control outside the pressable element', () => {
    render(
      <GroupedList aria-label="Prefs">
        <ListRow title="Dark mode" onPress={vi.fn()} control={<Checkbox aria-label="Dark mode switch" />} />
      </GroupedList>,
    )
    expect(screen.queryByRole('button', { name: /Dark mode/ })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Dark mode switch' })).toBeInTheDocument()
  })

  it('shows the disabled reason and does not fire', () => {
    const onPress = vi.fn()
    render(
      <GroupedList aria-label="x">
        <ListRow title="Close the year" onPress={onPress} disabled disabledReason="Exams are still open" />
      </GroupedList>,
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Exams are still open')).toBeInTheDocument()
  })
})

describe('MobileCardRow + MobileCardList', () => {
  const rows = [
    { id: 'a', name: 'Student One', meta: 'Grade 5 · Roll 1', owed: '12,500' },
    { id: 'b', name: 'Student Two', meta: 'Grade 5 · Roll 2', owed: '0' },
  ]

  it('renders three fields per row and pushes on tap', () => {
    const onPress = vi.fn()
    render(
      <MobileCardList
        items={rows}
        getKey={(r) => r.id}
        state="ready"
        header="2 students"
        empty={{ title: 'No students' }}
        renderRow={(r) => <MobileCardRow title={r.name} meta={r.meta} trailing={r.owed} onPress={onPress} />}
      />,
    )
    const first = screen.getByRole('button', { name: /Student One/ })
    expect(first).toHaveTextContent('Grade 5 · Roll 1')
    expect(first).toHaveTextContent('12,500')
    fireEvent.click(first)
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('pages with "Show 25 more"', () => {
    const onLoadMore = vi.fn()
    render(
      <MobileCardList
        items={rows}
        getKey={(r) => r.id}
        state="ready"
        hasMore
        onLoadMore={onLoadMore}
        aria-label="Students"
        empty={{ title: 'No students' }}
        renderRow={(r) => <MobileCardRow title={r.name} />}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Show 25 more' }))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it('covers loading, empty and error', () => {
    const onRetry = vi.fn()
    const props = { items: [] as typeof rows, getKey: (r: (typeof rows)[number]) => r.id, renderRow: () => <MobileCardRow title="x" /> }
    const { rerender } = render(<MobileCardList {...props} state="loading" aria-label="Students" empty={{ title: 'No students' }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')

    rerender(<MobileCardList {...props} state="empty" empty={{ title: 'No students owe money', body: 'Everyone is paid up.' }} />)
    expect(screen.getByText('No students owe money')).toBeInTheDocument()

    rerender(<MobileCardList {...props} state="error" errorTitle="Could not load" onRetry={onRetry} empty={{ title: 'x' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('selects a row with a 44px checkbox outside the pressable', () => {
    const onSelectedChange = vi.fn()
    render(
      <GroupedList aria-label="x">
        <MobileCardRow title="Student One" selectable selectLabel="Select Student One" onSelectedChange={onSelectedChange} href="/s/1" />
      </GroupedList>,
    )
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Student One' }))
    expect(onSelectedChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole('link', { name: /Student One/ })).toHaveAttribute('href', '/s/1')
  })

  it('keeps an action button beside a row that still opens, never inside its link', () => {
    const onInvite = vi.fn()
    render(
      <GroupedList aria-label="x">
        <MobileCardRow title="Staff 01" meta="Teacher" href="/s/1" action={<button type="button" onClick={onInvite}>Invite</button>} />
      </GroupedList>,
    )
    const link = screen.getByRole('link', { name: /Staff 01/ })
    expect(link).toHaveAttribute('href', '/s/1')
    const invite = screen.getByRole('button', { name: 'Invite' })
    expect(link).not.toContainElement(invite)
    fireEvent.click(invite)
    expect(onInvite).toHaveBeenCalledTimes(1)
  })
})

describe('StatusChoice', () => {
  type S = 'present' | 'absent' | 'late'
  const options: StatusChoiceOption<S>[] = [
    { value: 'present', short: 'P', label: 'Present', tone: 'neutral' },
    { value: 'absent', short: 'A', label: 'Absent', tone: 'danger' },
    { value: 'late', short: 'L', label: 'Late', tone: 'warning', disabled: true, disabledReason: 'Marked in Class 5 B' },
  ]

  it('is a radiogroup; a tap sets, a second tap on the selected segment does nothing', () => {
    const onChange = vi.fn()
    render(<StatusChoice value="present" onChange={onChange} options={options} aria-label="Attendance for Student One" />)
    const group = screen.getByRole('radiogroup', { name: 'Attendance for Student One' })
    const present = within(group).getByRole('radio', { name: 'Present' })
    expect(present).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(present)
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(within(group).getByRole('radio', { name: 'Absent' }))
    expect(onChange).toHaveBeenCalledWith('absent')
  })

  it('skips disabled options with the arrow keys and names the reason', () => {
    const onChange = vi.fn()
    render(<StatusChoice value="absent" onChange={onChange} options={options} aria-label="Attendance" />)
    const absent = screen.getByRole('radio', { name: 'Absent' })
    expect(absent).toHaveAttribute('tabindex', '0')
    fireEvent.keyDown(absent, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith('present')
    expect(screen.getByRole('radio', { name: 'Late. Marked in Class 5 B' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('keeps a 44px tap area around each segment', () => {
    render(<StatusChoice value={null} onChange={vi.fn()} options={options} aria-label="Attendance" />)
    for (const radio of screen.getAllByRole('radio')) expect(radio.className).toContain('h-11')
  })
})

describe('AvatarStack + TodayCard', () => {
  it('shows faces and the remainder, named for screen readers', () => {
    render(<AvatarStack people={[{ name: 'Ann Bee' }, { name: 'Cal Dee' }, { name: 'Eve Fox' }]} max={2} total={41} label="41 students" />)
    const stack = screen.getByRole('img', { name: '41 students' })
    expect(stack).toHaveTextContent('+39')
    expect(stack.querySelector('[data-initials="AB"]')).not.toBeNull()
  })

  it('draws crayon faces in order on the page, ringed in the page colour', () => {
    render(<AvatarStack people={[{ name: 'Ann Bee' }, { name: 'Cal Dee' }, { name: 'Eve Fox' }]} max={2} total={34} on="page" tones={['violet', 'orange']} label="34 students" />)
    const stack = screen.getByRole('img', { name: '34 students' })
    const [first, second, more] = Array.from(stack.children)
    expect(first).toHaveTextContent('AB')
    expect(first.className).toContain('--crayon-violet-soft')
    expect(first.className).toContain('ring-[rgb(var(--background-primary))]')
    expect(second.className).toContain('--crayon-orange-soft')
    expect(second.className).toContain('phone-portrait:-ms-1')
    expect(more).toHaveTextContent('+32')
  })

  it('renders the headline and one primary action', () => {
    const onPress = vi.fn()
    render(
      <TodayCard
        pill="In 25 min · 10:00"
        eyebrow="Room 12"
        title="Class 5 A · Science"
        people={{ people: [{ name: 'Ann Bee' }], total: 41, label: '41 students', caption: '41 students' }}
        action={{ label: 'Take attendance', onPress }}
      />,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Class 5 A · Science' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Take attendance' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })
})

describe('MobilePageFrame', () => {
  it('draws phone chrome: back row, large title, sticky accessory, bottom bar', () => {
    render(
      <MobilePageFrame
        title="Class 5 A"
        subtitle="Sunday · Today"
        back={{ label: 'Classrooms', href: '/academics/classrooms' }}
        accessory={<Input aria-label="Search students" />}
        bottomBar={<div>bar</div>}
      >
        <p>content</p>
      </MobilePageFrame>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Class 5 A' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Classrooms' })).toHaveAttribute('href', '/academics/classrooms')
    expect(screen.getByLabelText('Search students')).toBeInTheDocument()
    expect(screen.getByText('bar')).toBeInTheDocument()
  })

  it('keeps a screen-reader title when the shell already names the screen', () => {
    render(
      <MobilePageFrame title="Students" titleDisplay="hidden">
        <p>list</p>
      </MobilePageFrame>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Students' })).toHaveClass('sr-only')
  })

  it('names a pushed screen with a hidden title in the bar from the first frame and keeps its subtitle (#1264)', () => {
    const { container } = render(
      <MobilePageFrame chrome="pushed" title="School day" titleDisplay="hidden" subtitle="2 shifts · 7 periods" back={{ label: 'Academics', href: '/academics' }}>
        <p>content</p>
      </MobilePageFrame>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'School day' })).toHaveClass('sr-only')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const bar = container.querySelector('[data-top-bar]')
    expect(bar).toHaveAttribute('data-titled', 'true')
    expect(bar?.querySelector('[data-bar-title]')).toHaveTextContent('School day')
    expect(bar?.querySelector('[data-bar-title]')).toHaveClass('opacity-100')
    expect(screen.getByText('2 shifts · 7 periods')).toBeInTheDocument()
  })

  it('a pushed record whose own head is the title: no frame h1, and the bar waits until the head is under it', () => {
    const { container } = render(
      <MobilePageFrame chrome="pushed" title="Aarav Sharma" titleDisplay="content" back={{ label: 'Students', href: '/students' }}>
        <h1>Aarav Sharma</h1>
      </MobilePageFrame>,
    )
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveClass('sr-only')
    expect(container.querySelector('[data-top-bar]')).toHaveAttribute('data-titled', 'false')
    // The head starts right under the bar, as the review's .rec does: no extra 12 on top.
    expect(screen.getByRole('heading', { level: 1 }).parentElement).toHaveClass('pt-0')
  })

  it('lays the bar out as a grid so a long title moves over rather than truncating the back label (#1264)', () => {
    const { container } = render(
      <MobilePageFrame chrome="pushed" title="Whole-school timetable" titleDisplay="hidden" back={{ label: 'Academics', href: '/academics' }}>
        <p>content</p>
      </MobilePageFrame>,
    )
    const row = container.querySelector('[data-top-bar] > div')
    expect(row).toHaveClass('grid', 'grid-cols-[minmax(max-content,1fr)_minmax(0,max-content)_minmax(max-content,1fr)]')
    expect(screen.getByRole('link', { name: 'Academics' })).toHaveClass('max-w-[40vw]')
    const title = row?.querySelector('[data-bar-title]')
    expect(title).toHaveClass('min-w-0', 'truncate')
    expect(title?.className).not.toMatch(/inset-x-/)
  })

  it('leaves tablet and desktop untouched', () => {
    setDesktop()
    render(
      <MobilePageFrame title="Class 5 A" desktopHeader={<header>desktop header</header>} back={{ label: 'Classrooms', href: '/x' }}>
        <p>content</p>
      </MobilePageFrame>,
    )
    expect(screen.getByText('desktop header')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Classrooms' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('shows skeletons while loading and a retry on error', () => {
    const onRetry = vi.fn()
    const { rerender } = render(
      <MobilePageFrame title="Students" state="loading">
        <p>list</p>
      </MobilePageFrame>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByText('list')).not.toBeInTheDocument()
    rerender(
      <MobilePageFrame title="Students" state="error" onRetry={onRetry}>
        <p>list</p>
      </MobilePageFrame>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('upright, a pushed screen still loading its record shows its bar and a title placeholder (SH-5)', () => {
    render(
      <MobilePageFrame chrome="pushed" title="" back={{ label: 'Classes', onPress: vi.fn() }} state="loading">
        {null}
      </MobilePageFrame>,
    )
    expect(screen.getByRole('button', { name: 'Classes' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 }).querySelector('[data-title-placeholder]')).not.toBeNull()
  })

  it('upright, marks its bottom bar for the toaster to clear (SH-6); on its side it does not', () => {
    const { unmount } = render(
      <MobilePageFrame title="Attendance" bottomBar={<div>Save bar</div>}>
        <p>content</p>
      </MobilePageFrame>,
    )
    expect(screen.getByText('Save bar').parentElement).toHaveAttribute('data-bottom-bar')
    unmount()
    setLandscapePhone()
    render(
      <MobilePageFrame title="Attendance" bottomBar={<div>Save bar</div>}>
        <p>content</p>
      </MobilePageFrame>,
    )
    expect(screen.getByText('Save bar').parentElement).not.toHaveAttribute('data-bottom-bar')
  })
})

describe('MobilePageFrame chrome (#717 plan §1.3)', () => {
  afterEach(() => act(() => setPhoneChromeSlot(null)))

  it('tells the shell nothing without chrome, so existing pages keep today’s header and tabs', () => {
    render(
      <MobilePageFrame title="Payments" bottomBar={<div>bar</div>}>
        <p>list</p>
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toBeNull()
  })

  it('publishes on a stack: a nested frame wins while mounted, then the one under it comes back', () => {
    const nested = (
      <MobilePageFrame chrome="pushed" title="Take attendance" back={{ label: 'Class 5 A', href: '/c' }} bottomBar={<div>save</div>}>
        <p>roll</p>
      </MobilePageFrame>
    )
    const { rerender, unmount } = render(
      <MobilePageFrame chrome="root" title="Finance">
        <p>overview</p>
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toEqual({ chrome: 'root', title: 'Finance', hideTabBar: false })

    rerender(
      <MobilePageFrame chrome="root" title="Finance">
        {nested}
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', title: 'Take attendance', hideTabBar: true })

    rerender(
      <MobilePageFrame chrome="root" title="Finance overview">
        {nested}
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', title: 'Take attendance' })

    rerender(
      <MobilePageFrame chrome="root" title="Finance overview">
        <p>overview</p>
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Finance overview' })

    unmount()
    expect(getPhoneChrome()).toBeNull()
  })

  it('hideTabBar can be set either way, and a frame that only sets it keeps the shell header', () => {
    const { rerender } = render(
      <MobilePageFrame chrome="pushed" title="Staff" hideTabBar={false} bottomBar={<div>bar</div>}>
        <p>list</p>
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toMatchObject({ hideTabBar: false })
    rerender(
      <MobilePageFrame title="Staff" hideTabBar>
        <p>list</p>
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toEqual({ chrome: undefined, title: 'Staff', hideTabBar: true })
  })

  it('an upright root screen draws no bar, title or trailing action: the shell title stands alone (#756 §5)', () => {
    const slot = document.createElement('span')
    document.body.appendChild(slot)
    act(() => setPhoneChromeSlot(slot))
    const { container, rerender } = render(
      <MobilePageFrame chrome="root" title="Finance" trailing={<button type="button">Take a payment</button>}>
        <p>overview</p>
      </MobilePageFrame>,
    )
    expect(screen.queryByRole('button', { name: 'Take a payment' })).toBeNull()
    expect(container.querySelector('h1')).toBeNull()
    expect(screen.getByText('overview')).toBeInTheDocument()

    act(() => setPhoneChromeSlot(null))
    rerender(
      <MobilePageFrame chrome="root" title="Finance" trailing={<button type="button">Take a payment</button>}>
        <p>overview</p>
      </MobilePageFrame>,
    )
    expect(screen.queryByRole('button', { name: 'Take a payment' })).toBeNull()
    expect(container.querySelector('h1')).toBeNull()
    slot.remove()
  })

  it('on its side, a root screen puts its trailing action in the shell header, or keeps it with an sr-only h1 when there is none', () => {
    setLandscapePhone()
    const slot = document.createElement('span')
    document.body.appendChild(slot)
    act(() => setPhoneChromeSlot(slot))
    const { container } = render(
      <MobilePageFrame chrome="root" title="Finance" trailing={<button type="button">Take a payment</button>}>
        <p>overview</p>
      </MobilePageFrame>,
    )
    expect(within(slot).getByRole('button', { name: 'Take a payment' })).toBeInTheDocument()
    expect(container.querySelector('h1')).toBeNull()

    act(() => setPhoneChromeSlot(null))
    expect(within(slot).queryByRole('button')).toBeNull()
    expect(within(container).getByRole('heading', { level: 1, name: 'Finance' })).toHaveClass('sr-only')
    expect(within(container).getByRole('button', { name: 'Take a payment' })).toBeInTheDocument()
    slot.remove()
  })

  it('back.chevron false draws a plain Cancel, a 36px pill reaching 44px with the same href and onPress', () => {
    const onPress = vi.fn()
    const { rerender } = render(
      <MobilePageFrame chrome="pushed" title="Record leave" back={{ label: 'Cancel', href: '/people/leave', chevron: false }}>
        <p>form</p>
      </MobilePageFrame>,
    )
    const link = screen.getByRole('link', { name: 'Cancel' })
    expect(link).toHaveAttribute('href', '/people/leave')
    expect(link.querySelector('svg')).toBeNull()
    expect(link).toHaveClass('h-9', 'min-w-9', 'after:-inset-[5px]')
    rerender(
      <MobilePageFrame chrome="pushed" title="Record leave" back={{ label: 'Cancel', onPress, chevron: false }}>
        <p>form</p>
      </MobilePageFrame>,
    )
    const button = screen.getByRole('button', { name: 'Cancel' })
    expect(button.querySelector('svg')).toBeNull()
    fireEvent.click(button)
    expect(onPress).toHaveBeenCalledTimes(1)
    rerender(
      <MobilePageFrame chrome="pushed" title="Students" back={{ label: 'Students', href: '/s' }}>
        <p>list</p>
      </MobilePageFrame>,
    )
    expect(screen.getByRole('link', { name: 'Students' }).querySelector('svg')).not.toBeNull()
  })

  it('leading sits beside the large title, before it, and a root screen ignores it', () => {
    const { container, rerender } = render(
      <MobilePageFrame chrome="pushed" title="Anisha Gurung" back={{ label: 'Staff', href: '/people/staff' }} leading={<span data-testid="avatar">AG</span>}>
        <p>record</p>
      </MobilePageFrame>,
    )
    const avatar = screen.getByTestId('avatar')
    const title = screen.getByRole('heading', { level: 1, name: 'Anisha Gurung' })
    expect(avatar.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(avatar.parentElement?.parentElement).toBe(title.parentElement?.parentElement)
    expect(screen.getByRole('link', { name: 'Staff' })).toBeInTheDocument()
    rerender(
      <MobilePageFrame chrome="root" title="People" leading={<span data-testid="avatar">AG</span>}>
        <p>overview</p>
      </MobilePageFrame>,
    )
    expect(within(container).queryByTestId('avatar')).toBeNull()
  })

  it('publishes nothing on tablet and desktop', () => {
    setDesktop()
    render(
      <MobilePageFrame chrome="pushed" title="Payments">
        <p>list</p>
      </MobilePageFrame>,
    )
    expect(getPhoneChrome()).toBeNull()
  })
})

describe('TodayCard', () => {
  it('is the light moment card (K-3): the area’s soft surface, its ink on the headline, a tint action', () => {
    render(<TodayCard area="academics" icon={Users} eyebrow="Now · attendance" title="38 of 41 classes marked" action={{ label: 'See the 3 classes', href: '/x' }} />)
    const heading = screen.getByRole('heading', { level: 2, name: '38 of 41 classes marked' })
    expect(heading).toHaveClass('text-[rgb(var(--area-academics-ink))]')
    const card = heading.closest('section')!
    expect(card).toHaveClass('bg-[rgb(var(--area-academics-soft))]')
    expect(card.className).not.toMatch(/today-(from|to|ink)/)
    expect(screen.getByRole('link', { name: 'See the 3 classes' })).toHaveClass('bg-[rgb(var(--tint))]', 'text-[rgb(var(--on-tint))]')
  })

  it('keeps within half the screen on a phone on its side (TD-12)', () => {
    render(<TodayCard title="Class 5 A" visual={<span>ring</span>}>chart</TodayCard>)
    const card = screen.getByRole('heading', { name: 'Class 5 A' }).closest('section')!
    expect(card).toHaveClass('phone-landscape:max-h-[50dvh]', 'phone-landscape:flex-row')
    expect(screen.getByText('chart')).toHaveClass('phone-landscape:hidden')
  })
})

describe('SearchBar', () => {
  it('debounces, holds back one-character searches, and clears at once', () => {
    vi.useFakeTimers()
    const onChange = vi.fn()
    render(<SearchBar value="" onChange={onChange} placeholder="Search by name or roll number" />)
    const input = screen.getByRole('searchbox', { name: 'Search by name or roll number' })

    fireEvent.change(input, { target: { value: 'a' } })
    act(() => void vi.advanceTimersByTime(500))
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.change(input, { target: { value: 'aa ' } })
    act(() => void vi.advanceTimersByTime(299))
    expect(onChange).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(onChange).toHaveBeenLastCalledWith('aa')

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(onChange).toHaveBeenLastCalledWith('')
  })

  it('is the search field alone: the filter button lives in the ListToolbar', () => {
    render(<SearchBar value="" onChange={vi.fn()} placeholder="Search" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('FilterSheet + PickerSheet', () => {
  const sections = [
    { id: 'show', label: 'Show', type: 'single' as const, options: [{ value: 'owes', label: 'Owes money' }, { value: 'all', label: 'Everyone' }] },
    { id: 'grade', label: 'Grade', type: 'multi' as const, options: [{ value: '5', label: 'Grade 5' }, { value: '6', label: 'Grade 6' }] },
  ]

  it('keeps a draft and applies the whole thing once', () => {
    const onApply = vi.fn()
    const onClose = vi.fn()
    render(<FilterSheet open onClose={onClose} sections={sections} value={{ show: 'owes' }} onApply={onApply} resultCount={42} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Everyone' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Grade 5' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Grade 6' }))
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Show 42 results' }))
    expect(onApply).toHaveBeenCalledTimes(1)
    expect(onApply).toHaveBeenCalledWith({ show: 'all', grade: ['5', '6'] })
    expect(onClose).toHaveBeenCalled()
  })

  it('picks one option and closes', () => {
    const onSelect = vi.fn()
    const onClose = vi.fn()
    render(
      <PickerSheet
        open
        onClose={onClose}
        title="Paper"
        value="science"
        onSelect={onSelect}
        options={[{ value: 'science', label: 'Science (theory)' }, { value: 'maths', label: 'Maths' }]}
      />,
    )
    expect(screen.getByRole('radio', { name: 'Science (theory)' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Maths' }))
    expect(onSelect).toHaveBeenCalledWith('maths')
    expect(onClose).toHaveBeenCalled()
  })

  it('shows a disabled option, announces it, and does not pick it', () => {
    const onSelect = vi.fn()
    const onClose = vi.fn()
    render(
      <PickerSheet
        open
        onClose={onClose}
        title="Currency"
        value="EUR"
        onSelect={onSelect}
        options={[
          { value: 'NPR', label: 'Nepalese rupee' },
          { value: 'EUR', label: 'EUR', description: 'No longer offered', disabled: true },
        ]}
      />,
    )
    const saved = screen.getByRole('radio', { name: /EUR/ })
    expect(saved).toHaveAttribute('aria-disabled', 'true')
    expect(saved).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Nepalese rupee' })).not.toHaveAttribute('aria-disabled')
    fireEvent.click(saved)
    expect(onSelect).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('adds a search field to long lists', () => {
    const options = Array.from({ length: 13 }, (_, i) => ({ value: String(i), label: `Class ${i + 1}` }))
    render(<PickerSheet open onClose={vi.fn()} title="Class" value={null} onSelect={vi.fn()} options={options} searchPlaceholder="Find a class" />)
    expect(screen.getByRole('searchbox', { name: 'Find a class' })).toBeInTheDocument()
  })
})

describe('FormSection + StickySaveBar', () => {
  it('shows a section error as an alert', () => {
    render(
      <FormSection title="Payment" error="The bank reference is already used.">
        <Input aria-label="Amount" />
      </FormSection>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('The bank reference is already used.')
    expect(screen.getByRole('region', { name: 'Payment' })).toBeInTheDocument()
  })

  it('pins a summary, a status and one primary action', () => {
    const onPress = vi.fn()
    render(<StickySaveBar summary="38 present · 2 absent · 1 late" status="Not saved yet" statusTone="warning" primary={{ label: 'Save attendance', onPress }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Not saved yet')
    fireEvent.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(onPress).toHaveBeenCalled()
  })

  it('hides an edit form bar until something changed', () => {
    const { rerender } = render(<StickySaveBar show="dirty" dirty={false} primary={{ label: 'Save' }} />)
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    rerender(<StickySaveBar show="dirty" dirty primary={{ label: 'Save' }} />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('is frosted glass with the summary beside the button; inline keeps the summary from wrapping above it (FS-8)', () => {
    const { container, rerender } = render(<StickySaveBar summary="3 changes" primary={{ label: 'Save' }} />)
    const bar = () => container.querySelector('[data-save-bar]') as HTMLElement
    expect(bar().className).toContain('ef-glass')
    expect(bar().className).toContain('flex-wrap')
    const [summary, actions] = Array.from(bar().children) as HTMLElement[]
    expect(summary.className).toContain('flex-1')
    expect(actions.className).toContain('flex-none')
    rerender(<StickySaveBar layout="inline" summary="3 changes" primary={{ label: 'Save' }} />)
    expect((bar().firstElementChild as HTMLElement).className).toContain('md:basis-0')
  })
})

describe('feedback', () => {
  it('offers Undo on a toast', () => {
    const onUndo = vi.fn()
    showHigToast({ message: 'Marked absent', onUndo })
    const [message, opts] = vi.mocked(toast.success).mock.calls.at(-1) as [string, { action: { label: string; onClick: () => void }; duration: number }]
    expect(message).toBe('Marked absent')
    expect(opts.action.label).toBe('Undo')
    expect(opts.duration).toBe(6000)
    opts.action.onClick()
    expect(onUndo).toHaveBeenCalled()
  })

  it('shows the offline banner only while offline', () => {
    const spy = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    const { unmount } = render(<OfflineBanner />)
    expect(screen.getByRole('status')).toHaveTextContent('No internet. Your work is kept on this phone.')
    unmount()
    spy.mockReturnValue(true)
    render(<OfflineBanner />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    spy.mockRestore()
  })
})

describe('Nepali', () => {
  it('reads every primitive label from common.hig in ne', async () => {
    await i18n.changeLanguage('ne')
    render(
      <>
        <SearchBar value="क" onChange={vi.fn()} placeholder="खोज्नुहोस्" />
        <MobileCardList
          items={[{ id: '1' }]}
          getKey={(r) => r.id}
          state="ready"
          hasMore
          onLoadMore={vi.fn()}
          aria-label="विद्यार्थी"
          empty={{ title: 'x' }}
          renderRow={() => <MobileCardRow title="विद्यार्थी" />}
        />
      </>,
    )
    expect(screen.getByRole('button', { name: 'खोज खाली गर्नुहोस्' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'थप २५ देखाउनुहोस्' })).toBeInTheDocument()
  })
})
