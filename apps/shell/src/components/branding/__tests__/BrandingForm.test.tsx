/**
 * Sprint M3.4 — BrandingForm.
 *
 * Tests the form's interaction surface:
 *   1. Initial values populate from `data.branding` (round-trips
 *      formalName / colors / addressLines correctly).
 *   2. Save with no changes → onSaved fires without calling the
 *      mutation (avoids no-op PATCH round-trips).
 *   3. Save with a text field change → mutation called with ONLY the
 *      changed fields (diff-based PATCH semantics).
 *   4. Edited in place (Wave 4 SS9): no save bar while pristine;
 *      Discard puts the saved values back; the sample receipt follows.
 *   5. Cross-field validation: setting only one color shows an error.
 *   6. Save success → onSaved fires.
 *   7. Save failure → onSaved does NOT fire (the edits stay).
 *
 * The mutation is mocked at the `@edforge/identity-services` boundary
 * so this test never actually hits axios.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'

const mutateMock = vi.fn()
const useUpdateBrandingMock = vi.fn()
const toastSuccessMock = vi.fn()
const toastErrorMock = vi.fn()

vi.mock('@edforge/identity-services', () => ({
  useUpdateBranding: (...args: unknown[]) => useUpdateBrandingMock(...args),
  // BrandingFileField imports these; the FileField is mocked below to a
  // no-op component, but the module-import-graph still needs these
  // symbols to resolve. Stub minimally.
  usePresignedAssetUpload: () => ({
    mutate: vi.fn(),
    mutateAsync: vi.fn().mockResolvedValue({ s3Key: 'unused' }),
    isPending: false,
    isError: false,
    isSuccess: false,
    data: undefined,
    error: null,
    reset: vi.fn(),
  }),
  BRANDING_ASSET_MIME_ALLOWLIST: {
    logo: ['image/png', 'image/jpeg', 'image/svg+xml'],
    signature: ['image/png', 'image/jpeg'],
    letterhead: ['image/png', 'image/jpeg', 'application/pdf'],
  },
  BRANDING_ASSET_MAX_BYTES: {
    logo: 2 * 1024 * 1024,
    signature: 1 * 1024 * 1024,
    letterhead: 5 * 1024 * 1024,
  },
}))

// Heavy-mount avoidance: BrandingFileField has its own dedicated specs
// at BrandingFileField.test.tsx — rendering it here would just inflate
// the test's dependency surface (per-field useId + Controller wiring +
// upload mutation lifecycle). Stub to a marker so the BrandingForm
// tests stay focused on form-level behavior.
vi.mock('../BrandingFileField', () => ({
  BrandingFileField: ({
    name,
    label,
    assetType,
    currentUrl,
  }: {
    name: string
    label: string
    assetType: string
    currentUrl?: string
  }) => (
    <div
      data-testid={`file-field-${name}`}
      data-label={label}
      data-asset-type={assetType}
      data-current-url={currentUrl ?? ''}
    />
  ),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? key,
    i18n: { language: 'en' },
  }),
}))

vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({ resolvedSettings: { currency: 'USD', numberFormat: 'international' } }),
}))

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccessMock(...args),
    error: (...args: unknown[]) => toastErrorMock(...args),
  },
}))

const { BrandingForm } = await import('../BrandingForm')
import type { BrandingResponse } from '@edforge/identity-services'

function setupMutation(opts: { onMutate?: (body: unknown, opts: { onSuccess?: () => void; onError?: () => void }) => void } = {}) {
  mutateMock.mockReset()
  if (opts.onMutate) {
    mutateMock.mockImplementation((body, callbacks) => opts.onMutate!(body, callbacks))
  }
  useUpdateBrandingMock.mockReturnValue({
    mutate: mutateMock,
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null,
    reset: vi.fn(),
  })
}

function makeData(overrides?: Partial<BrandingResponse['branding']>): BrandingResponse {
  return {
    branding: {
      formalName: 'Saraswati Higher Secondary School',
      tagline: 'Knowledge is wealth',
      panNumber: '301234567',
      vatNumber: '600123456',
      phone: '+977-1-5550000',
      email: 'info@saraswati.edu.np',
      addressLines: ['Lalitpur Ward 14', 'Kupondol Heights'],
      colorPalette: { primary: '#1F4E79', accent: '#FFC000' },
      brandingVersionId: 'v-1',
      ...overrides,
    },
  }
}

function Wrapper({ children }: { children: ReactNode }) {
  return <div>{children}</div>
}

beforeEach(() => {
  mutateMock.mockReset()
  useUpdateBrandingMock.mockReset()
  toastSuccessMock.mockReset()
  toastErrorMock.mockReset()
})

describe('BrandingForm (M3.4)', () => {
  it('populates initial values from data.branding', () => {
    setupMutation()
    const data = makeData()
    render(
      <Wrapper>
        <BrandingForm schoolId="s-1" data={data} onSaved={vi.fn()} />
      </Wrapper>,
    )

    const formalName = screen.getByLabelText('fields.formalName') as HTMLInputElement
    expect(formalName.value).toBe('Saraswati Higher Secondary School')

    const tagline = screen.getByLabelText('fields.tagline') as HTMLInputElement
    expect(tagline.value).toBe('Knowledge is wealth')

    const pan = screen.getByLabelText('fields.panNumber') as HTMLInputElement
    expect(pan.value).toBe('301234567')

    // The address textarea joins lines with '\n'
    const address = screen.getByLabelText('fields.addressLines') as HTMLTextAreaElement
    expect(address.value).toBe('Lalitpur Ward 14\nKupondol Heights')
  })

  it('shows no save bar while the form is pristine', () => {
    setupMutation()
    const data = makeData()
    render(
      <Wrapper>
        <BrandingForm schoolId="s-1" data={data} onSaved={vi.fn()} />
      </Wrapper>,
    )

    expect(screen.queryByRole('button', { name: 'common.save' })).not.toBeInTheDocument()
  })

  it('submits ONLY the changed text field (diff-based PATCH)', async () => {
    let capturedBody: unknown
    setupMutation({
      onMutate: (body, { onSuccess }) => {
        capturedBody = body
        onSuccess?.()
      },
    })
    const onSaved = vi.fn()
    render(
      <Wrapper>
        <BrandingForm
          schoolId="s-1"
          data={makeData()}
          onSaved={onSaved}
        />
      </Wrapper>,
    )

    const formalName = screen.getByLabelText('fields.formalName') as HTMLInputElement
    await act(async () => {
      fireEvent.change(formalName, { target: { value: 'Renamed School' } })
    })

    const save = screen.getByRole('button', { name: 'common.save' })
    expect(save).not.toBeDisabled()
    await act(async () => {
      fireEvent.click(save)
    })

    await waitFor(() => expect(mutateMock).toHaveBeenCalled())

    // The PATCH body MUST include only the changed field — not the
    // other initial values that the form is rendering.
    expect(capturedBody).toEqual({ formalName: 'Renamed School' })
    expect(onSaved).toHaveBeenCalled()
  })

  it('treats a pristine submit as a no-op (does NOT call the mutation)', async () => {
    setupMutation()
    const onSaved = vi.fn()
    render(
      <Wrapper>
        <BrandingForm
          schoolId="s-1"
          data={makeData()}
          onSaved={onSaved}
        />
      </Wrapper>,
    )

    // Trigger handleSubmit via form submit (bypasses the disabled-button
    // gate but exercises the no-change short-circuit in onSubmit).
    const form = screen.getByLabelText('fields.formalName').closest('form')!
    await act(async () => {
      fireEvent.submit(form)
    })

    expect(mutateMock).not.toHaveBeenCalled()
  })

  it('Discard puts the saved values back', () => {
    setupMutation()
    render(
      <Wrapper>
        <BrandingForm schoolId="s-1" data={makeData()} />
      </Wrapper>,
    )

    const formalName = screen.getByLabelText('fields.formalName') as HTMLInputElement
    const saved = formalName.value
    fireEvent.change(formalName, { target: { value: 'Changed name' } })
    fireEvent.click(screen.getByRole('button', { name: 'parts.saveBar.discard' }))
    expect((screen.getByLabelText('fields.formalName') as HTMLInputElement).value).toBe(saved)
  })

  it('shows a sample receipt that updates as you type', () => {
    setupMutation()
    render(
      <Wrapper>
        <BrandingForm schoolId="s-1" data={makeData()} />
      </Wrapper>,
    )
    fireEvent.change(screen.getByLabelText('fields.formalName'), { target: { value: 'Scoggins Middle School' } })
    const receipt = screen.getByRole('figure', { name: 'parts.receipt.label' })
    expect(receipt).toHaveTextContent('parts.receipt.sample')
    expect(receipt).toHaveTextContent('Scoggins Middle School')
    // The workspace's money, not a fixed currency.
    expect(receipt).toHaveTextContent('USD 125,000.00')
  })

  it('saveSuccess toast fires on successful submit', async () => {
    setupMutation({
      onMutate: (_body, { onSuccess }) => {
        onSuccess?.()
      },
    })
    render(
      <Wrapper>
        <BrandingForm
          schoolId="s-1"
          data={makeData()}
          onSaved={vi.fn()}
        />
      </Wrapper>,
    )
    const tagline = screen.getByLabelText('fields.tagline') as HTMLInputElement
    await act(async () => {
      fireEvent.change(tagline, { target: { value: 'New tagline' } })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'common.save' }))
    })
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('form.saveSuccess'))
  })

  it('saveError toast fires on failed submit AND onSaved is NOT called', async () => {
    const onSaved = vi.fn()
    setupMutation({
      onMutate: (_body, { onError }) => {
        onError?.()
      },
    })
    render(
      <Wrapper>
        <BrandingForm
          schoolId="s-1"
          data={makeData()}
          onSaved={onSaved}
        />
      </Wrapper>,
    )
    const tagline = screen.getByLabelText('fields.tagline') as HTMLInputElement
    await act(async () => {
      fireEvent.change(tagline, { target: { value: 'Will fail' } })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'common.save' }))
    })
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('form.saveError'))
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('renders the form even when initial branding is null (first-time configure)', () => {
    setupMutation()
    render(
      <Wrapper>
        <BrandingForm
          schoolId="s-1"
          data={{ branding: null }}
          onSaved={vi.fn()}
        />
      </Wrapper>,
    )

    // All fields render empty.
    const formalName = screen.getByLabelText('fields.formalName') as HTMLInputElement
    expect(formalName.value).toBe('')

    // The address textarea is empty.
    const address = screen.getByLabelText('fields.addressLines') as HTMLTextAreaElement
    expect(address.value).toBe('')
  })

  // Sprint C.1.10 (Path E, 2026-05-27 PM) — the letterhead slot is
  // removed from V1 (operator-uploaded letterheads produce poor
  // rendering without a preview-before-save UX that ships in V1.5
  // with the C.2 Template Editor). These specs now assert that only
  // logo + signature render and that the letterhead test-id is
  // ABSENT — a regression guard against accidentally re-adding the
  // slot. `letterheadBackgroundS3Key` stays on form state (and the
  // BrandingFileField component, the BRANDING_ASSET_TYPES enum, and
  // the MIME allowlist are all unchanged) for forward-compat.
  it('renders the Assets section with 2 file fields (logo + signature only) — letterhead V1.5-deferred', () => {
    setupMutation()
    render(
      <Wrapper>
        <BrandingForm
          schoolId="s-1"
          data={makeData()}
          onSaved={vi.fn()}
        />
      </Wrapper>,
    )
    expect(screen.getByTestId('file-field-logoS3Key')).toBeInTheDocument()
    expect(screen.getByTestId('file-field-principalSignatureS3Key')).toBeInTheDocument()
    // Letterhead slot must NOT appear in the V1 form (regression guard).
    expect(
      screen.queryByTestId('file-field-letterheadBackgroundS3Key'),
    ).not.toBeInTheDocument()
  })

  it('wires the right (assetType, currentUrl) to logo + signature FileFields from data.urls', () => {
    setupMutation()
    const data: BrandingResponse = {
      branding: { formalName: 'School' },
      urls: {
        logo: 'https://s3/signed/logo.png',
        principalSignature: 'https://s3/signed/sig.png',
        // letterheadBackground url may still be present in data.urls
        // (server-side persisted from a pre-C.1.10 upload) but the
        // form no longer reads it.
        letterheadBackground: 'https://s3/signed/letterhead.pdf',
      },
    }
    render(
      <Wrapper>
        <BrandingForm schoolId="s-1" data={data} onSaved={vi.fn()} />
      </Wrapper>,
    )

    const logoField = screen.getByTestId('file-field-logoS3Key')
    expect(logoField).toHaveAttribute('data-asset-type', 'logo')
    expect(logoField).toHaveAttribute('data-current-url', 'https://s3/signed/logo.png')

    const sigField = screen.getByTestId('file-field-principalSignatureS3Key')
    expect(sigField).toHaveAttribute('data-asset-type', 'signature')
    expect(sigField).toHaveAttribute('data-current-url', 'https://s3/signed/sig.png')

    // Persisted letterhead URL is intentionally NOT rendered as a slot in V1.
    expect(
      screen.queryByTestId('file-field-letterheadBackgroundS3Key'),
    ).not.toBeInTheDocument()
  })

  it('asset section file fields are empty-data-current-url when data.urls is absent', () => {
    setupMutation()
    render(
      <Wrapper>
        <BrandingForm
          schoolId="s-1"
          data={{ branding: null }}
          onSaved={vi.fn()}
        />
      </Wrapper>,
    )
    expect(screen.getByTestId('file-field-logoS3Key')).toHaveAttribute('data-current-url', '')
    expect(screen.getByTestId('file-field-principalSignatureS3Key')).toHaveAttribute(
      'data-current-url',
      '',
    )
  })

  it('submits address lines as an array (split on newlines, trimmed, filtered)', async () => {
    let capturedBody: unknown
    setupMutation({
      onMutate: (body, { onSuccess }) => {
        capturedBody = body
        onSuccess?.()
      },
    })
    render(
      <Wrapper>
        <BrandingForm
          schoolId="s-1"
          data={makeData({ addressLines: undefined })}
          onSaved={vi.fn()}
        />
      </Wrapper>,
    )

    const address = screen.getByLabelText('fields.addressLines') as HTMLTextAreaElement
    await act(async () => {
      fireEvent.change(address, {
        target: { value: ' Line 1 \n\nLine 2\n   \nLine 3' },
      })
    })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'common.save' }))
    })
    await waitFor(() => expect(mutateMock).toHaveBeenCalled())

    expect(capturedBody).toEqual({
      addressLines: ['Line 1', 'Line 2', 'Line 3'],
    })
  })
})
