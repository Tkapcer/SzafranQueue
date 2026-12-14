import security from 'eslint-plugin-security';

export default [
  {
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'build/**'],
    plugins: {
      security,
    },
    rules: {
      ...security.configs.recommended.rules,
    },
  },
];