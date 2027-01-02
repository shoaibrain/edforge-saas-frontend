/** The browser's own select (ruling 00:26), bound to react-hook-form. */
import { Controller, useFormContext } from 'react-hook-form'
import { NativeSelect, type NativeSelectProps } from '@edforge/ui/forms'
import { getNestedError } from '../utils'
import type { SelectFieldProps } from './SelectField'

export type NativeSelectFieldProps = Pick<SelectFieldProps, 'name' | 'label' | 'placeholder' | 'options' | 'helperText' | 'required' | 'disabled' | 'clearable' | 'emptyMessage'> & {
  emptyAction?: NativeSelectProps['emptyAction']
}

export function NativeSelectField({ name, options, ...props }: NativeSelectFieldProps) {
  const {
    control,
    formState: { errors },
  } = useFormContext()

  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <NativeSelect
          {...props}
          ref={field.ref}
          error={getNestedError(errors, name)?.message as string | undefined}
          value={(field.value as string | undefined) || null}
          onChange={(next) => field.onChange(next ?? '')}
          options={options.map(({ value, label, disabled }) => ({ value, label, disabled }))}
        />
      )}
    />
  )
}
