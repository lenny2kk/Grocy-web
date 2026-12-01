/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Tło aplikacji: chłodna, lekko szałwiowa biel (jak emaliowana półka)
        paper: '#F3F5F0',
        surface: '#FFFFFF',
        ink: {
          DEFAULT: '#17201C',
          soft: '#4A5650',
          faint: '#65726B',
        },
        line: {
          DEFAULT: '#DCE2DA',
          strong: '#C4CDC2',
          track: '#E6EBE4',
        },
        // Kolor główny: bazylia
        basil: {
          DEFAULT: '#2E6B4E',
          dark: '#23543D',
          tint: '#E3EFE7',
        },
        // Niski stan zapasów
        mustard: {
          DEFAULT: '#8A6206',
          bar: '#D9A21B',
          tint: '#FBF1D9',
        },
        // Brak produktu / akcje usuwania
        tomato: {
          DEFAULT: '#B93A25',
          bar: '#D0533C',
          tint: '#F9E4DF',
        },
      },
      fontFamily: {
        display: ['Archivo', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        sheetUp: {
          from: { opacity: '0', transform: 'translateY(16px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        fadeIn: 'fadeIn 160ms ease-out',
        sheetUp: 'sheetUp 200ms cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
    },
  },
  plugins: [],
}
