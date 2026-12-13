import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/generated/**',
      '.agent-work/**',
      'prototypes/**',
      'site/.astro/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      'max-lines': ['error', { max: 400 }],
      'max-lines-per-function': ['error', { max: 80 }],
      complexity: ['error', 10],
      'max-params': ['error', 5],
    },
  },
  // Static accessibility rules for the app's JSX; a rendered axe scan joins with the viewer.
  { ...jsxA11y.configs.strict, files: ['web/src/**/*.tsx'] },
  {
    files: ['web/src/**/*.tsx'],
    rules: { 'jsx-a11y-x/no-redundant-roles': ['error', { nav: ['navigation'], ul: ['list'], ol: ['list'] }] },
  },
  { files: ['**/test/**'], rules: { 'max-lines': ['error', 500], 'max-lines-per-function': 'off' } },
);
