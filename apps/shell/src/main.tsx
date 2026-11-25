// Async boundary: Module Federation must initialise the share scope before any
// shared module (react, @edforge/*) is evaluated, since none of them are eager.
import('./bootstrap')
