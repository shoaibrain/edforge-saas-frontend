// The build marks the mocked-API capture build (apps/shell/bundler/sample-build.ts): only there is a 'sample' flag on.
// The mark goes onto the page so the string survives minifying, and the build check can find it in any output.
const mark = import.meta.env.PUBLIC_SAMPLE_PARTS
if (mark && typeof document !== 'undefined') document.documentElement.dataset.sampleParts = mark

export const SAMPLE_BUILD = Boolean(mark)
