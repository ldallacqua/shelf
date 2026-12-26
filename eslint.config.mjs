import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import prettier from 'eslint-config-prettier/flat'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import storybook from 'eslint-plugin-storybook'

/**
 * Which folder may import which. The table lives in AGENTS.md; these rules
 * enforce it. `domain` is pure rules, `ui` is the design system, `features`
 * is the interface, `server` runs only on the server, `app` wires them up.
 */
const boundary = (files, patterns) => ({
  files,
  rules: {
    'no-restricted-imports': ['error', { patterns }],
  },
})

const only3d = {
  group: ['three', 'three/*', '@react-three/*'],
  message:
    'three.js may only be imported inside src/features/shelf-3d, so it stays out of every other bundle.',
}

/**
 * A page is built ahead, so a link to one release's installer is left behind by the next one.
 * Download buttons link `DOWNLOAD_WINDOWS` (src/domain/desktop/release.ts), which answers with the
 * newest installer; that file alone knows the releases' addresses.
 */
const installerMessage =
  'Link DOWNLOAD_WINDOWS (src/domain/desktop/release.ts), never one release’s installer: the next release would leave the link behind.'
const versionedInstaller = [
  { selector: 'Literal[value=/releases\\/download\\//]', message: installerMessage },
  { selector: 'TemplateElement[value.raw=/releases\\/download\\//]', message: installerMessage },
]

/**
 * What a device keeps goes through one module per choice, which reads it back through a check
 * and survives storage that is full, switched off or private (AGENTS.md, "The library's views").
 * These are those modules; a new choice gets one of its own, added here.
 */
const deviceStores = [
  'src/features/library/preferences.ts',
  'src/features/library/collapsed.ts',
  'src/features/library/collapsed-script.ts',
  'src/features/filters/shortcuts.ts',
  'src/features/theme/theme-store.ts',
  'src/features/theme/colorway-store.ts',
  'src/features/theme/theme-script.tsx',
  'src/features/start/setup-memory.ts',
  'src/features/duel/duel-memory.ts',
  'src/features/owner/hide-memory.ts',
  'src/features/owner/hide-waits.ts',
]
const storageMessage =
  'Keep a device’s choice in a store module of its own (see deviceStores in eslint.config.mjs), which checks what it reads back and survives storage that is off or full.'

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  ...storybook.configs['flat/recommended'],

  // Accessibility: the plugin's full recommended set, as errors.
  {
    files: ['**/*.{jsx,tsx}'],
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      // The design system's inputs (src/ui/checkbox.tsx, field.tsx) are the
      // browser's own underneath: a label around one names it.
      'jsx-a11y/label-has-associated-control': [
        'error',
        { controlComponents: ['Checkbox', 'Radio', 'Switch', 'Input', 'Textarea'], depth: 3 },
      ],
    },
  },

  {
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },

  // Interface text comes from the translation files, never from a component.
  {
    files: ['src/app/**/*.tsx', 'src/features/**/*.tsx', 'src/ui/**/*.tsx'],
    ignores: ['**/*.stories.tsx', '**/*.test.tsx'],
    rules: {
      'react/jsx-no-literals': ['error', { noStrings: false, ignoreProps: true }],
    },
  },

  // A control's words on hover are a `Tip`, never the browser's own tooltip.
  {
    files: ['src/app/**/*.tsx', 'src/features/**/*.tsx', 'src/ui/**/*.tsx'],
    rules: {
      'react/forbid-dom-props': [
        'error',
        {
          forbid: [
            {
              propName: 'title',
              message:
                'The browser’s tooltip shows late, only to a mouse, and cannot be styled: wrap the control in Tip (src/ui/tooltip.tsx).',
            },
          ],
        },
      ],
    },
  },

  // What is on its way is drawn as ghosts, never said in words or spun (spec 3.10). The words are
  // for assistive technology alone: `Loading`'s label, or a child of an element that is `sr-only`.
  {
    files: ['src/app/**/*.tsx', 'src/features/**/*.tsx', 'src/ui/**/*.tsx'],
    ignores: ['**/*.stories.tsx', '**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[
          'JSXExpressionContainer > CallExpression',
          'JSXExpressionContainer > ConditionalExpression > CallExpression',
        ].map((said) => ({
          selector: `JSXElement:not(:has(JSXAttribute[name.name='className'][value.value=/sr-only/])) > ${said}[arguments.0.value=/(^|\\.)(loading|checking|searching)/i]`,
          message:
            'Nothing says it is loading in words: draw ghosts in the shape of what is coming, inside Loading (src/ui/ghost.tsx).',
        })),
        {
          selector: 'Literal[value=/animate-spin/]',
          message:
            'A spinner says nothing of what is coming: draw ghosts in its shape, inside Loading (src/ui/ghost.tsx).',
        },
        ...versionedInstaller,
      ],
    },
  },

  // The same for code that draws nothing (the rule above holds every component's).
  {
    files: ['src/**/*.ts'],
    ignores: ['src/domain/desktop/release.ts', '**/*.test.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...versionedInstaller],
    },
  },

  // Storage on the device, only through its store modules.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [...deviceStores, '**/*.test.{ts,tsx}', '**/*.stories.tsx', 'src/test/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: storageMessage },
        { name: 'sessionStorage', message: storageMessage },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'localStorage', message: storageMessage },
        { object: 'window', property: 'sessionStorage', message: storageMessage },
        { object: 'globalThis', property: 'localStorage', message: storageMessage },
      ],
    },
  },

  // Import boundaries.
  boundary(
    ['src/domain/**'],
    [
      {
        group: ['react', 'react-dom', 'react/*', 'next', 'next/*', 'next-intl', 'next-intl/*'],
        message: 'domain holds rules only: no React, no Next.js.',
      },
      {
        group: ['@/server/*', '@/features/*', '@/ui/*', '@/app/*', '@/i18n/*'],
        message: 'domain may not import from any other layer.',
      },
      only3d,
    ],
  ),
  boundary(
    ['src/server/**'],
    [
      { group: ['@/features/*', '@/ui/*', '@/app/*'], message: 'server may import domain only.' },
      only3d,
    ],
  ),
  boundary(
    ['src/ui/**'],
    [
      {
        group: [
          '@/domain/*',
          '@/server/*',
          '@/features/*',
          '@/app/*',
          '@/i18n/*',
          'next-intl',
          'next-intl/*',
        ],
        message: 'ui is the design system: it imports nothing of ours and takes its text as props.',
      },
      only3d,
    ],
  ),
  boundary(
    ['src/features/**'],
    [
      {
        group: ['@/server/*'],
        message:
          'features may not import server code. Call a server action, or receive data as props.',
      },
      { group: ['@/app/*'], message: 'features may not import from app.' },
      only3d,
    ],
  ),
  boundary(
    ['src/features/shelf-3d/**'],
    [
      {
        group: ['@/server/*'],
        message:
          'features may not import server code. Call a server action, or receive data as props.',
      },
      { group: ['@/app/*'], message: 'features may not import from app.' },
    ],
  ),
  boundary(['src/app/**', 'src/i18n/**', 'src/proxy.ts'], [only3d]),

  // Scripts and tests print to the terminal on purpose.
  {
    files: ['scripts/**', 'e2e/**', '**/*.test.{ts,tsx}'],
    rules: {
      'no-console': 'off',
    },
  },

  // Playwright hands each fixture a function named `use`. It is not a React hook.
  {
    files: ['e2e/**'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
    },
  },

  prettier,

  globalIgnores([
    // The desktop app's own folder, where each session's worktree lives.
    '.claude/**',
    '.next/**',
    'next-env.d.ts',
    'storybook-static/**',
    'playwright-report/**',
    'test-results/**',
    'coverage/**',
    // Shelf for Windows' build, and the schemas tauri-build writes (ADR 005).
    'desktop/target/**',
    'desktop/gen/**',
    // The Steam plugin: a project of its own, with its own checks (steam-plugin/AGENTS.md).
    'steam-plugin/**',
  ]),
])
