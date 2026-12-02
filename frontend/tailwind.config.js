/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1E3A8A',
          50: '#EFF6FF',
          100: '#DBEAFE',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E3A8A',
          900: '#0B1F66',
        },
        accent: {
          DEFAULT: '#F59E0B',
          gold: '#D4A017',
          light: '#FEF3C7',
          dark: '#D97706',
        },
        present: '#16A34A',
        absent: '#DC2626',
        late: '#EA580C',
        surface: '#F8FAFC',
        ink: '#0F172A',
      },
      fontFamily: {
        sans: ['Inter', '"Noto Sans Khmer"', '"Kantumruy Pro"', 'system-ui', 'sans-serif'],
        khmer: ['"Kantumruy Pro"', '"Noto Sans Khmer"', 'Inter', 'sans-serif'],
        moul: ['"Moul"', '"Kantumruy Pro"', '"Noto Sans Khmer"', 'serif'],
        serifDisplay: ['"Playfair Display"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
