import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'blueprints/',
      'referencia/',
      'dist/',
      'dist-e2e/',
      'playwright-report/',
      'test-results/',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]',
          message: 'Usa el() y textContent: nunca HTML armado con texto.',
        },
        {
          selector: "CallExpression[callee.property.name='toISOString']",
          message: 'La fecha local sale de nucleo/calendario.js; toISOString da la fecha UTC.',
        },
      ],
    },
  },
  {
    files: ['public/sw.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } },
  },
];
