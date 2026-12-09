import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'

/** @type {import('eslint').Linter.Config[]} */
export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports' },
      ],
      // #470: the browser's own popups are untranslated, unstyled and block
      // browser-driven checks. Ask in the app's ConfirmSheet instead.
      'no-restricted-globals': [
        'error',
        { name: 'confirm', message: 'Use ConfirmSheet from @edforge/ui (#470).' },
        { name: 'alert', message: 'Use ConfirmSheet or a toast (#470).' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'confirm', message: 'Use ConfirmSheet from @edforge/ui (#470).' },
        { object: 'window', property: 'alert', message: 'Use ConfirmSheet or a toast (#470).' },
      ],
    },
  },
  {
    // Tests may stub or assert on the browser popups to prove they never open.
    files: ['**/*.test.{ts,tsx}', '**/__tests__/**'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
  {
    ignores: ['dist/**', 'node_modules/**', '*.config.js', '*.config.ts'],
  },
]

