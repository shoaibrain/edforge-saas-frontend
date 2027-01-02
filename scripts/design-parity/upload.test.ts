// @vitest-environment node
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MAP, sampleFile } from './common'

describe('a sample file for an upload step', () => {
  it('is found by its name', () => {
    expect(existsSync(sampleFile('students-2026.csv'))).toBe(true)
    expect(existsSync(sampleFile('license-front-and-back.pdf'))).toBe(true)
    expect(existsSync(sampleFile('fractions-worksheet.pdf'))).toBe(true)
    expect(existsSync(sampleFile('Grade 8 math revision sheet.pdf'))).toBe(true)
    expect(existsSync(sampleFile('Retest seating.png'))).toBe(true)
    expect(existsSync(sampleFile('Formula sheet.pdf'))).toBe(true)
    expect(existsSync(sampleFile('Scores export.xlsx.pdf'))).toBe(true)
  })

  it.each([
    '../map.json', '../../e2e/fixtures/users.csv', '/etc/passwd', 'sub/students.csv', 'students.csv/..', '.env', 'students.json',
    '../Map File.csv', '/etc/Passwd File.pdf', 'Sub Folder/Students.csv', 'Students..pdf', 'Two  spaces.pdf', ' Leading space.pdf', 'Trailing space .pdf', '.Hidden File.pdf', 'a..pdf', '.a.pdf', 'a/b.c.pdf', 'a .b.pdf', 'a. b.pdf', 'a-.b.pdf',
  ])(
    'refuses %s: the map comes from the pull request under judgement',
    (name) => {
      expect(() => sampleFile(name)).toThrow('not a sample file name')
    },
  )

  it('exists for every upload step in the map', () => {
    const files = Object.values(MAP.screens).flatMap((s) => (s.steps ?? []).flatMap((step) => ('upload' in step ? [step.upload.file] : [])))
    for (const file of files) expect(existsSync(sampleFile(file)), file).toBe(true)
  })
})
