/** The API address of the mocked build (scripts/capture-flags.mjs MOCKED_API): the app answered by test mocks. */
const MOCKED_API = 'http://localhost:9999'

/** Marks the mocked capture build so 'sample' flags work there. Any other API address gets no mark. */
export function sampleBuildDefines(apiUrl: string | undefined): Record<string, string> {
  return { 'import.meta.env.PUBLIC_SAMPLE_PARTS': JSON.stringify(apiUrl === MOCKED_API ? 'edforge-sample-parts' : '') }
}
