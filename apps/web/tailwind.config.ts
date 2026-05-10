import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50:  '#f0f3fa',
          100: '#dce4f5',
          200: '#b4c5e9',
          300: '#87a3da',
          400: '#5d82cb',
          500: '#3a63bd',
          600: '#2b4ea3',
          700: '#1e3c85',
          800: '#152c67',
          900: '#0d1e4a',
          950: '#080f2d',
        },
        gold: {
          DEFAULT: '#c9924c',
          light:   '#e6bc84',
          dark:    '#9e6c2e',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        sans:    ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(0,0,0,0.06), 0 4px 16px rgba(0,0,0,0.04)',
        'card-hover': '0 4px 12px rgba(0,0,0,0.10), 0 8px 32px rgba(0,0,0,0.06)',
      },
    },
  },
  plugins: [],
};

export default config;
