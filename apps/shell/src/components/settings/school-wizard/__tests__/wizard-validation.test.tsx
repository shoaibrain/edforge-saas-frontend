/**
 * SS7 wizard rules: the Government school ID is exactly 9 digits and required
 * only where the archetype matrix says so; the create payload carries no
 * school-level time zone or locale (DR-003); the copy names no regulator or
 * data standard (DR-024); every `wizard.*` key exists in English and Nepali.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { render, cleanup, act } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, initI18n } from '@edforge/i18n'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { fieldRequirement } from '@edforge/archetype'
import { COUNTRY_REGISTRY } from '@aibrains/shared-types'
import type { WizardStep, WizardStepProps } from '@edforge/wizard'

const mocks = vi.hoisted(() => ({
  archetype: 'GENERIC' as string | null,
  wizardProps: null as null | {
    steps: WizardStep[]
    initialData: Record<string, unknown>
    onSubmit: (data: Record<string, unknown>) => Promise<unknown>
    header: ReactNode
    submitText: string
  },
  createSchool: vi.fn(),
  updateSchool: vi.fn(),
  patchSchoolGradeLevels: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

vi.mock('@/lib/shell-context', () => ({
  useTenant: () => ({ archetype: mocks.archetype }),
  useShell: () => ({
    resolvedSettings: { calendarSystem: 'bikram_sambat', timezone: 'Asia/Kathmandu', locale: 'ne-NP' },
    workspaceConfirmedAt: null,
  }),
}))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (select: (s: { user: { tenantId: string } }) => unknown) => select({ user: { tenantId: 'tenant-test' } }),
}))
vi.mock('@/services/tenant.service', () => ({
  tenantService: { createSchool: mocks.createSchool, updateSchool: mocks.updateSchool, patchSchoolGradeLevels: mocks.patchSchoolGradeLevels },
}))
vi.mock('@/hooks/useEducationOrgs', () => ({
  edOrgKeys: { hierarchy: () => ['edorg', 'hierarchy'] },
  useLocalEducationAgencies: () => ({ data: { items: [{ id: 'lea-1', nameOfInstitution: 'Riverbend District' }] } }),
}))
vi.mock('sonner', () => ({ toast: mocks.toast }))
vi.mock('@edforge/wizard', () => ({
  WizardContainer: (props: NonNullable<typeof mocks.wizardProps>) => {
    mocks.wizardProps = props
    return null
  },
}))

import { makeBasicInfoSchema } from '../school-wizard.schemas'
import { transformWizardDataToDto } from '../school-wizard.utils'
import {
  ADDRESS_FIELD_KEYS,
  addressFieldLabel,
  addressOptionLabel,
  calendarTypeOptions,
  countryOptions,
  gradeOptions,
  schoolTypeOptions,
} from '../school-wizard.labels'
import { SchoolWizard } from '../SchoolWizard'
import { BasicInfoStep } from '../steps/BasicInfoStep'
import { LocationContactStep } from '../steps/LocationContactStep'
import { OrganizationStep } from '../steps/OrganizationStep'
import { ReviewStep } from '../steps/ReviewStep'

// ── Copy source: the settings locale files ─────────────────────────────────
type Tree = { [key: string]: string | Tree }

function loadWizardCopy(): { en: Tree; ne: Tree } {
  const settings = (lng: 'en' | 'ne') => (I18N_RESOURCES[lng].settings as unknown as { wizard?: Tree }).wizard ?? {}
  return { en: settings('en'), ne: settings('ne') }
}

const copy = loadWizardCopy()

function leaves(tree: Tree, prefix = 'wizard'): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    const path = `${prefix}.${key}`
    if (typeof value === 'string') out.set(path, value)
    else for (const [k, v] of leaves(value, path)) out.set(k, v)
  }
  return out
}

const enLeaves = leaves(copy.en)
const neLeaves = leaves(copy.ne)

/** Echo `t`: messages come back as their keys. */
const echo = (key: string) => key

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  i18n.addResourceBundle('en', 'settings', { wizard: copy.en }, true, true)
  i18n.addResourceBundle('ne', 'settings', { wizard: copy.ne }, true, true)
})

beforeEach(async () => {
  cleanup()
  mocks.archetype = 'GENERIC'
  mocks.wizardProps = null
  mocks.createSchool.mockReset()
  mocks.updateSchool.mockReset()
  mocks.patchSchoolGradeLevels.mockReset()
  mocks.toast.success.mockReset()
  mocks.toast.error.mockReset()
  await i18n.changeLanguage('en')
})

function stepProps(data: Record<string, unknown>, errors: Record<string, string> = {}): WizardStepProps {
  return {
    data,
    updateData: vi.fn(),
    onNext: vi.fn(async () => true),
    onBack: vi.fn(),
    isFirst: false,
    isLast: false,
    errors,
    clearError: vi.fn(),
  }
}

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

const baseValid = {
  name: 'Sunrise School',
  schoolCode: 'SUN',
  schoolType: 'elementary',
  'gradeRange.start': 'K',
  'gradeRange.end': '5',
}

// ── Government school ID ────────────────────────────────────────────────────

describe('Government school ID format', () => {
  it.each(['12345678', '1234567890'])('PABSON rejects %s (8 or 10 digits)', (code) => {
    const result = makeBasicInfoSchema('PABSON', echo).safeParse({ ...baseValid, emisSchoolCode: code })
    expect(result.success).toBe(false)
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'emisSchoolCode')
      expect(issue?.message).toBe('wizard.validation.governmentIdFormat')
    }
  })

  for (const archetype of ['GENERIC', null]) {
    it.each(['12345678', '1234567890'])(`archetype=${archetype} accepts %s (the server's 8 to 10 digits)`, (code) => {
      expect(makeBasicInfoSchema(archetype, echo).safeParse({ ...baseValid, emisSchoolCode: code }).success).toBe(true)
    })
    it.each(['1234567', '12345678901'])(`archetype=${archetype} rejects %s`, (code) => {
      const result = makeBasicInfoSchema(archetype, echo).safeParse({ ...baseValid, emisSchoolCode: code })
      expect(result.success).toBe(false)
      if (!result.success) {
        const issue = result.error.issues.find((i) => i.path[0] === 'emisSchoolCode')
        expect(issue?.message).toBe('wizard.validation.governmentIdFormatRange')
      }
    })
  }

  for (const archetype of ['PABSON', 'GENERIC', null]) {
    describe(`archetype=${archetype}`, () => {
      const schema = makeBasicInfoSchema(archetype, echo)

      it.each(['12345678a', '1234-5678', ' 123456789'])('rejects %s (not only digits)', (code) => {
        expect(schema.safeParse({ ...baseValid, emisSchoolCode: code }).success).toBe(false)
      })

      it('accepts exactly 9 digits', () => {
        expect(schema.safeParse({ ...baseValid, emisSchoolCode: '310123456' }).success).toBe(true)
      })
    })
  }
})

describe('Government school ID: required vs optional by archetype', () => {
  it('follows the archetype matrix', () => {
    expect(fieldRequirement('emisSchoolCode', 'PABSON')).toBe('required')
    expect(fieldRequirement('emisSchoolCode', 'GENERIC')).toBe('optional')
  })

  it('PABSON: blocks Continue when empty or missing', () => {
    const schema = makeBasicInfoSchema('PABSON', echo)
    for (const payload of [{ ...baseValid }, { ...baseValid, emisSchoolCode: '' }]) {
      const result = schema.safeParse(payload)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues.find((i) => i.path[0] === 'emisSchoolCode')?.message).toBe(
          'wizard.validation.governmentIdRequired',
        )
      }
    }
  })

  it.each(['GENERIC', null])('%s: lets the field stay empty', (archetype) => {
    const schema = makeBasicInfoSchema(archetype, echo)
    expect(schema.safeParse({ ...baseValid }).success).toBe(true)
    expect(schema.safeParse({ ...baseValid, emisSchoolCode: '' }).success).toBe(true)
  })

  it('PABSON: the field is marked required and says it is 9 digits', () => {
    mocks.archetype = 'PABSON'
    const { getByLabelText, container } = render(<BasicInfoStep {...stepProps({ ...baseValid })} />)
    const input = getByLabelText(/Government school ID/)
    expect(input).toBeInTheDocument()
    const label = container.querySelector('label[for="government-school-id"]')
    expect(label?.textContent).toContain('*')
    expect(container.textContent).toContain(i18n.t('settings:wizard.basic.governmentId.helpRequired'))
  })

  it('GENERIC: the field is not marked required and says it is optional', () => {
    const { container } = render(<BasicInfoStep {...stepProps({ ...baseValid })} />)
    const label = container.querySelector('label[for="government-school-id"]')
    expect(label?.textContent).toBe(i18n.t('settings:wizard.basic.governmentId.label'))
    expect(container.textContent).toContain(i18n.t('settings:wizard.basic.governmentId.helpOptional'))
  })
})

// ── Create payload ──────────────────────────────────────────────────────────

describe('create payload', () => {
  it('never carries timezone or locale, even if stale wizard data holds them', () => {
    const dto = transformWizardDataToDto({
      ...baseValid,
      timezone: 'Asia/Kathmandu',
      locale: 'ne-NP',
      'address.street1': 'Lakeside Road',
      'address.country': 'NPL',
      'address.district': 'Kaski',
      'address.province': 'Gandaki',
      'address.timezone': 'Asia/Kathmandu',
    })
    expect(Object.keys(dto)).not.toContain('timezone')
    expect(Object.keys(dto)).not.toContain('locale')
    expect(Object.keys(dto.address ?? {})).not.toContain('timezone')
  })

  it('sends only the address fields of the chosen country', () => {
    const dto = transformWizardDataToDto({
      ...baseValid,
      'address.street1': 'Lakeside Road',
      'address.country': 'NPL',
      'address.district': 'Kaski',
      'address.province': 'Gandaki',
      'address.zipCode': '62701',
    })
    expect(dto.address).toMatchObject({ street1: 'Lakeside Road', country: 'NPL', district: 'Kaski', province: 'Gandaki' })
    expect(dto.address?.zipCode).toBeUndefined()
  })

  it('drops the reporting fields the server does not need', () => {
    const dto = transformWizardDataToDto({
      ...baseValid,
      schoolCategories: ['Elementary School'],
      titleIPartASchoolDesignationDescriptor: 'Not designated',
      identificationCodes: [{ educationOrganizationIdentificationSystemDescriptor: 'SEA', identificationCode: '1' }],
    })
    for (const key of ['schoolCategories', 'titleIPartASchoolDesignationDescriptor', 'identificationCodes', 'gradeLevels']) {
      expect(Object.keys(dto)).not.toContain(key)
    }
  })

  it('the wizard submits a payload without timezone or locale', async () => {
    mocks.archetype = 'PABSON'
    mocks.createSchool.mockResolvedValue({ schoolId: 'school-1' })
    const onSuccess = vi.fn()
    renderWithQuery(<SchoolWizard onCancel={vi.fn()} onSuccess={onSuccess} />)

    const props = mocks.wizardProps!
    expect(props.steps.map((s) => s.id)).toEqual(['basic', 'location-contact', 'organization', 'review'])
    expect(Object.keys(props.initialData)).not.toContain('timezone')
    expect(Object.keys(props.initialData)).not.toContain('locale')

    await act(async () => {
      await props.onSubmit({ ...props.initialData, name: 'Sunrise School', schoolCode: 'SUN', emisSchoolCode: '310123456' })
    })

    expect(mocks.createSchool).toHaveBeenCalledTimes(1)
    const sent = mocks.createSchool.mock.calls[0][0] as Record<string, unknown>
    expect(Object.keys(sent)).not.toContain('timezone')
    expect(Object.keys(sent)).not.toContain('locale')
    expect(sent.emisSchoolCode).toBe('310123456')
    expect(onSuccess).toHaveBeenCalled()
    expect(mocks.toast.success).toHaveBeenCalledWith(i18n.t('settings:wizard.toasts.created'))
  })

  it('opens a PABSON school as a private school from Playgroup to Grade 10, and keeps only those grades', async () => {
    mocks.archetype = 'PABSON'
    mocks.createSchool.mockResolvedValue({ schoolId: 'school-1' })
    renderWithQuery(<SchoolWizard onCancel={vi.fn()} onSuccess={vi.fn()} />)
    const props = mocks.wizardProps!
    expect(props.initialData).toMatchObject({ schoolType: 'private', 'gradeRange.start': 'PG', 'gradeRange.end': '10' })
    await act(async () => {
      await props.onSubmit({ ...props.initialData, name: 'Sunrise School', schoolCode: 'SUN', emisSchoolCode: '310123456', 'gradeRange.start': 'NUR' })
    })
    expect(mocks.patchSchoolGradeLevels).toHaveBeenCalledWith('school-1', {
      enabledGradeLevels: ['NUR', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
    })
  })

  it('leaves a GENERIC school the grades the server sets', async () => {
    mocks.createSchool.mockResolvedValue({ schoolId: 'school-1' })
    renderWithQuery(<SchoolWizard onCancel={vi.fn()} onSuccess={vi.fn()} />)
    const props = mocks.wizardProps!
    await act(async () => {
      await props.onSubmit({ ...props.initialData, name: 'Sunrise School', schoolCode: 'SUN' })
    })
    expect(mocks.patchSchoolGradeLevels).not.toHaveBeenCalled()
  })

  it('puts a duplicate school code on the code field in Step 1', async () => {
    mocks.createSchool.mockRejectedValue({ response: { status: 409, data: { message: 'A school with this code already exists' } } })
    renderWithQuery(<SchoolWizard onCancel={vi.fn()} onSuccess={vi.fn()} />)
    const props = mocks.wizardProps!
    let result: unknown
    await act(async () => {
      result = await props.onSubmit({ ...props.initialData, name: 'Sunrise School', schoolCode: 'SUN' })
    })
    expect(result).toEqual({ serverErrors: { schoolCode: i18n.t('settings:wizard.validation.schoolCodeTaken') }, targetStepIndex: 0 })
  })

  it('maps the server refusal for a missing ID to Step 1 in the user language', async () => {
    mocks.archetype = 'PABSON'
    mocks.createSchool.mockRejectedValue({ response: { status: 400, data: { errorCode: 'EMIS_CODE_REQUIRED', message: 'IEMIS code required' } } })
    renderWithQuery(<SchoolWizard onCancel={vi.fn()} onSuccess={vi.fn()} />)
    const props = mocks.wizardProps!
    let result: unknown
    await act(async () => {
      result = await props.onSubmit({ ...props.initialData, name: 'Sunrise School', schoolCode: 'SUN' })
    })
    const message = i18n.t('settings:wizard.validation.governmentIdRequired')
    expect(result).toEqual({ serverErrors: { emisSchoolCode: message }, targetStepIndex: 0 })
    expect(mocks.toast.error).toHaveBeenCalledWith(message)
  })
})

// ── Copy ────────────────────────────────────────────────────────────────────

const FORBIDDEN = [/IEMIS/i, /CEHRD/i, /PABSON/i, /Title I\b/i, /Ed-?Fi/i, /NCES/, /\bLEA\b/, /\bSEA\b/, /descriptor/i]

function expectClean(text: string, where: string) {
  for (const pattern of FORBIDDEN) {
    expect(text, `${where} contains ${pattern}`).not.toMatch(pattern)
  }
}

function visibleText(container: HTMLElement): string {
  const attrs = [...container.querySelectorAll('[placeholder],[aria-label],[title]')].map((el) =>
    ['placeholder', 'aria-label', 'title'].map((a) => el.getAttribute(a) ?? '').join(' '),
  )
  return `${container.textContent ?? ''} ${attrs.join(' ')}`
}

describe('copy names no regulator, archetype or data standard', () => {
  it('no string in either language does', () => {
    for (const [key, value] of [...enLeaves, ...neLeaves]) expectClean(value, key)
  })

  for (const lng of ['en', 'ne'] as const) {
    it(`no rendered step does (${lng})`, async () => {
      await i18n.changeLanguage(lng)
      const filled = {
        ...baseValid,
        shortName: 'Sunrise',
        emisSchoolCode: '310123456',
        'address.country': 'NPL',
        'address.street1': 'Lakeside Road',
        'address.province': 'Gandaki',
        'address.district': 'Kaski',
        phone: '+9779800000000',
        academicCalendarType: 'semester',
        localEducationAgencyId: 'lea-1',
      }
      for (const archetype of ['PABSON', 'GENERIC']) {
        mocks.archetype = archetype
        for (const Step of [BasicInfoStep, LocationContactStep, OrganizationStep, ReviewStep]) {
          const { container, unmount } = renderWithQuery(<Step {...stepProps(filled)} />)
          expectClean(visibleText(container), `${Step.name} (${archetype}, ${lng})`)
          unmount()
        }
        const { container, unmount } = renderWithQuery(<LocationContactStep {...stepProps({ 'address.country': 'USA' })} />)
        expectClean(visibleText(container), `LocationContactStep USA (${archetype}, ${lng})`)
        unmount()

        renderWithQuery(<SchoolWizard onCancel={vi.fn()} onSuccess={vi.fn()} />)
        const props = mocks.wizardProps!
        expectClean(props.steps.map((s) => `${s.title} ${s.description ?? ''}`).join(' '), `step titles (${archetype}, ${lng})`)
        expectClean(props.submitText, `submit text (${lng})`)
        const header = render(<>{props.header}</>)
        expectClean(visibleText(header.container), `header (${lng})`)
        cleanup()
      }
    })
  }

  it('the Location step asks for no time zone and offers no per-school override', () => {
    const { container, queryByLabelText } = render(<LocationContactStep {...stepProps({ 'address.country': 'NPL' })} />)
    expect(queryByLabelText(/time ?zone/i)).toBeNull()
    expect(container.textContent).not.toMatch(/override/i)
  })
})

// ── Keys ────────────────────────────────────────────────────────────────────

const WIZARD_DIR = resolve(__dirname, '..')
const PAGE_FILE = resolve(__dirname, '../../../../pages/settings/school-create.tsx')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

function usedKeys(): Set<string> {
  const keys = new Set<string>()
  for (const file of [...sourceFiles(WIZARD_DIR), PAGE_FILE]) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(/['"`](wizard\.[A-Za-z0-9_.]+)['"`]/g)) keys.add(match[1])
  }
  const record = (key: string) => {
    keys.add(key)
    return key
  }
  schoolTypeOptions(record)
  gradeOptions(record)
  countryOptions(record)
  calendarTypeOptions(record)
  for (const key of ADDRESS_FIELD_KEYS) addressFieldLabel(record, key)
  for (const config of Object.values(COUNTRY_REGISTRY)) {
    for (const field of config.addressFields) {
      addressFieldLabel(record, field.key, field.label)
      for (const option of field.options ?? []) addressOptionLabel(record, field.key, option)
    }
  }
  return keys
}

const exists = (lookup: Map<string, string>, key: string) =>
  !!lookup.get(key) || (!!lookup.get(`${key}_one`) && !!lookup.get(`${key}_other`))

describe('wizard.* keys', () => {
  const used = usedKeys()

  it('finds the keys the wizard uses', () => {
    expect(used.size).toBeGreaterThan(50)
    expect(used).toContain('wizard.basic.governmentId.label')
    expect(used).toContain('wizard.schoolTypes.elementary')
    expect(used).toContain('wizard.location.provinces.Bagmati')
  })

  it('every key used exists in English and Nepali', () => {
    const missing = [...used].flatMap((key) => [
      ...(exists(enLeaves, key) ? [] : [`en:${key}`]),
      ...(exists(neLeaves, key) ? [] : [`ne:${key}`]),
    ])
    expect(missing).toEqual([])
  })

  it('English and Nepali have the same keys and placeholders', () => {
    expect([...neLeaves.keys()].sort()).toEqual([...enLeaves.keys()].sort())
    const vars = (s: string) => [...s.matchAll(/{{\s*([\w.]+)\s*}}/g)].map((m) => m[1]).sort()
    for (const [key, en] of enLeaves) expect(vars(neLeaves.get(key) ?? ''), key).toEqual(vars(en))
  })

  it('every key in the copy is used', () => {
    const base = (key: string) => key.replace(/_(one|other)$/, '')
    expect([...enLeaves.keys()].filter((key) => !used.has(base(key)))).toEqual([])
  })

  it('Nepali strings are written in Devanagari', () => {
    const latinOnly = [...neLeaves].filter(([, value]) => /[a-z]{3}/i.test(value) && !/[ऀ-ॿ]/.test(value))
    const allowed = new Set([
      'wizard.location.emailPlaceholder',
      'wizard.location.websitePlaceholder',
      'wizard.location.phonePlaceholder',
    ])
    expect(latinOnly.map(([key]) => key).filter((key) => !allowed.has(key))).toEqual([])
  })
})
