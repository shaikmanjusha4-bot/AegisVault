/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        warm: {
          50: '#FDFCF9',
          100: '#FAF8F4',
          200: '#F2EDE2',
          300: '#E5DEC9',
        },
        vault: {
          emerald: '#064E3B',
          emeraldHover: '#065F46',
          emeraldLight: '#ECFDF5',
          gold: '#B48A32',
          goldBright: '#D4AF37',
          goldSoft: '#FBF6E9',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
