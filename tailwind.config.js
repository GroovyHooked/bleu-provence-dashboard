/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FAF7F2',
        sand: '#E7E2D8',
        navy: {
          DEFAULT: '#1B365D',
          light: '#274A7E',
          dark: '#12243F',
        },
        champagne: {
          DEFAULT: '#B89B5E',
          light: '#D4BE8A',
          soft: '#F4EFE3',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        serif: ['Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(27, 54, 93, 0.04), 0 1px 3px rgba(27, 54, 93, 0.03)',
        'card-hover': '0 4px 12px rgba(27, 54, 93, 0.06)',
      },
    },
  },
  plugins: [],
};
