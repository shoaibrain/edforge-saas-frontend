/**
 * The School profile's editors for the school's document branding (C-04,
 * C-12): how documents show the school (name on documents, tagline, PAN, VAT,
 * logo and the one document colour), the contact printed on documents, and
 * the principal's signature. Each opens in a side panel (a sheet on a phone)
 * for people who may configure branding there (organization admins and the
 * principal) and sends only what changed.
 */
import { useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { useForm, FormProvider, zodResolver } from '@edforge/forms'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, Input, Modal, ModalFooter, Textarea } from '@edforge/ui'
import { useUpdateBranding, type BrandingResponse } from '@edforge/identity-services'
import { BrandingColorPicker } from '@/components/branding/BrandingColorPicker'
import { BrandingFileField } from '@/components/branding/BrandingFileField'
import {
  formToPatch,
  formValuesFromBranding,
  makeBrandingFormSchema,
  withDocumentColour,
  type BrandingFormValues,
} from '@/lib/settings/branding-form'

export type BrandingPart = 'identity' | 'documents' | 'signature'

interface BrandingPanelProps {
  part: BrandingPart
  schoolId: string
  data: BrandingResponse
  /** Put the cursor in PAN (opened from Needs your attention). */
  focusTax?: boolean
  onClose: () => void
}

export function BrandingPanel({ part, schoolId, data, focusTax, onClose }: BrandingPanelProps) {
  const { t } = useTranslation('branding')
  const { t: tS } = useTranslation('settings')
  const schema = useMemo(() => makeBrandingFormSchema(tS), [tS])
  const branding = data.branding
  const initialValues = useMemo(() => formValuesFromBranding(branding), [branding])
  const methods = useForm<BrandingFormValues>({ resolver: zodResolver(schema), mode: 'onBlur', defaultValues: initialValues })
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setFocus,
    formState: { errors },
  } = methods
  useEffect(() => {
    if (focusTax && part === 'identity') requestAnimationFrame(() => setFocus('panNumber'))
  }, [focusTax, part, setFocus])
  const mutation = useUpdateBranding(schoolId)

  // One document colour: the accent follows the stored one (or the primary), so
  // the server's "both colours together" rule always holds.
  const primary = watch('primaryColor')
  useEffect(() => {
    const next = withDocumentColour({ ...initialValues, primaryColor: primary ?? '' }, branding).accentColor
    setValue('accentColor', next)
  }, [primary, initialValues, branding, setValue])

  const onSubmit = (values: BrandingFormValues) => {
    const patch = formToPatch(withDocumentColour(values, branding), branding)
    if (Object.keys(patch).length === 0) return onClose()
    mutation.mutate(patch, {
      onSuccess: () => {
        toast.success(t('form.saveSuccess'))
        onClose()
      },
      onError: () => toast.error(t('form.saveError')),
    })
  }

  const titles: Record<BrandingPart, string> = {
    identity: tS('schoolPages.profile.edit.identity'),
    documents: tS('schoolPages.profile.edit.documents'),
    signature: tS('schoolPages.profile.edit.signature'),
  }
  const busy = mutation.isPending
  return (
    <Modal presentation="panel" open onClose={() => !busy && onClose()} title={titles[part]} description={tS('brandingPage.saveMessage')} size="md">
      <FormProvider {...methods}>
        <form id="branding-edit" onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3.5">
          {part === 'identity' && (
            <>
              <Field label={tS('schoolPages.profile.rows.nameOnDocuments')} optionalText={null} error={errors.formalName?.message} helperText={tS('schoolPages.profile.foot.formalNameHelp')}>
                <Input maxLength={200} {...register('formalName')} disabled={busy} />
              </Field>
              <Field label={tS('schoolPages.profile.rows.tagline')} optionalText={null} error={errors.tagline?.message}>
                <Input maxLength={100} {...register('tagline')} disabled={busy} />
              </Field>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field label={tS('schoolPages.profile.rows.pan')} optionalText={null} error={errors.panNumber?.message}>
                  <Input maxLength={32} className="font-mono" {...register('panNumber')} disabled={busy} />
                </Field>
                <Field label={tS('schoolPages.profile.rows.vat')} optionalText={null} error={errors.vatNumber?.message}>
                  <Input maxLength={32} className="font-mono" {...register('vatNumber')} disabled={busy} />
                </Field>
              </div>
              <BrandingFileField name="logoS3Key" assetType="logo" schoolId={schoolId} label={t('fields.logo')} currentUrl={data.urls?.logo} disabled={busy} />
              <BrandingColorPicker name="primaryColor" label={tS('schoolPages.profile.rows.colour')} helperText={tS('schoolPages.profile.foot.colour')} />
            </>
          )}
          {part === 'documents' && (
            <>
              <Field label={t('fields.phone')} optionalText={null} error={errors.phone?.message}>
                <Input type="tel" maxLength={50} {...register('phone')} disabled={busy} />
              </Field>
              <Field label={t('fields.email')} optionalText={null} error={errors.email?.message}>
                <Input type="email" {...register('email')} disabled={busy} />
              </Field>
              <Field label={tS('schoolPages.profile.rows.addressLines')} optionalText={null} error={errors.addressLinesText?.message} helperText={t('form.addressLinesHelper')}>
                <Textarea rows={4} placeholder={t('form.addressLinesPlaceholder')} {...register('addressLinesText')} disabled={busy} />
              </Field>
            </>
          )}
          {part === 'signature' && (
            <BrandingFileField
              name="principalSignatureS3Key"
              assetType="signature"
              schoolId={schoolId}
              label={tS('schoolPages.profile.rows.signature')}
              currentUrl={data.urls?.principalSignature}
              disabled={busy}
            />
          )}
        </form>
      </FormProvider>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          {tS('common.cancel')}
        </Button>
        <Button type="submit" form="branding-edit" isLoading={busy}>
          {tS('common.save')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
