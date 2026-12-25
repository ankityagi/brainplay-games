/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Nunito', 'ui-rounded', 'system-ui', 'sans-serif'],
        display: ['"Lilita One"', 'Nunito', 'ui-rounded', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: '#2b1636',
        cream: '#fff4d8',
        sun: '#ffd23f',
        // buttons and bars: the orange of the site's title
        brand: {
          50: '#fff3ea',
          100: '#ffe2cc',
          200: '#ffc69c',
          300: '#ffa869',
          400: '#ff8f45',
          500: '#f26a21',
          600: '#d1500f',
          700: '#ab3f0b',
          800: '#80300b',
          900: '#5c240c',
        },
        // "slate" is the jungle at night, so every stage game sits in the same place as the shell
        slate: {
          50: '#f4fbf8',
          100: '#eaf6f2',
          200: '#d3e8e3',
          300: '#b9d6d2',
          400: '#9cc0be',
          500: '#7ea6a7',
          600: '#6a9395',
          700: '#2c5b66',
          800: '#1c444f',
          900: '#12323d',
          950: '#0b232d',
        },
      },
    },
  },
  plugins: [],
};
