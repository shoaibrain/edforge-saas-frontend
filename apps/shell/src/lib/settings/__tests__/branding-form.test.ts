/**
 * Document branding form values (C-04, C-12): one document colour, the stored
 * accent kept, and only changed fields in the PATCH.
 */
import { describe, expect, it } from 'vitest'
import { formToPatch, formValuesFromBranding, parseAddressLines, withDocumentColour } from '../branding-form'

const STORED = { formalName: 'Hillside School Pvt. Ltd.', addressLines: ['Jawalakhel', 'Lalitpur'], colorPalette: { primary: '#0F766E', accent: '#B45309' } }

describe('withDocumentColour', () => {
  it('keeps the stored accent when the primary changes', () => {
    const values = { ...formValuesFromBranding(STORED), primaryColor: '#1D4ED8' }
    expect(withDocumentColour(values, STORED).accentColor).toBe('#B45309')
    expect(formToPatch(withDocumentColour(values, STORED), STORED)).toEqual({ colorPalette: { primary: '#1D4ED8', accent: '#B45309' } })
  })

  it('uses the primary as the accent when none is stored', () => {
    const values = { ...formValuesFromBranding(null), primaryColor: '#1D4ED8' }
    expect(formToPatch(withDocumentColour(values, null), null)).toEqual({ colorPalette: { primary: '#1D4ED8', accent: '#1D4ED8' } })
  })

  it('drops the palette when the primary is cleared', () => {
    const values = { ...formValuesFromBranding(STORED), primaryColor: '' }
    expect(formToPatch(withDocumentColour(values, STORED), STORED)).toEqual({ colorPalette: undefined })
  })
})

describe('formToPatch', () => {
  it('sends nothing when nothing changed', () => {
    expect(formToPatch(withDocumentColour(formValuesFromBranding(STORED), STORED), STORED)).toEqual({})
  })

  it('sends the address as trimmed lines', () => {
    expect(parseAddressLines(' Jawalakhel \n\n Lalitpur ')).toEqual(['Jawalakhel', 'Lalitpur'])
    const values = { ...formValuesFromBranding(STORED), addressLinesText: 'Pulchowk\nLalitpur' }
    expect(formToPatch(values, STORED)).toEqual({ addressLines: ['Pulchowk', 'Lalitpur'] })
  })
})
