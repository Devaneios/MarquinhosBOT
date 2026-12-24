import type { StorybookConfig } from '@storybook/react-vite';
export default {
  stories: [
    '../src/components/**/*.stories.tsx',
    '../dist/storybook-variants/*.stories.jsx',
  ],
  framework: '@storybook/react-vite',
} satisfies StorybookConfig;
