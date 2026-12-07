/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#17202a',
        mist: '#f7f8fa',
        teal: '#157a76',
      },
      boxShadow: {
        panel: '0 16px 45px rgba(23, 32, 42, 0.07)',
      },
    },
  },
  plugins: [],
}
