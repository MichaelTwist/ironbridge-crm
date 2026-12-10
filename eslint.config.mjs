import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

// The app acts only as the signed-in user: the service-role or secret key must never appear in it.
const SERVICE_ROLE_SYNTAX = [
  {
    selector: 'Identifier[name=/service.?role|secret.?key/i]',
    message: 'The service-role or secret key must not be used in the app (docs/02 §3).',
  },
  {
    selector: 'Literal[value=/service.?role|secret.?key|sb_secret_/i]',
    message: 'The service-role or secret key must not be used in the app (docs/02 §3).',
  },
  {
    selector: 'TemplateElement[value.raw=/service.?role|secret.?key|sb_secret_/i]',
    message: 'The service-role or secret key must not be used in the app (docs/02 §3).',
  },
];

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '.next/**',
      'next-env.d.ts',
      'docs/**',
      'lib/database.types.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  { files: ['supabase/functions/**'], languageOptions: { globals: { Deno: 'readonly' } } },
  {
    files: ['**/*.{ts,tsx}'],
    // Test files and the runtime guard itself may name the keys, to refuse them. Edge Functions run
    // on Supabase's servers, never in the app, and notify-enquiry needs the service role.
    ignores: ['**/*.test.ts', 'lib/supabase/config.ts', 'supabase/functions/**'],
    rules: { 'no-restricted-syntax': ['error', ...SERVICE_ROLE_SYNTAX] },
  },
);
