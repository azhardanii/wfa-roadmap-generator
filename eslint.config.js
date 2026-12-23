import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

export default [
  { ignores: ['.agents', '.claude', 'api', 'dist', 'node_modules', 'playwright-report', 'test-results', '.wrangler'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: {
        ...globals.browser,
        ...globals.serviceworker,
        __ARA_SUPABASE_URL__: 'readonly',
        __ARA_SUPABASE_PUBLISHABLE_KEY__: 'readonly',
        __ARA_VERSION__: 'readonly',
        __ARA_E2E__: 'readonly'
      }
    },
    settings: { react: { version: '18.3' } },
    plugins: { react, 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react/prop-types': 'off',
      'react/no-unescaped-entities': 'off',
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^(_|React$)', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }]
    }
  },
  {
    files: ['server/**/*.js', 'scripts/**/*.mjs', 'functions/**/*.js', '*.config.js', 'tests/**/*.js', 'e2e/**/*.js', 'src/**/*.test.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }
  },
  {
    files: ['e2e/**/*.js'],
    rules: { 'react-hooks/rules-of-hooks': 'off' }
  }
];
