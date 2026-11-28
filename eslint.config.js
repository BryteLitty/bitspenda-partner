import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'playwright-report', 'test-results', '.playwright', 'node_modules', 'e2e/_quarantine'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Fetch-on-mount effects that set loading state. New code should use useAsync
      // (src/hooks/useAsync.ts); older pages are flagged as warnings until migrated.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // Design-system guard: colours come from tokens in src/index.css, never raw palette
    // classes or brand hex values (they break dark mode and the contrast guarantees).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: String.raw`Literal[value=/\b(bg|text|border|ring|divide|from|to|via|fill|stroke)-(gray|slate|zinc|neutral|green|emerald|red|rose|amber|yellow|orange|blue|sky|indigo|purple|violet)-\d{2,3}\b/]`,
          message: 'Use a design token class (bg-positive-subtle, text-muted-foreground, ...) instead of a raw palette colour.',
        },
        {
          selector: String.raw`TemplateElement[value.raw=/\b(bg|text|border|ring|divide|from|to|via|fill|stroke)-(gray|slate|zinc|neutral|green|emerald|red|rose|amber|yellow|orange|blue|sky|indigo|purple|violet)-\d{2,3}\b/]`,
          message: 'Use a design token class instead of a raw palette colour.',
        },
        {
          selector: String.raw`Literal[value=/#(F7931A|974F23|E8820C)/i]`,
          message: 'Use the brand tokens (bg-primary, text-brand-text, var(--brand)) instead of hard-coded brand hex.',
        },
        {
          selector: String.raw`TemplateElement[value.raw=/#(F7931A|974F23|E8820C)/i]`,
          message: 'Use the brand tokens instead of hard-coded brand hex.',
        },
      ],
    },
  },
  {
    files: ['e2e/**/*.{ts,mjs}', '*.config.{js,ts}', 'scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.mjs', '**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
  },
);
