/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: {
          DEFAULT: '#F2EDE4',
          surface: '#FAF7F2',
          deep: '#EAE2D4',
        },
        sand: {
          DEFAULT: '#DCD3C4',
          subtle: '#EAE3D7',
          strong: '#C8BCA8',
        },
        navy: {
          DEFAULT: '#162E52',
          light: '#234575',
          dark: '#0E1F38',
          soft: '#EDF2F8',
        },
        champagne: {
          DEFAULT: '#B59451',
          light: '#DEC58C',
          dark: '#7A5F26',
          soft: '#F5EFE1',
        },
        midnight: {
          canvas: '#080F1C',
          card: '#111C2F',
          elevated: '#17253D',
          border: '#253652',
          'border-strong': '#344A6E',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        serif: ['Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(14, 31, 56, 0.06), 0 4px 14px -2px rgba(14, 31, 56, 0.07)',
        'card-hover': '0 2px 6px rgba(14, 31, 56, 0.08), 0 10px 24px -4px rgba(14, 31, 56, 0.11)',
        'card-dark': '0 2px 10px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        'card-dark-hover': '0 6px 20px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.07)',
      },
    },
  },
  plugins: [],
};
